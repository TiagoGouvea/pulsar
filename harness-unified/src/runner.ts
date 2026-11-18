import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { configSchema, planSchema, resolvePolicy } from "./config/schema.js";
import { EventStore, atomicJson } from "./state/store.js";
import { invokeWorker } from "./worker.js";
import { Budget } from "./state/budget.js";
import { applicationEnvironment, checked, processCommand } from "./process.js";
import { assessmentSchema, consolidate } from "./comparison.js";
import { terminalLog } from "./terminal.js";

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

export async function runTask(root: string, taskId?: string) {
  const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
  const plan = planSchema.parse(JSON.parse(readFileSync(path.join(root, "plan.json"), "utf8")));
  const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
  const branch = await checked(["git", "branch", "--show-current"], repo);
  if (!branch) throw new Error("Selecione o branch da etapa antes de executar.");
  const workspace = path.resolve(root, config.project.workspace);
  const relative = path.relative(repo, workspace);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Aplicação deve ser uma subpasta do monorepo.");
  if (await checked(["git", "status", "--porcelain", "--", relative], repo)) throw new Error("Há alterações locais na aplicação alvo. Preserve-as em commit antes de criar os candidatos.");
  const store = new EventStore(path.join(root, ".harness", "runs", "3-insights"));
  try {
    const pinned = store.events.find(event => event.type === "run.started");
    if (pinned && pinned.payload.branch !== branch) throw new Error("Branch diferente daquele fixado na execução.");
    store.append("run.started", { branch }, "run:start");
    const accepted = new Set(store.events.filter(e => e.type === "task.accepted").map(e => String(e.payload.taskId)));
    const task = taskId ? plan.tasks.find(t => t.id === taskId) : plan.tasks.find(t => !accepted.has(t.id));
    if (!task) throw new Error("Nenhuma tarefa pendente encontrada.");
    if (accepted.has(task.id)) throw new Error("Tarefa já aceita.");
    if (task.dependencies.some(dep => !accepted.has(dep))) throw new Error("Aceite a tarefa anterior antes de iniciar esta dependência.");
    const policy = resolvePolicy(config, "implementer", task.stageId, task.id);
    if (policy.mode !== "compare") throw new Error("Este fluxo produtivo exige comparação de implementadores.");
    for (const alias of [...policy.models, ...policy.judges]) {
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
    const protocol = { base, branch, task, policy, models: config.models };
    const protocolHash = createHash("sha256").update(JSON.stringify(protocol)).digest("hex");
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { protocolHash: string };
      if (manifest.protocolHash !== protocolHash) throw new Error("Base, tarefa ou configuração mudou. Preserve o ensaio atual e revise o manifesto antes de iniciar outro.");
    } else atomicJson(manifestPath, { protocolHash, ...protocol });
    const candidates = [];
    for (const [index, alias] of policy.models.entries()) {
      const id = String.fromCharCode(65 + index);
      const candidateDir = path.join(taskDir, id);
      const resultPath = path.join(candidateDir, "candidate.json");
      if (existsSync(resultPath)) {
        candidates.push(JSON.parse(readFileSync(resultPath, "utf8")) as { id: string; gatesPassed: boolean; cwd: string; diff: string; revision: string });
        continue;
      }
      const tree = path.join(root, ".harness", "worktrees", `${task.id}-${id}`);
      if (!existsSync(tree)) await checked(["git", "worktree", "add", "--detach", tree, base], repo);
      const cwd = path.join(tree, relative);
      console.log("");
      terminalLog(`${task.title} · candidato ${id} · ${alias}`, { tone: "blue" });
      const applicationEnv = await applicationEnvironment(cwd, config.project.nodeVersion);
      terminalLog(`Node da aplicação · ${await checked(["node", "--version"], cwd, 30_000, applicationEnv)}`, { tone: "cyan" });
      await checked(["yarn", "install", "--frozen-lockfile"], cwd, 600_000, applicationEnv);
      await invokeWorker({ store, config, alias, cwd, taskId: task.id, role: "implementer", prompt, readOnly: false, applicationEnv });
      const gateResults = [];
      for (const command of ["typecheck", "lint", "test", "build", "test:e2e:emulators"]) {
        terminalLog(`${task.id} · candidato ${id} · gate ${command}`, { tone: "cyan" });
        const result = await processCommand(["yarn", command], cwd, "", undefined, applicationEnv);
        gateResults.push({ command, ...result });
        if (result.code !== 0 || result.timedOut) break;
      }
      atomicJson(path.join(candidateDir, "gates.json"), gateResults);
      const changes = await checked(["git", "status", "--porcelain", "--untracked-files=all"], tree);
      const outside = changes.split("\n").filter(Boolean).some(line => !line.slice(3).startsWith(relative + "/"));
      if (outside) throw new Error(`Candidato ${id} alterou arquivos fora da aplicação. Worktree preservada em ${tree}.`);
      await checked(["git", "add", "--", relative], tree);
      await checked(["git", "-c", "user.name=harness-unified", "-c", "user.email=harness@localhost", "commit", "--allow-empty", "-m", `candidate(${task.id}): ${id}`], tree);
      const revision = await checked(["git", "rev-parse", "HEAD"], tree);
      const diff = await checked(["git", "diff", `${base}...HEAD`, "--", relative], tree);
      const candidate = { id, cwd, revision, diff, gatesPassed: gateResults.every(gate => gate.code === 0 && !gate.timedOut) };
      atomicJson(resultPath, candidate);
      candidates.push(candidate);
    }
    const assessments = [];
    for (const [index, alias] of policy.judges.entries()) {
      const judgeId = `judge-${index + 1}`;
      const verdictPath = path.join(taskDir, `${judgeId}.json`);
      if (existsSync(verdictPath)) { assessments.push(assessmentSchema.parse(JSON.parse(readFileSync(verdictPath, "utf8")))); continue; }
      const evidence = candidates.map(c => ({ id: c.id, gatesPassed: c.gatesPassed, diff: c.diff }));
      const judgePrompt = `Avalie independentemente TODOS os candidatos pelos critérios abaixo. Não altere arquivos. Gates reprovados tornam o candidato inelegível. Cite arquivo e comportamento em cada achado. Responda somente JSON no formato ${JSON.stringify({ judge: judgeId, candidates: candidates.map(c => ({ id: c.id, eligible: c.gatesPassed, findings: [] })), preference: null, reason: "Justificativa comparativa" })}. findings deve conter criterion, severity (minor|major|blocker), evidence, description. A preferência pode ser null.\n${JSON.stringify(task)}\n${JSON.stringify(evidence)}`;
      const response = await invokeWorker({ store, config, alias, cwd: workspace, taskId: task.id, role: "judge", prompt: judgePrompt, readOnly: true });
      const assessment = assessmentSchema.parse(parseObject(response.text));
      assessment.judge = judgeId;
      for (const result of assessment.candidates) if (!candidates.find(c => c.id === result.id)?.gatesPassed) result.eligible = false;
      atomicJson(verdictPath, assessment);
      assessments.push(assessment);
    }
    const result = consolidate(candidates.map(c => c.id), assessments);
    atomicJson(path.join(taskDir, "comparison.json"), { taskId: task.id, base, branch, candidates, result });
    writeFileSync(path.join(root, `avaliacao-${task.id}.md`), `# Avaliação humana — ${task.title}\n\nCandidatos preservados em ${taskDir}. Use os caminhos cwd em comparison.json para testar cada versão.\n\n${["Qual versão facilita concluir o fluxo?", "Qual apresenta o resultado mais correto?", "Qual explica melhor os números?", "Qual trata melhor poucos dados e erros?", "Qual escolheria e o que corrigiria?"].map((q, i) => `${i + 1}. ${q}\n\nResposta (A/B/empate/nenhuma/não avaliado):\n\n`).join("\n")}\nApós testar, use yarn harness accept ${task.id} A (ou B).\n`);
    store.snapshot({ phase: "awaiting_human", taskId: task.id, comparison: path.join(taskDir, "comparison.json"), budget: new Budget(store, BigInt(config.budget.limitMicros)).summary() });
    console.log(`\nTarefa pronta para avaliação. Preferência automática: ${result.preference ?? "sem consenso"}.\nAbra avaliacao-${task.id}.md e teste as duas worktrees.`);
  } catch (error) {
    store.append("run.blocked", { error: String(error) });
    store.snapshot({ phase: "blocked", error: String(error), budget: new Budget(store, BigInt(config.budget.limitMicros)).summary() });
    throw error;
  } finally { store.close(); }
}

export async function acceptTask(root: string, taskId: string, candidateId: string) {
  const store = new EventStore(path.join(root, ".harness", "runs", "3-insights"));
  try {
    const file = path.join(store.directory, "tasks", taskId, "comparison.json");
    const comparison = JSON.parse(readFileSync(file, "utf8")) as { base: string; branch: string; result: { eligible: string[] }; candidates: { id: string; revision: string; cwd: string; gatesPassed: boolean }[] };
    const candidate = comparison.candidates.find(c => c.id === candidateId);
    if (!candidate || !candidate.gatesPassed || !comparison.result.eligible.includes(candidateId)) throw new Error("Candidato sem elegibilidade para integração.");
    const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
    if (await checked(["git", "branch", "--show-current"], repo) !== comparison.branch) throw new Error("Branch mudou.");
    const current = await checked(["git", "rev-parse", "HEAD"], repo);
    const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
    const relative = path.relative(repo, path.resolve(root, config.project.workspace));
    if (await checked(["git", "rev-parse", `${comparison.base}:${relative}`], repo) !== await checked(["git", "rev-parse", `HEAD:${relative}`], repo)) throw new Error("Aplicação mudou desde os gates. Revalide a integração antes do aceite.");
    if (await checked(["git", "status", "--porcelain"], candidate.cwd)) throw new Error("Candidato alterado após os gates.");
    if (await checked(["git", "rev-parse", "HEAD"], candidate.cwd) !== candidate.revision) throw new Error("Revisão do candidato mudou.");
    if (current === comparison.base) await checked(["git", "merge", "--ff-only", candidate.revision], repo);
    else await checked(["git", "cherry-pick", candidate.revision], repo);
    store.append("task.accepted", { taskId, candidateId, revision: candidate.revision, actor: "human" }, `accept:${taskId}`);
    store.snapshot({ phase: "paused", accepted: taskId, next: "yarn harness run" });
    console.log("Candidato integrado. Execute yarn harness run para a próxima tarefa.");
  } finally { store.close(); }
}
