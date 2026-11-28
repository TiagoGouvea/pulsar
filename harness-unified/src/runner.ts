import { TIME_POLICY } from "./execution-timing.js";
import { inspectTaskSize } from "./task-sizing.js";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { configSchema, planSchema, resolvePolicy } from "./config/schema.js";
import { EventStore, atomicJson } from "./state/store.js";
import { gateFailureDetails } from "./gate-feedback.js";
import { integrateCandidate } from "./integration.js";
import { withoutTimeouts } from "./protocol.js";
import { prepareResumeCheckpoint } from "./checkpoint.js";
import { invokeWorker } from "./worker.js";
import { Budget } from "./state/budget.js";
import { applicationEnvironment, checked, processCommand } from "./process.js";
import { assessmentSchema, consolidate, type Assessment } from "./comparison.js";
import { claimRepairRound, MAX_REPAIR_ROUNDS, repairCount, repairLimits } from "./repair.js";
import { humanRevisionRequest, humanRevisionCost, humanRevisionCommands, humanRevisionPreparation } from "./human-revision.js";
import { judgeThinkingLevel, providerRejected } from "./provider-policy.js";
import { taskCostReport } from "./task-cost.js";
import { createModelRuntime } from "./model-runtime.js";
import { activeStage } from "./stage.js";
import { preflightModels } from "./preflight.js";
import { judgePacket, allocateJudgeBudgets } from "./judge-packet.js";
import { judgeResponse, parseJudgeResponse } from "./judge-response.js";
import { approvedTestBaseline } from "./test-amendments.js";
import { snapshotTestEvidence, weakenedTests } from "./test-protection.js";
import { startTerminalRun, terminalLog, terminalResult } from "./terminal.js";

type Candidate = { id: string; gatesPassed: boolean; cwd: string; diff: string; revision: string };
type GateResult = { durationMs?: number; command: string; code: number | null; stdout: string; stderr: string; timedOut: boolean };

export function parseObject(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as unknown;
}

export function taskContext(root: string, rawTask: unknown): string {
  const task = planSchema.shape.tasks.element.parse(rawTask);
  const sources = task.sources.map(source => {
    const file = path.resolve(root, source.path);
    const content = readFileSync(file, "utf8");
    if (createHash("sha256").update(content).digest("hex") !== source.sha256) throw new Error(`Fonte alterada: ${source.path}. Atualize o plano antes de executar.`);
    return `Documento oficial ${source.path}\n${content}`;
  });
  return [
    "Implemente a tarefa na aplicação autorizada. Leia AGENTS.md e o código existente. Trabalhe somente nesta aplicação. O harness controla commits, integração e estado.",
    JSON.stringify(task, null, 2),
    "Implemente todos os critérios, escreva os testes necessários e conclua o bloco antes das verificações finais. Preserve os fluxos existentes.",
    ...sources,
    'Termine com JSON {"summary":"resumo", "changedFiles":[], "testsRun":[], "blockers":[]}.',
  ].join("\n\n");
}

export async function runTask(root: string, taskId?: string, hooks: {
  worker?: (options: Parameters<typeof invokeWorker>[0]) => Promise<{ text: string; callId: string }>;
  environment?: (cwd: string, version?: string) => Promise<NodeJS.ProcessEnv>;
  gate?: typeof processCommand;
  checkOnly?: boolean;
  gatesOnly?: boolean;
  recoverOnly?: boolean;
  humanRevision?: { candidateId: string; checkOnly?: boolean; recoverOnly?: boolean };
  install?: (cwd: string, env: NodeJS.ProcessEnv) => Promise<void>;
} = {}) {
  const worker = hooks.recoverOnly ? () => Promise.reject(new Error("Modo offline: nenhum modelo pode ser chamado.")) : hooks.worker ?? invokeWorker;
  const environment = hooks.environment ?? applicationEnvironment;
  const executeGate = hooks.gate ?? processCommand;
  const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
  const { plan, directory } = activeStage(root);
  const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
  const branch = await checked(["git", "branch", "--show-current"], repo);
  if (!branch) throw new Error("Selecione o branch da etapa antes de executar.");
  const workspace = path.resolve(root, config.project.workspace);
  const relative = path.relative(repo, workspace);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Aplicação deve ser uma subpasta do monorepo.");
  if (await checked(["git", "status", "--porcelain", "--", relative], repo)) throw new Error("Há alterações locais na aplicação alvo. Preserve-as em commit antes de criar os candidatos.");
  const store = new EventStore(directory);
  try {
    const pinned = store.events.find(event => event.type === "run.started");
    if (pinned && pinned.payload.branch !== branch) throw new Error("Branch diferente daquele fixado na execução.");
    const started = store.append("run.started", { branch }, "run:start");
    startTerminalRun(started.at);
    terminalLog("Progresso: · turno · T ferramenta · ✓ conclusão · ! erro/retentativa · × interrupção", { timeZone: config.project.timezone, tone: "cyan" });
    const accepted = new Set(store.events.filter(e => e.type === "task.accepted").map(e => String(e.payload.taskId)));
    const task = taskId ? plan.tasks.find(t => t.id === taskId) : plan.tasks.find(t => !accepted.has(t.id));
    if (!task) throw new Error("Nenhuma tarefa pendente encontrada.");
    if (accepted.has(task.id)) throw new Error("Tarefa já aceita.");
    if (config.execution && !config.execution.allowedTaskIds.includes(task.id)) throw new Error(`Piloto encerrado ou tarefa fora do piloto autorizado (${config.execution.label}). Avalie as duas tarefas antes de autorizar a continuação; nenhum modelo chamado.`);
    if (task.dependencies.some(dep => !accepted.has(dep))) throw new Error("Aceite a tarefa anterior antes de iniciar esta dependência.");
    const stageTasks = plan.tasks.filter(item => item.stageId === task.stageId);
    terminalLog(`Etapa ${task.stageId} · tarefas aceitas ${stageTasks.filter(item => accepted.has(item.id)).length}/${stageTasks.length} · tarefa atual ${task.title}`, { tone: "cyan" });
    const policy = resolvePolicy(config, "implementer", task.stageId, task.id);
    if (policy.mode !== "compare") throw new Error("Este fluxo produtivo exige comparação de implementadores.");
    if (!hooks.gatesOnly && !hooks.recoverOnly && !hooks.worker && !hooks.checkOnly && !hooks.humanRevision?.checkOnly) await preflightModels(config, [...policy.models, ...policy.judges]);
    const revisionRequest = hooks.humanRevision ? humanRevisionRequest(root, task.id, hooks.humanRevision.candidateId, config, task.stageId) : undefined;
    const pendingRevision = store.events.filter(event => event.type === "human_revision.started" && event.payload.taskId === task.id).at(-1);
    if (!hooks.gatesOnly && !revisionRequest && pendingRevision && store.events.some(event => event.type === "human_revision.completed" && event.payload.requestId === pendingRevision.payload.requestId)) {
      terminalLog(`Revisão humana concluída. Teste o resultado e use accept ${task.id} <A|B>, ou edite a avaliação e solicite revise ${task.id} <A|B>.`);
      return;
    }
    if (!hooks.gatesOnly && !revisionRequest && pendingRevision && !store.events.some(event => event.type === "human_revision.completed" && event.payload.requestId === pendingRevision.payload.requestId)) throw new Error(`Revisão humana pendente. Use yarn harness revise ${task.id} ${String(pendingRevision.payload.candidateId)}.`);
    if (revisionRequest) {
      const cost = humanRevisionCost(store, config, revisionRequest);
      terminalLog(hooks.humanRevision?.recoverOnly ? "Recuperação offline · sem chamadas a modelos nem novas reservas. Apenas respostas concluídas do mesmo pedido serão reutilizadas." : cost.message, { tone: "cyan" });
      if (hooks.humanRevision?.recoverOnly && (!pendingRevision || pendingRevision.payload.requestId !== revisionRequest.id)) throw new Error("Recuperação offline exige uma revisão já iniciada com este mesmo feedback.");
      if (hooks.humanRevision?.checkOnly) return;
      if (store.events.some(event => event.type === "human_revision.completed" && event.payload.requestId === revisionRequest.id)) {
        terminalLog("Este feedback já foi processado. Teste o resultado; altere a avaliação para solicitar outra revisão explícita.");
        return;
      }
      if (!pendingRevision || pendingRevision.payload.requestId !== revisionRequest.id) {
        if (pendingRevision && !store.events.some(event => event.type === "human_revision.completed" && event.payload.requestId === pendingRevision.payload.requestId)) throw new Error("Há uma revisão interrompida com outro feedback. Restaure o formulário anterior antes de continuar.");
        if (!cost.affordable) throw new Error("Revisão não iniciada: saldo insuficiente para implementação e os dois julgamentos. Nenhuma chamada paga realizada.");
      }
    }
    if (!revisionRequest) {
      taskContext(root, task);
      const implementationsSettled = policy.models.every((_, index) => {
        const id = String.fromCharCode(65 + index);
        const file = path.join(store.directory, "tasks", task.id, id, "candidate.json");
        if (!existsSync(file)) return false;
        const candidate = JSON.parse(readFileSync(file, "utf8")) as Candidate;
        return candidate.gatesPassed || repairCount(store, task.id, id) >= MAX_REPAIR_ROUNDS;
      });
      const report = taskCostReport(store, config, policy, task.id, implementationsSettled);
      const hasManifest = existsSync(path.join(store.directory, "tasks", task.id, "manifest.json"));
      const hasPriorWork = store.events.some(event => event.type === "call.started" && event.payload.taskId === task.id) || policy.models.some((_, index) => existsSync(path.join(store.directory, "tasks", task.id, String.fromCharCode(65 + index), "candidate.json")));
      const freshTask = !hasManifest && !hasPriorWork;
      if (freshTask && inspectTaskSize(task).action === "split") throw new Error("Tarefa grande demais para novo benchmark. Execute yarn harness plan-check e divida o plano antes de implementar; nenhuma chamada paga iniciada.");
      if (hooks.checkOnly || freshTask) terminalLog(report.message, { tone: "cyan" });
      if (hooks.checkOnly) return;
      if (hooks.gatesOnly && freshTask) throw new Error("Não há candidatos existentes para validar. Nenhum modelo foi chamado.");
      if (!hooks.gatesOnly && freshTask && !report.affordable) throw new Error("Tarefa não iniciada: orçamento insuficiente para reservar a primeira rodada completa. Nenhum candidato, instalação ou chamada paga foi iniciado. Confira run <taskId> --check e autorize o teto antes de continuar.");
    }
    for (const alias of hooks.gatesOnly || hooks.recoverOnly ? [] : [...policy.models, ...policy.judges]) {
      const model = config.models[alias];
      if (!model || model.adapter === "fake") throw new Error(`Configure uma rota real para ${alias}.`);
      if (model.adapter === "pi" && !process.env[model.credentialEnv]) throw new Error(`Credencial ausente ${model.credentialEnv}.`);
    }
    const prompt = taskContext(root, task);
    const taskDir = path.join(store.directory, "tasks", task.id);
    mkdirSync(taskDir, { recursive: true });
    const manifestPath = path.join(taskDir, "manifest.json");
    const saved = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) as { base: string; protocolHash: string } : undefined;
    const base = saved?.base ?? await checked(["git", "rev-parse", "HEAD"], repo);
    if (await checked(["git", "rev-parse", `${base}:${relative}`], repo) !== await checked(["git", "rev-parse", `HEAD:${relative}`], repo)) throw new Error("Aplicação mudou desde a base do ensaio. Revalide antes de retomar.");
    const protocol = { base, branch, task, policy, models: config.models, timePolicy: TIME_POLICY, ...(config.execution ? { execution: config.execution } : {}) };
    const protocolHash = createHash("sha256").update(JSON.stringify(protocol)).digest("hex");
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as typeof protocol & { protocolHash: string };
      if (manifest.protocolHash !== protocolHash) {
        const { protocolHash: previousHash, ...previous } = manifest;
        if (JSON.stringify(withoutTimeouts(previous)) !== JSON.stringify(withoutTimeouts(protocol))) throw new Error("Base, tarefa ou configuração mudou. Preserve o ensaio atual e revise o manifesto antes de iniciar outro.");
        const changes = Object.entries(config.models).filter(([alias, route]) => previous.models[alias]?.timeoutMinutes !== route.timeoutMinutes)
          .map(([alias, route]) => ({ alias, fromMinutes: previous.models[alias]?.timeoutMinutes, toMinutes: route.timeoutMinutes }));
        atomicJson(path.join(taskDir, "protocol-revisions", `${previousHash}.json`), manifest);
        store.append("protocol.timeout_changed", { taskId: task.id, previousHash, protocolHash, changes }, `protocol:timeout:${previousHash}:${protocolHash}`);
        atomicJson(manifestPath, { protocolHash, ...protocol });
      }
    } else atomicJson(manifestPath, { protocolHash, ...protocol });
    store.append("run.repair_policy", { maximumRoundsPerCandidate: MAX_REPAIR_ROUNDS, ...repairLimits, budgetLimitMicros: config.budget.limitMicros }, `repair-policy:${config.budget.limitMicros}`);
    terminalLog(`Teto da etapa: US$ ${(Number(config.budget.limitMicros) / 1_000_000).toFixed(2)} · ${revisionRequest ? "revisão humana sem correções automáticas" : `até ${MAX_REPAIR_ROUNDS} correções por candidato, compartilhadas entre gates e julgadores`}`, { tone: "cyan" });
    const candidates: Candidate[] = [];
    let providerBlock: Error | undefined;
    const candidatePaths = (id: string) => {
      const candidateDir = path.join(taskDir, id);
      const tree = path.join(root, ".harness", "worktrees", `${task.id}-${id}`);
      return { candidateDir, tree, cwd: path.join(tree, relative), resultPath: path.join(candidateDir, "candidate.json") };
    };
    const readGates = (id: string): GateResult[] => {
      const file = path.join(candidatePaths(id).candidateDir, "gates.json");
      return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as GateResult[] : [];
    };
    const verifyScope = async (id: string) => {
      const { tree } = candidatePaths(id);
      const changes = await checked(["git", "status", "--porcelain", "--untracked-files=all"], tree);
      const committed = await checked(["git", "diff", "--name-only", `${base}...HEAD`], tree);
      if (changes.split("\n").filter(Boolean).some(line => !line.slice(3).startsWith(relative + "/")) || committed.split("\n").filter(Boolean).some(file => !file.startsWith(relative + "/"))) throw new Error(`Candidato ${id} alterou arquivos fora da aplicação.`);
    };
    const previousImplementation = (alias: string, cwd: string) => store.events.filter(event => event.type === "call.started" && event.payload.taskId === task.id && event.payload.alias === alias && event.payload.role === "implementer" && (!event.payload.cwd || event.payload.cwd === cwd)).at(-1);
    const hasPartialChanges = async (id: string) => {
      const { tree } = candidatePaths(id);
      return Boolean(await checked(["git", "status", "--porcelain", "--untracked-files=all", "--", relative], tree)) || Boolean(await checked(["git", "diff", "--name-only", base, "HEAD", "--", relative], tree));
    };
    const runGates = async (id: string, env: NodeJS.ProcessEnv): Promise<GateResult[]> => {
      const { cwd, candidateDir } = candidatePaths(id);
      const baselineFile = path.join(candidateDir, "repair-test-baseline.json");
      if (existsSync(baselineFile)) {
        const baseline = JSON.parse(readFileSync(baselineFile, "utf8")) as Awaited<ReturnType<typeof snapshotTestEvidence>>;
        const current = await snapshotTestEvidence(cwd);
        const reviewed = approvedTestBaseline(baseline, current, candidatePaths(id).tree, path.join(candidateDir, "test-amendment-approval.json"), task.id, id);
        const findings = weakenedTests(reviewed, current);
        if (findings.length) {
          store.append("candidate.test_protection_failed", { taskId: task.id, candidateId: id, findings, repairRound: repairCount(store, task.id, id) });
          terminalLog(`✗ REPROVADO · candidato ${id} · proteção de testes\n${findings.join("\n")}`, { tone: "red" });
          return [{ command: "test-protection", code: 1, stdout: "", stderr: findings.join("\n"), timedOut: false }];
        }
      }
      const results: GateResult[] = [];
      for (const command of ["typecheck", "lint", "test", "build", "test:e2e:emulators"]) {
        terminalLog(`${task.id} · candidato ${id} · gate ${command}`, { tone: "cyan" });
        const gateStart = performance.now();
        const result = await executeGate(["yarn", command], cwd, "", undefined, env);
        results.push({ command, ...result, durationMs: performance.now() - gateStart });
        const passed = result.code === 0 && !result.timedOut;
        store.append("candidate.gate_completed", { taskId: task.id, candidateId: id, command, passed, durationMs: performance.now() - gateStart, code: result.code, timedOut: result.timedOut, repairRound: repairCount(store, task.id, id) });
        terminalLog(`${passed ? "✓ APROVADO" : "✗ REPROVADO"} · candidato ${id} · ${command}${passed ? "" : `\n${gateFailureDetails(result.stdout, result.stderr, 3500)}`}`, { tone: passed ? "green" : "red" });
        if (!passed) break;
      }
      return results;
    };
    const publish = async (id: string, gates: GateResult[]): Promise<Candidate> => {
      const { cwd, tree, candidateDir, resultPath } = candidatePaths(id);
      await verifyScope(id);
      await checked(["git", "add", "--", relative], tree);
      if ((!revisionRequest && !hooks.gatesOnly) || await checked(["git", "status", "--porcelain"], tree)) await checked(["git", "-c", "user.name=harness-unified", "-c", "user.email=harness@localhost", "commit", "--allow-empty", "-m", `candidate(${task.id}): ${id} · repair ${repairCount(store, task.id, id)}`], tree);
      const revision = await checked(["git", "rev-parse", "HEAD"], tree);
      const diff = await checked(["git", "diff", `${base}...HEAD`, "--", relative], tree);
      const candidate = { id, cwd, revision, diff, gatesPassed: gates.length > 0 && gates.every(gate => gate.code === 0 && !gate.timedOut) };
      atomicJson(path.join(candidateDir, "history", `${revision}.json`), { candidate, gates });
      atomicJson(path.join(candidateDir, "gates.json"), gates);
      atomicJson(resultPath, candidate);
      return candidate;
    };
    const validatePartial = async (id: string, alias: string, env: NodeJS.ProcessEnv): Promise<Candidate> => {
      const sourceCallId = previousImplementation(alias, candidatePaths(id).cwd)?.payload.callId ?? null;
      await verifyScope(id);
      terminalLog(`↻ Candidato ${id} · validando código parcial preservado · sem nova implementação pelo modelo`, { tone: "yellow" });
      store.append("candidate.partial_validation_started", { taskId: task.id, candidateId: id, alias, sourceCallId });
      const candidate = await publish(id, await runGates(id, env));
      store.append("candidate.partial_validated", { taskId: task.id, candidateId: id, alias, sourceCallId, revision: candidate.revision, gatesPassed: candidate.gatesPassed });
      return candidate;
    };
    const feedbackForGates = (id: string) => JSON.stringify({
      failures: readGates(id).filter(gate => gate.code !== 0 || gate.timedOut).map(gate => ({ command: gate.command, timedOut: gate.timedOut, details: gateFailureDetails(gate.stdout, gate.stderr, 9000) })),
      fullGateResultsPath: path.join(candidatePaths(id).candidateDir, "gates.json"),
      e2eArtifactsDirectory: path.join(candidatePaths(id).cwd, "test-results"),
      instructions: "Consulte os detalhes e o estado da página/trace antes de alterar código. Não substitua seletores nem enfraqueça assertions para contornar a falha; corrija a causa na aplicação. Os arquivos de testes existentes estão protegidos.",
    });
    const correctOnce = async (candidate: Candidate, alias: string, feedback: string, reason: string): Promise<Candidate | undefined> => {
      const id = candidate.id;
      const round = claimRepairRound(store, config.budget.limitMicros, task.id, id, reason);
      if (round === undefined) {
        terminalLog(`✗ Candidato ${id} · limite de ${MAX_REPAIR_ROUNDS} correções esgotado · intervenção humana necessária`, { tone: "red" });
        return undefined;
      }
      const { cwd, candidateDir } = candidatePaths(id);
      console.log("");
      terminalLog(`↻ CORREÇÃO ${round}/${MAX_REPAIR_ROUNDS} · candidato ${id} · ${config.models[alias]?.modelId ?? alias} · ${reason}`, { tone: "yellow" });
      try {
        await verifyScope(id);
        const baselineFile = path.join(candidateDir, "repair-test-baseline.json");
        if (!existsSync(baselineFile)) atomicJson(baselineFile, await snapshotTestEvidence(cwd));
        atomicJson(path.join(candidateDir, "repairs", `${round}-feedback.json`), { reason, feedback, revision: candidate.revision });
        const env = await environment(cwd, config.project.nodeVersion);
        const checkpoint = await prepareResumeCheckpoint({ store, taskId: task.id, alias, role: "implementer", cwd, base, candidateDir, criteria: task.criteria });
        const repairPrompt = `${prompt}\n\nCORREÇÃO DIRECIONADA ${round}/${MAX_REPAIR_ROUNDS}. Continue o código existente; corrija os itens abaixo. Não refaça a implementação. Preserve assertions existentes e não desative testes; remoção/alteração de assertions exige revisão humana. Pode corrigir tipos/lint e acrescentar testes. O controlador repetirá os gates e os julgamentos após alterações.\n${feedback}\n${checkpoint?.prompt ?? ""}`;
        let interrupted = false;
        try {
          await worker({ store, config, alias, cwd, taskId: task.id, role: "implementer", prompt: repairPrompt, readOnly: false, applicationEnv: env, limits: repairLimits });
        } catch (error) {
          interrupted = true;
          if (providerRejected(error)) providerBlock = new Error(`Provedor bloqueou a execução; código preservado, sem novas correções ou julgamentos automáticos. ${String(error)}`);
          store.append("candidate.repair_interrupted", { taskId: task.id, candidateId: id, round, error: String(error) });
          terminalLog(`✗ CORREÇÃO ${round}/${MAX_REPAIR_ROUNDS} interrompida · candidato ${id} · ${String(error)}\nRevalidando alterações parciais, sem outra chamada ao modelo.`, { tone: "red" });
        }
        const updated = await publish(id, await runGates(id, env));
        store.append(interrupted ? "candidate.repair_salvaged" : "candidate.repair_completed", { taskId: task.id, candidateId: id, round, revision: updated.revision, gatesPassed: updated.gatesPassed });
        if (providerBlock) throw providerBlock;
        return updated;
      } catch (error) {
        store.append("candidate.repair_failed", { taskId: task.id, candidateId: id, round, error: String(error) });
        throw error;
      }
    };
    const correctGates = async (initial: Candidate, alias: string) => {
      let candidate = initial;
      while (!candidate.gatesPassed) {
        const updated = await correctOnce(candidate, alias, feedbackForGates(candidate.id), "gate reprovado");
        if (!updated) break;
        candidate = updated;
      }
      return candidate;
    };
    let revisionDirectory: string | undefined;
    if (revisionRequest) {
      revisionDirectory = path.join(taskDir, "human-revisions", revisionRequest.id);
      if (!store.events.some(event => event.type === "human_revision.started" && event.payload.requestId === revisionRequest.id)) {
        const comparisonFile = path.join(taskDir, "comparison.json");
        if (!existsSync(comparisonFile)) throw new Error("Conclua a comparação original antes de solicitar revisão humana.");
        // Check every worktree before invalidating the previous approval or starting inference.
        for (const [index] of policy.models.entries()) {
          const id = String.fromCharCode(65 + index);
          const { resultPath, cwd } = candidatePaths(id);
          const candidate = JSON.parse(readFileSync(resultPath, "utf8")) as Candidate;
          if (candidate.cwd !== cwd || await checked(["git", "rev-parse", "HEAD"], cwd) !== candidate.revision || await checked(["git", "status", "--porcelain"], cwd)) throw new Error(`Candidato ${id} alterado desde a comparação. Preserve/revalide as alterações antes da revisão humana.`);
        }
        atomicJson(path.join(revisionDirectory, "comparison-before.json"), JSON.parse(readFileSync(comparisonFile, "utf8")));
        atomicJson(path.join(revisionDirectory, "request.json"), revisionRequest);
        store.append("human_revision.started", { taskId: task.id, candidateId: revisionRequest.candidateId, requestId: revisionRequest.id, alias: revisionRequest.alias, requiredMicros: revisionRequest.requiredMicros }, `human-revision:${revisionRequest.id}`);
      }
    }
    for (const [index, alias] of policy.models.entries()) {
      const id = String.fromCharCode(65 + index);
      const { tree, cwd, resultPath, candidateDir } = candidatePaths(id);
      let candidate: Candidate;
      if (revisionRequest) {
        candidate = JSON.parse(readFileSync(resultPath, "utf8")) as Candidate;
        if (candidate.cwd !== cwd) throw new Error("Worktree divergiu do candidato registrado.");
        await verifyScope(id);
        if (id === revisionRequest.candidateId) {
          const env = await environment(cwd, config.project.nodeVersion);
          const baselineFile = path.join(candidateDir, "repair-test-baseline.json");
          if (!existsSync(baselineFile)) atomicJson(baselineFile, await snapshotTestEvidence(cwd));
          if (!store.events.some(event => event.type === "human_revision.implementation_started" && event.payload.requestId === revisionRequest.id)) {
            if (hooks.humanRevision?.recoverOnly) throw new Error("Recuperação offline exige implementação já iniciada; nenhum modelo chamado.");
            store.append("human_revision.implementation_started", { taskId: task.id, candidateId: id, requestId: revisionRequest.id }, `human-implementation:${revisionRequest.id}`);
            try {
              const response = await worker({ store, config, alias, cwd, taskId: task.id, role: "human-revision", prompt: `${prompt}\n\nREVISÃO HUMANA EXPLÍCITA. Melhore apenas este candidato existente conforme o feedback abaixo; preserve cálculos corretos, regras estatísticas e privacidade. Prefira texto simples e detalhes técnicos opcionais; não invente causalidade, conselho médico ou dica sem base. Preserve assertions existentes e acrescente evidência quando necessário. Não integre nada.\n${revisionRequest.feedback}`, readOnly: false, applicationEnv: env, limits: repairLimits });
              store.append("human_revision.implementation_completed", { taskId: task.id, requestId: revisionRequest.id, callId: response.callId });
            } catch (error) {
              if (providerRejected(error)) providerBlock = new Error(`Provedor bloqueou a revisão; parcial preservado sem novos julgamentos. ${String(error)}`);
              store.append("human_revision.implementation_interrupted", { taskId: task.id, requestId: revisionRequest.id, error: String(error) });
              terminalLog(`Revisão interrompida: ${String(error)}. Validando o parcial; sem nova tentativa automática.`, { tone: "red" });
            }
          }
          if (!candidate.gatesPassed || !store.events.some(event => event.type === "human_revision.validated" && event.payload.requestId === revisionRequest.id)) {
            candidate = await publish(id, await runGates(id, env));
            store.append("human_revision.validated", { taskId: task.id, requestId: revisionRequest.id, revision: candidate.revision, gatesPassed: candidate.gatesPassed });
          } else if (await checked(["git", "rev-parse", "HEAD"], cwd) !== candidate.revision || await checked(["git", "status", "--porcelain"], cwd)) throw new Error("Candidato mudou após a validação da revisão.");
        } else if (await checked(["git", "rev-parse", "HEAD"], cwd) !== candidate.revision || await checked(["git", "status", "--porcelain"], cwd)) throw new Error("Candidato preservado mudou durante a revisão.");
      } else if (existsSync(resultPath)) {
        candidate = JSON.parse(readFileSync(resultPath, "utf8")) as Candidate;
        if (candidate.cwd !== cwd) throw new Error(`Worktree do candidato ${id} divergiu do manifesto.`);
        await verifyScope(id);
        const changed = Boolean(await checked(["git", "status", "--porcelain", "--untracked-files=all", "--", relative], tree)) || await checked(["git", "rev-parse", "HEAD"], tree) !== candidate.revision;
        if (changed || hooks.gatesOnly) candidate = await publish(id, await runGates(id, await environment(cwd, config.project.nodeVersion)));
        terminalLog(`${candidate.gatesPassed ? "✓" : "✗"} Candidato ${id} retomado · gates ${candidate.gatesPassed ? "aprovados" : "reprovados"}`, { tone: candidate.gatesPassed ? "green" : "red" });
      } else {
        if (hooks.gatesOnly && !existsSync(tree)) throw new Error(`Candidato ${id} ausente; validação local não cria implementações.`);
        if (!existsSync(tree)) await checked(["git", "worktree", "add", "--detach", tree, base], repo);
        console.log("");
        terminalLog(`${task.title} · candidato ${id} · ${config.models[alias]?.modelId ?? alias} (${alias})`, { tone: "blue" });
        await verifyScope(id);
        const recoveringPartial = Boolean(previousImplementation(alias, cwd)) && await hasPartialChanges(id);
        const env = await environment(cwd, config.project.nodeVersion);
        terminalLog(`Node da aplicação · ${await checked(["node", "--version"], cwd, 30_000, env)}`, { tone: "cyan" });
        if (hooks.install) await hooks.install(cwd, env);
        else await checked(["yarn", "install", "--frozen-lockfile"], cwd, 600_000, env);
        if (recoveringPartial) {
          candidate = await validatePartial(id, alias, env);
        } else {
          if (hooks.gatesOnly) throw new Error(`Candidato ${id} sem parcial aproveitável; nenhum modelo chamado.`);
          const checkpoint = await prepareResumeCheckpoint({ store, taskId: task.id, alias, role: "implementer", cwd, base, candidateDir, criteria: task.criteria });
          if (checkpoint) terminalLog(`${task.id} · ${alias} · checkpoint de retomada preparado`, { tone: "cyan" });
          let interrupted = false;
          try {
            await worker({ store, config, alias, cwd, taskId: task.id, role: "implementer", prompt: checkpoint ? `${prompt}\n\n${checkpoint.prompt}` : prompt, readOnly: false, applicationEnv: env });
          } catch (error) {
            // A failed request without any code must not turn the unchanged baseline into a candidate.
            if (!await hasPartialChanges(id)) throw error;
            store.append("candidate.implementation_interrupted", { taskId: task.id, candidateId: id, alias, error: String(error) });
            terminalLog(`✗ Implementação interrompida · candidato ${id} · ${String(error)}`, { tone: "red" });
            interrupted = true;
            if (providerRejected(error)) providerBlock = new Error(`Provedor bloqueou a execução; parcial preservado, sem novas correções ou julgamentos automáticos. ${String(error)}`);
          }
          candidate = interrupted ? await validatePartial(id, alias, env) : await publish(id, await runGates(id, env));
        }
      }
      if (providerBlock) throw providerBlock;
      candidates.push(revisionRequest || hooks.gatesOnly || hooks.recoverOnly ? candidate : await correctGates(candidate, alias));
    }
    if (revisionRequest && !candidates.find(candidate => candidate.id === revisionRequest.candidateId)?.gatesPassed) {
      store.append("human_revision.gates_blocked", { taskId: task.id, requestId: revisionRequest.id, candidateId: revisionRequest.candidateId });
      throw new Error("Revisão bloqueada nos gates. Nenhum julgador foi chamado. Revise as falhas; alterações intencionais de assertions exigem approve-tests com a revisão Git exata antes de repetir revise. Nenhuma implementação será repetida automaticamente.");
    }
    if (hooks.gatesOnly) {
      store.append("task.local_validation_completed", { taskId: task.id, candidates: candidates.map(candidate => ({ id: candidate.id, revision: candidate.revision, gatesPassed: candidate.gatesPassed })) });
      store.snapshot({ phase: "paused", taskId: task.id, candidates: candidates.map(candidate => ({ id: candidate.id, gatesPassed: candidate.gatesPassed })), budget: new Budget(store, BigInt(config.budget.limitMicros)).summary() });
      terminalResult("Validação local encerrada. Nenhum modelo ou nova reserva; integração exige julgamentos e aceite humano.");
      return;
    }
    if (!candidates.some(candidate => candidate.gatesPassed)) throw new Error("Todos os candidatos reprovaram nos gates; nenhum julgador será chamado. Revise os parciais antes de continuar.");
    let assessments: Assessment[] = [];
    // Each changed revision requires fresh judgments; at most two repairs per candidate.
    for (let cycle = 0; cycle <= MAX_REPAIR_ROUNDS * policy.models.length; cycle += 1) {
      const revisionSet = createHash("sha256").update(JSON.stringify(revisionRequest ? { candidates: candidates.map(candidate => ({ id: candidate.id, revision: candidate.revision })), humanRevision: revisionRequest.id } : candidates.map(candidate => ({ id: candidate.id, revision: candidate.revision })))).digest("hex");
      assessments = [];
      for (const [index, alias] of policy.judges.entries()) {
        const judgeId = `judge-${index + 1}`;
        const verdictPath = path.join(taskDir, "reviews", revisionSet, `${judgeId}.json`);
        let assessment: Assessment;
        if (existsSync(verdictPath)) assessment = assessmentSchema.parse(JSON.parse(readFileSync(verdictPath, "utf8")));
        else {
          const previous = revisionRequest && revisionDirectory ? JSON.parse(readFileSync(path.join(revisionDirectory, "comparison-before.json"), "utf8")) as { candidates: Candidate[]; result: { assessments: Assessment[] } } : undefined;
          const reviewedCandidates = revisionRequest ? candidates.filter(candidate => candidate.id === revisionRequest.candidateId) : candidates.filter(candidate => candidate.gatesPassed);
          const evidence = await Promise.all(reviewedCandidates.map(async candidate => {
            const original = previous?.candidates.find(entry => entry.id === candidate.id);
            const gates = readGates(candidate.id).map(gate => ({ command: gate.command, code: gate.code, timedOut: gate.timedOut, summary: gate.stdout.slice(-1800), error: gate.stderr.slice(-800) }));
            const packet = await judgePacket(candidatePaths(candidate.id).tree, base, candidate.revision, relative, gates);
            atomicJson(path.join(taskDir, "reviews", revisionSet, `${candidate.id}-evidence.json`), packet);
            return { id: candidate.id, cwd: candidate.cwd, gatesPassed: candidate.gatesPassed, diff: original ? await checked(["git", "diff", original.revision, candidate.revision, "--", relative], candidatePaths(candidate.id).tree) : candidate.diff, packet };
          }));
          const judgePrompt = `Avalie independentemente TODOS os candidatos pelos critérios abaixo. Não altere arquivos. Esta avaliação é sem ferramentas: o pacote contém os arquivos da revisão Git, dependências relevantes, diff e resultados dos gates. Produza diretamente o JSON completo, sem preâmbulo, raciocínio escrito ou Markdown. Seja conciso: reason até 400 caracteres; criterion deve identificar o número/nome do critério sem copiá-lo inteiro; cada achado deve ter evidence e description curtas (até 600 caracteres cada). Não repita elogios nem o código do pacote. Se faltar evidência, registre a limitação em um achado com critério e severidade apropriados; não invente aprovação. Não peça para executar ferramentas, não tente localizar mais arquivos e não reabra a exploração do repositório. Gates reprovados tornam o candidato inelegível. Revise também enfraquecimento de testes/assertions e critérios que continuem sem evidência. Cite arquivo e comportamento em cada achado. Responda somente JSON no formato ${JSON.stringify({ judge: judgeId, candidates: reviewedCandidates.map(candidate => ({ id: candidate.id, eligible: candidate.gatesPassed, findings: [] })), preference: null, reason: "Justificativa comparativa" })}. findings deve conter criterion, severity (minor|major|blocker), evidence, description. A preferência pode ser null.\n${JSON.stringify(task)}\n${JSON.stringify(evidence)}`;
          const finalJudgePrompt = revisionRequest ? `${judgePrompt}\nREVISÃO INCREMENTAL posterior ao benchmark original. Reavalie APENAS o candidato apresentado: o diff contém as mudanças desde a versão anterior, e seu cwd contém o código completo. Verifique o feedback, os detalhes opcionais, a privacidade e se os cálculos foram preservados; não refaça a análise do candidato inalterado. Seja objetivo: leia os arquivos relevantes e conclua com o JSON pedido, evitando exploração repetitiva. Não aprove só pelos números.\n${revisionRequest.feedback}` : judgePrompt;
          const route = config.models[alias];
          if (!route) throw new Error("Rota do julgador ausente.");
          const invokeJudge = async () => {
          const pendingAliases = [alias, ...policy.judges.slice(index + 1).filter((_, pendingIndex) => !existsSync(path.join(taskDir, "reviews", revisionSet, `judge-${index + pendingIndex + 2}.json`)))];
          const available = new Budget(store, BigInt(config.budget.limitMicros)).summary().availableMicros;
          const allocations = allocateJudgeBudgets(available, pendingAliases.map(pendingAlias => config.models[pendingAlias]?.reservationMicros ?? "0"));
          const reservationMicros = String(allocations[0]);
          const pendingPrimary = allocations.slice(1).reduce((sum, amount) => sum + amount, 0n);
          store.append("judge.budget_allocation", { taskId: task.id, alias, reservationMicros, pendingPrimaryMicros: String(pendingPrimary), routeMaximumMicros: route.reservationMicros });
            return worker({ store, config, alias, cwd: workspace, taskId: task.id, role: "judge", prompt: finalJudgePrompt, readOnly: true, auxiliaryReserveFloorMicros: String(pendingPrimary), limits: { reservationMicros, timeoutMinutes: route.timeoutMinutes } });
          };
          const catalog = await createModelRuntime();
          const catalogModel = catalog.getModel(route.provider, route.modelId);
          const expectedThinkingLevel = route.thinkingLevel ?? (catalogModel ? judgeThinkingLevel(catalogModel) : undefined);
          const response = await judgeResponse({ store, cacheFile: path.join(taskDir, "reviews", revisionSet, `${judgeId}-response.json`), taskId: task.id, alias, cwd: workspace, modelId: route.modelId, adapter: route.adapter, ...(expectedThinkingLevel ? { expectedThinkingLevel } : {}), prompt: finalJudgePrompt, allowInvoke: !hooks.humanRevision?.recoverOnly && !hooks.recoverOnly,
            invoke: invokeJudge,
          });
          const parsed = parseJudgeResponse(response.text, { allowTruncatedRejection: response.truncatedRejection });
          if (parsed.repair) store.append("judge.response_format_repaired", { taskId: task.id, alias, callId: response.callId, ...parsed.repair });
          assessment = parsed.assessment;
          assessment.judge = judgeId;
          if (revisionRequest && previous) {
            const revised = assessment.candidates.filter(entry => entry.id === revisionRequest.candidateId);
            const prior = previous.result.assessments.find(entry => entry.judge === judgeId);
            const preserved = candidates.filter(candidate => candidate.id !== revisionRequest.candidateId).map(candidate => {
              if (previous.candidates.find(entry => entry.id === candidate.id)?.revision !== candidate.revision) throw new Error("Candidato preservado mudou desde o julgamento original.");
              const entry = prior?.candidates.find(entry => entry.id === candidate.id);
              if (!entry) throw new Error("Falta julgamento original do candidato preservado.");
              return entry;
            });
            if (revised.length !== 1) throw new Error("Julgamento incremental incompleto ou duplicado.");
            assessment.candidates = [...preserved, ...revised];
            assessment.preference = revised[0]?.eligible && !revised[0].findings.some(finding => finding.severity !== "minor") ? revisionRequest.candidateId : null;
            assessment.reason = `Revisão incremental ${revisionRequest.candidateId}; demais achados preservados da comparação anterior. ${assessment.reason}`;
          }
          if (!revisionRequest) {
            const eligibleIds = candidates.filter(candidate => candidate.gatesPassed).map(candidate => candidate.id);
            if (assessment.candidates.length !== eligibleIds.length || new Set(assessment.candidates.map(entry => entry.id)).size !== eligibleIds.length || assessment.candidates.some(entry => !eligibleIds.includes(entry.id))) throw new Error("Julgamento incompleto dos candidatos com gates aprovados.");
            for (const candidate of candidates.filter(entry => !entry.gatesPassed)) assessment.candidates.push({ id: candidate.id, eligible: false, findings: [{ criterion: "Gates obrigatórios", severity: "blocker", evidence: `Candidato ${candidate.id}: gates.json`, description: "Reprovado pela validação local. Não foi enviado ao julgador e não é elegível." }] });
          }
          for (const entry of assessment.candidates) if (!candidates.find(candidate => candidate.id === entry.id)?.gatesPassed) entry.eligible = false;
          atomicJson(verdictPath, assessment);
          if (revisionRequest) store.append("human_revision.judgment_completed", { taskId: task.id, requestId: revisionRequest.id, alias, callId: response.callId });
        }
        assessments.push(assessment);
        for (const entry of assessment.candidates) {
          const approved = entry.eligible && !entry.findings.some(finding => finding.severity !== "minor");
          terminalLog(`${approved ? "✓ APROVADO" : "✗ REPROVADO"} · julgamento ${config.models[alias]?.modelId ?? alias} · candidato ${entry.id} · ${entry.findings.length} achado(s)${approved ? "" : `\n${entry.findings.map(finding => `${finding.severity} · ${finding.criterion}: ${finding.description}`).join("\n") || assessment.reason}`}`, { tone: approved ? "green" : "red" });
        }
      }
      consolidate(candidates.map(candidate => candidate.id), assessments);
      if (revisionRequest || hooks.recoverOnly) break;
      let changed = false;
      for (const [index, candidate] of candidates.entries()) {
        if (!candidate.gatesPassed) continue;
        const rejected = assessments.flatMap(assessment => assessment.candidates.filter(entry => entry.id === candidate.id && (!entry.eligible || entry.findings.some(finding => finding.severity !== "minor"))).map(entry => ({ judge: assessment.judge, reason: assessment.reason, ...entry })));
        if (!rejected.length) continue;
        const alias = policy.models[index];
        if (!alias) throw new Error("Modelo do candidato não encontrado.");
        const updated = await correctOnce(candidate, alias, JSON.stringify(rejected), "julgamento reprovado");
        if (!updated) continue;
        candidates[index] = await correctGates(updated, alias);
        changed = true;
      }
      if (!changed) break;
    }
    const result = consolidate(candidates.map(c => c.id), assessments);
    atomicJson(path.join(taskDir, "comparison.json"), { taskId: task.id, base, branch, candidates, result, ...(revisionRequest ? { humanRevision: revisionRequest.id } : {}) });
    if (revisionRequest) store.append("human_revision.completed", { taskId: task.id, candidateId: revisionRequest.candidateId, requestId: revisionRequest.id, eligible: result.eligible }, `human-completed:${revisionRequest.id}`);
    if (!existsSync(path.join(root, `avaliacao-${task.id}.md`))) writeFileSync(path.join(root, `avaliacao-${task.id}.md`), `# Avaliação humana — ${task.title}\n\n${humanRevisionPreparation(task.id)}\nCandidatos preservados em ${taskDir}. Use os caminhos cwd em comparison.json para testar cada versão.\n\n${(task.humanQuestions ?? ["Qual versão facilita concluir o fluxo?", "Qual apresenta o resultado mais correto?", "Qual explica melhor os números?", "Qual trata melhor poucos dados e erros?", "Qual escolheria e o que corrigiria?"]).map((q, i) => `${i + 1}. ${q}\n\nResposta (A/B/empate/nenhuma/não avaliado):\n\n`).join("\n")}\nApós testar, use yarn harness accept ${task.id} A (ou B).\n${humanRevisionCommands(task.id, task.stageId)}`);
    store.snapshot({ phase: result.eligible.length ? "awaiting_human" : "blocked", taskId: task.id, comparison: path.join(taskDir, "comparison.json"), budget: new Budget(store, BigInt(config.budget.limitMicros)).summary() });
    terminalLog(result.eligible.length ? `✓ Comparação concluída · candidatos elegíveis: ${result.eligible.join(", ")}` : "✗ Nenhum candidato aprovado · correções esgotadas · intervenção humana necessária", { tone: result.eligible.length ? "green" : "red" });
    terminalResult(`${result.eligible.length ? "Tarefa pronta para avaliação" : "Comparação encerrada sem candidato elegível"}. Preferência automática: ${result.preference ?? "sem consenso"}.\nAbra avaliacao-${task.id}.md e teste as duas worktrees.`);
  } catch (error) {
    store.append("run.blocked", { error: String(error) });
    store.snapshot({ phase: "blocked", error: String(error), budget: new Budget(store, BigInt(config.budget.limitMicros)).summary() });
    throw error;
  } finally { store.close(); }
}

export async function acceptTask(root: string, taskId: string, candidateId: string) {
  const { plan, directory } = activeStage(root);
  if (!plan.tasks.some(task => task.id === taskId)) throw new Error("Tarefa desconhecida na etapa ativa.");
  const store = new EventStore(directory);
  try {
    const pending = store.events.filter(event => event.type === "human_revision.started" && event.payload.taskId === taskId).at(-1);
    if (pending && !store.events.some(event => event.type === "human_revision.completed" && event.payload.requestId === pending.payload.requestId)) throw new Error("Revisão humana pendente; aceite bloqueado até revalidação e novos julgamentos.");
    const file = path.join(store.directory, "tasks", taskId, "comparison.json");
    const comparison = JSON.parse(readFileSync(file, "utf8")) as { base: string; branch: string; result: { eligible: string[] }; candidates: { id: string; revision: string; cwd: string; gatesPassed: boolean }[] };
    const candidate = comparison.candidates.find(c => c.id === candidateId);
    if (!candidate || !candidate.gatesPassed || !comparison.result.eligible.includes(candidateId)) throw new Error("Candidato sem elegibilidade para integração.");
    const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
    if (await checked(["git", "branch", "--show-current"], repo) !== comparison.branch) throw new Error("Branch mudou.");
    const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
    const relative = path.relative(repo, path.resolve(root, config.project.workspace));
    if (await checked(["git", "rev-parse", `${comparison.base}:${relative}`], repo) !== await checked(["git", "rev-parse", `HEAD:${relative}`], repo)) throw new Error("Aplicação mudou desde os gates. Revalide a integração antes do aceite.");
    if (await checked(["git", "status", "--porcelain"], candidate.cwd)) throw new Error("Candidato alterado após os gates.");
    if (await checked(["git", "rev-parse", "HEAD"], candidate.cwd) !== candidate.revision) throw new Error("Revisão do candidato mudou.");
    await integrateCandidate(repo, comparison.base, candidate.revision, relative);
    store.append("task.accepted", { taskId, candidateId, revision: candidate.revision, actor: "human" }, `accept:${taskId}`);
    const accepted = new Set(store.events.filter(event => event.type === "task.accepted").map(event => String(event.payload.taskId)));
    const pilotComplete = config.execution && config.execution.allowedTaskIds.every(id => accepted.has(id));
    const complete = plan.tasks.every(task => accepted.has(task.id));
    store.snapshot({ phase: pilotComplete ? "pilot_complete" : complete ? "complete" : "paused", accepted: taskId, next: pilotComplete ? "Avaliar piloto antes de autorizar continuação." : complete ? "Etapa concluída." : "yarn harness run" });
    terminalResult(pilotComplete ? "Candidato integrado. Piloto concluído: execução pausada para avaliar custos e qualidade antes de autorizar as outras tarefas." : complete ? "Candidato integrado. Todas as tarefas da etapa foram aceitas." : "Candidato integrado. Execute yarn harness run para a próxima tarefa.");
  } finally { store.close(); }
}
