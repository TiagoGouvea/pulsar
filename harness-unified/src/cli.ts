import { acceptedApplicationAdrs } from "./adrs.js";
import { adrProposalsReport } from "./adr-proposals.js";
import { controlledRun } from "./operator-terminal.js";
import { updateActorLimit, type LimitScope } from "./limit-command.js";
import { activeStage, stageStatus } from "./stage.js";
import { preflightModels } from "./preflight.js";
import { inspectTaskSize } from "./task-sizing.js";
import { taskProgress } from "./task-progress.js";
import { stageTimings, formatTimings } from "./time-report.js";
import { reconcileCharges } from "./reconciliation.js";
import path from "node:path";
import { updateBudget } from "./budget-command.js";
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { terminalResult } from "./terminal.js";
import { approveTestAmendments } from "./test-amendments.js";
import { rebaseCandidate } from "./rebase.js";
import { livePreflight, type PreflightCheck } from "./preflight-live.js";
import { EventStore, atomicJson, eventSchema } from "./state/store.js";
import { importMirror } from "./state/import.js";
import { Budget } from "./state/budget.js";
import { configSchema, planSchema } from "./config/schema.js";
import { simulate } from "./simulation.js";
import { previewCandidates, previewDiagnosticA } from "./preview.js";
import { demoDocuments, seedPreviewDemo } from "./emulator-demo.js";
import { runTask, acceptTask, taskContext } from "./runner.js";

const [command = "help", argument] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "..");
const directory = path.join(root, ".harness", "runs", "preparation");
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const roleAliases = (config: ReturnType<typeof configSchema.parse>) => [...new Set(Object.values(config.roles).flatMap(policy => [...policy.models, ...policy.judges]))];
const printPreflight = (checks: PreflightCheck[]) => { for (const check of checks) console.log(`${check.status === "ok" ? "✓" : check.status === "warn" ? "!" : "✗"} ${check.name}: ${check.detail}`); };

try {
  if (["run", "resume", "accept", "revise", "review", "rejudge"].includes(command)) {
    const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
    if (command === "accept") {
      const candidate = process.argv[4];
      if (!argument || !candidate || process.argv.slice(5).some(option => !["--override-judges", "--rebased"].includes(option))) throw new Error("Use yarn harness accept <taskId> <A|B> [--override-judges] [--rebased].");
      await acceptTask(root, argument, candidate, process.argv.includes("--override-judges"), process.argv.includes("--rebased"));
    } else {
      if (config.environmentFile) Object.assign(process.env, parseEnv(readFileSync(path.resolve(root, config.environmentFile), "utf8")));
      if (["run", "resume", "revise"].includes(command) && !["--check", "--gates-only", "--recover-only"].some(flag => process.argv.includes(flag))) {
        const checks = await livePreflight(config, { aliases: roleAliases(config), appCwd: path.resolve(root, config.project.workspace) });
        printPreflight(checks);
        if (checks.some(check => check.status === "fail")) throw new Error("Pré-voo reprovado: nenhuma reserva ou chamada foi feita. Corrija os itens acima e repita o comando.");
      }
      const nonInteractive = process.argv.includes("--non-interactive");
      const interactive = (process.stdin.isTTY && process.stdout.isTTY) && !nonInteractive && !process.argv.includes("--check") && !process.argv.includes("--recover-only") && !process.argv.includes("--gates-only");
      if (command === "rejudge") {
        const candidateId = process.argv[4];
        const judgeAlias = process.argv[5];
        if (!argument || !candidateId || !judgeAlias || process.argv.slice(6).some(option => !["--check", "--non-interactive"].includes(option))) throw new Error("Use yarn harness rejudge <taskId> <A|B> <judge-alias> [--check] [--non-interactive].");
        await controlledRun(root, { command: "review", taskId: argument, candidateId }, selection => runTask(root, selection.taskId, { humanRevision: { candidateId: selection.candidateId ?? candidateId, retryJudgeAlias: judgeAlias, checkOnly: process.argv.includes("--check") } }), interactive);
      } else if (command === "revise" || command === "review") {
        const candidateId = process.argv[4];
        if (!argument || !candidateId || process.argv.slice(5).some(option => !["--check", "--recover-only", "--gates-only", "--non-interactive"].includes(option))) throw new Error("Use yarn harness revise ou review <taskId> <A|B> [--check|--recover-only|--gates-only] [--non-interactive].");
        await controlledRun(root, { command, taskId: argument, candidateId }, selection => runTask(root, selection.taskId, { gatesOnly: selection.gatesOnly ?? process.argv.includes("--gates-only"), humanRevision: { manual: selection.command === "review", candidateId: (selection.candidateId ?? candidateId), checkOnly: process.argv.includes("--check"), recoverOnly: process.argv.includes("--recover-only") } }), interactive);
      } else {
        if (process.argv.slice(argument === undefined || argument.startsWith("--") ? 3 : 4).some(option => !["--check", "--gates-only", "--recover-only", "--non-interactive"].includes(option))) throw new Error("Use yarn harness run [taskId] [--check] ou resume [taskId] [--check|--gates-only|--recover-only] [--non-interactive].");
        const selectedTask = argument === "--check" || argument?.startsWith("--") ? undefined : argument;
        await controlledRun(root, { command: command as "run" | "resume", ...(selectedTask ? { taskId: selectedTask } : {}) }, selection => runTask(root, selection.taskId, { checkOnly: process.argv.includes("--check"), gatesOnly: selection.gatesOnly ?? process.argv.includes("--gates-only"), recoverOnly: process.argv.includes("--recover-only") }), interactive);
      }
    }
  } else if (command === "limits") {
    if (argument !== "set" || process.argv.length !== 8 || !["cost", "time"].includes(process.argv[6] ?? "")) throw new Error("Use yarn harness limits set <alias> <primary|repair|human-revision> <cost|time> <valor>.");
    terminalResult(updateActorLimit(root, (process.argv[4] ?? ""), process.argv[5] as LimitScope, process.argv[6] as "cost" | "time", (process.argv[7] ?? "")));
  } else if (command === "budget") {
    if (process.argv.length !== 5) throw new Error("Use yarn harness budget add <dólares> ou budget set <dólares>.");
    terminalResult(updateBudget(root, argument ?? "", process.argv[4] ?? ""));
  } else if (command === "rebase") {
    await rebaseCandidate(root, argument ?? "", process.argv[4] ?? "");
  } else if (command === "approve-tests") {
    await approveTestAmendments(root, argument ?? "", process.argv[4] ?? "", process.argv[5] ?? "");
  } else if (command === "preview-diagnostic") {
    await previewDiagnosticA(root, argument);
  } else if (command === "preview") {
    await previewCandidates(root, argument);
  } else if (command === "demo-seed") {
    const result = await seedPreviewDemo(root, argument === "--all-local-users");
    atomicJson(path.join(root, ".harness", "preview", `demo-${result.today}.json`), { schemaVersion: 1, ...result, fixture: demoDocuments("template", result.today) });
    console.log(result.results.map(item => `${item.candidate}: ${item.users} usuário(s) · ${item.projectId}`).join("\n"));
    console.log(`Histórico fictício carregado: ${result.users} usuário(s) local(is), ${result.days} dias, ${result.indicators} indicadores e ${result.entriesPerUser} registros por usuário. Volte aos dashboards A e B para comparar.`);
  } else if (command === "preflight") {
    const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
    const { plan, stageId } = activeStage(root);
    if (config.environmentFile) Object.assign(process.env, parseEnv(readFileSync(path.resolve(root, config.environmentFile), "utf8")));
    for (const task of plan.tasks) taskContext(root, task);
    if (config.execution?.allowedTaskIds.some(id => !plan.tasks.some(task => task.id === id))) throw new Error("Piloto referencia tarefa inexistente.");
    const models = await preflightModels(config);
    console.log(JSON.stringify({ stageId, limitMicros: config.budget.limitMicros, execution: config.execution, models }, null, 2));
    const checks = await livePreflight(config, { aliases: roleAliases(config), appCwd: path.resolve(root, config.project.workspace) });
    printPreflight(checks);
    if (checks.some(check => check.status === "fail")) throw new Error("Pré-voo reprovado: corrija os itens acima antes de iniciar. Nenhum modelo foi chamado.");
    terminalResult("Pré-voo aprovado: catálogo, fontes, chaves, saldo, portas e carga. Sem requisições de inferência.");
  } else if (command === "plan-check") {
    const plan = planSchema.parse(readJson(path.join(root, "plan.json")));
    const progress = new Map([...new Set(plan.tasks.map(task => task.stageId))].map(stageId => [stageId, taskProgress(root, plan.tasks.filter(task => task.stageId === stageId), new Set())]));
    if ([...progress.values()].some(stage => stage.source === "equal-legacy")) throw new Error("🤖 Ao distribuir as tarefas, defina weightPercent para todas e faça a etapa somar 100%. O peso representa escopo, não tempo esperado.");
    for (const task of plan.tasks) {
      const eventsFile = path.join(root, ".harness", "runs", task.stageId, "events.jsonl");
      const accepted = existsSync(eventsFile) && readFileSync(eventsFile, "utf8").split("\n").filter(Boolean).some(line => {
        const event = JSON.parse(line) as { type?: string; payload?: { taskId?: string } };
        return event.type === "task.accepted" && event.payload?.taskId === task.id;
      });
      const sizing = inspectTaskSize(task);
      console.log(JSON.stringify({ ...sizing, weightPercent: progress.get(task.stageId)?.tasks.find(entry => entry.taskId === task.id)?.weightPercent, accepted, ...(accepted ? { action: "preserve-history", message: "Tarefa aceita: preservar histórico; regra de tamanho vale para novos ensaios." } : {}) }));
    }
    terminalResult("Análise local de tamanho. Não divide tarefas automaticamente nem altera ensaios já iniciados.");
  } else if (command === "validate") {
    const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
    acceptedApplicationAdrs(root, config);
    const { plan } = activeStage(root);
    for (const task of plan.tasks) taskContext(root, task);
    console.log("Configuração, plano e hashes das fontes válidos.");
  } else if (["status", "costs"].includes(command)) {
    console.log(JSON.stringify(stageStatus(root, argument), null, 2));
  } else if (command === "adr-compliance") {
    if (!argument || !/^[\w-]+$/.test(argument)) throw new Error("Use yarn harness adr-compliance <taskId>.");
    const review = path.join(root, `aderencia-adrs-${argument}.md`);
    terminalResult(existsSync(review) ? readFileSync(review, "utf8") : "Ainda não há avaliação de ADRs para esta tarefa. Nenhum modelo foi chamado; avaliações antigas não são reclassificadas automaticamente.");
  } else if (command === "adr-proposals") {
    if (argument && !/^[\w-]+$/.test(argument)) throw new Error("Use yarn harness adr-proposals [taskId].");
    const active = activeStage(root);
    const events = existsSync(path.join(active.directory, "events.jsonl")) ? readFileSync(path.join(active.directory, "events.jsonl"), "utf8").split("\n").filter(Boolean).map(line => eventSchema.parse(JSON.parse(line))) : [];
    terminalResult(adrProposalsReport({ directory: active.directory, events }, argument));
  } else if (command === "timings") {
    const report = stageTimings(root, argument?.startsWith("--") ? undefined : argument);
    console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : formatTimings(report));
  } else if (command === "reconcile") {
    const active = activeStage(root);
    const stageId = argument?.startsWith("--") || !argument ? active.stageId : argument;
    if (!/^[\w-]+$/.test(stageId)) throw new Error("Etapa inválida.");
    const configFile = stageId === active.stageId ? path.join(root, "harness.config.json") : path.join(root, "stages", stageId, "harness.config.json");
    const config = configSchema.parse(readJson(configFile));
    if (config.environmentFile) Object.assign(process.env, parseEnv(readFileSync(path.resolve(root, config.environmentFile), "utf8")));
    const store = new EventStore(path.join(root, ".harness/runs", stageId));
    try {
      const start = performance.now();
      const report = await reconcileCharges(store, config, { dryRun: process.argv.includes("--check"), maxRequests: 500, deadlineMs: 25000 });
      if (!process.argv.includes("--check")) store.append("billing.reconciliation", { ...report, durationMs: performance.now() - start });
      console.log(JSON.stringify(report, null, 2));
      terminalResult("Conciliação encerrada. Nenhum modelo foi chamado e nenhum teto foi aumentado. 👤 Confira o saldo acima antes de executar resume.");
    } finally { store.close(); }
  } else if (["import", "simulate"].includes(command)) {
    const store = new EventStore(command === "simulate" ? path.join(root, ".harness", "runs", "simulation") : directory);
    try {
      if (command === "simulate") {
        console.log(JSON.stringify(simulate(store, readJson(path.join(root, "harness.simulation.json")), readJson(path.join(root, "plan.json"))), null, 2));
      } else if (command === "import") {
        if (!argument) throw new Error("Informe o arquivo state.json exportado pelo Codex.");
        console.log(JSON.stringify(importMirror(store, path.resolve(argument)), null, 2));
      } else {
        const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
        console.log(JSON.stringify({ phase: "preparation", events: store.events.length, budget: new Budget(store, BigInt(config.budget.limitMicros)).summary(), next: "yarn harness validate" }, null, 2));
      }
    } finally { store.close(); }
  } else {
    console.log("Comandos: adr-compliance <taskId>, adr-proposals [taskId], review <taskId> <A|B> [--check|--gates-only|--recover-only], limits set <alias> <primary|repair|human-revision> <cost|time> <valor>, preflight, plan-check, budget add <dólares>, budget set <dólares>, preview [taskId], preview-diagnostic [taskId], demo-seed --all-local-users, validate, run [taskId] [--check], resume [taskId] [--check] [--gates-only], revise <taskId> <A|B> [--check] [--recover-only], approve-tests <taskId> <A|B> <revision>, accept <taskId> <A|B> [--override-judges] [--rebased], rebase <taskId> <A|B>, import <state.json>, status [stageId], costs [stageId], timings [stageId] [--json], reconcile [stageId] [--check].");
    console.log("Opção de run, resume, revise e review: --non-interactive desativa menus e perguntas, mesmo em TTY. Em bloqueios, salva o estado, imprime comandos de continuação e encerra com código 1; não aprova decisões nem aumenta limites automaticamente. Para consultar sem modelos, combine com --check.");
    if (command !== "help") process.exitCode = 1;
  }
} catch (error) {
  terminalResult([error instanceof Error ? error.message : String(error), ...(["run", "resume", "revise", "review"].includes(command) ? ["🤖 O agente orquestrador deve investigar esta interrupção.\n\n👤 Opcional, para consultar o estado sem chamadas a modelos:\nyarn harness status\nyarn harness costs"] : [])].join("\n\n"), true);
  process.exitCode = 1;
}
