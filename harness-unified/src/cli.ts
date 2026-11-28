import { activeStage, stageStatus } from "./stage.js";
import { preflightModels } from "./preflight.js";
import { inspectTaskSize } from "./task-sizing.js";
import path from "node:path";
import { updateBudget } from "./budget-command.js";
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { terminalResult } from "./terminal.js";
import { approveTestAmendments } from "./test-amendments.js";
import { EventStore, atomicJson } from "./state/store.js";
import { importMirror } from "./state/import.js";
import { Budget } from "./state/budget.js";
import { configSchema, planSchema } from "./config/schema.js";
import { simulate } from "./simulation.js";
import { previewCandidates, previewDiagnosticA } from "./preview.js";
import { demoDocuments, seedEmulatorDemo } from "./emulator-demo.js";
import { runTask, acceptTask, taskContext } from "./runner.js";

const [command = "help", argument] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "..");
const directory = path.join(root, ".harness", "runs", "preparation");
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

try {
  if (["run", "resume", "accept", "revise"].includes(command)) {
    const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
    if (command === "accept") {
      const candidate = process.argv[4];
      if (!argument || !candidate) throw new Error("Use yarn harness accept <taskId> <A|B>.");
      await acceptTask(root, argument, candidate);
    } else {
      if (config.environmentFile) Object.assign(process.env, parseEnv(readFileSync(path.resolve(root, config.environmentFile), "utf8")));
      if (command === "revise") {
        const candidateId = process.argv[4];
        if (!argument || !candidateId || process.argv.slice(5).some(option => !["--check", "--recover-only"].includes(option))) throw new Error("Use yarn harness revise <taskId> <A|B> [--check] [--recover-only].");
        await runTask(root, argument, { humanRevision: { candidateId, checkOnly: process.argv.includes("--check"), recoverOnly: process.argv.includes("--recover-only") } });
      } else {
        if (process.argv.slice(argument === "--check" || argument === undefined ? 3 : 4).some(option => !["--check", "--gates-only", "--recover-only"].includes(option))) throw new Error("Use yarn harness run [taskId] [--check] ou resume [taskId] [--check].");
        await runTask(root, argument === "--check" ? undefined : argument, { checkOnly: process.argv.includes("--check"), gatesOnly: process.argv.includes("--gates-only"), recoverOnly: process.argv.includes("--recover-only") });
      }
    }
  } else if (command === "budget") {
    if (process.argv.length !== 5) throw new Error("Use yarn harness budget add <dólares> ou budget set <dólares>.");
    terminalResult(updateBudget(root, argument ?? "", process.argv[4] ?? ""));
  } else if (command === "approve-tests") {
    await approveTestAmendments(root, argument ?? "", process.argv[4] ?? "", process.argv[5] ?? "");
  } else if (command === "preview-diagnostic") {
    await previewDiagnosticA(root, argument);
  } else if (command === "preview") {
    await previewCandidates(root, argument);
  } else if (command === "demo-seed") {
    const result = await seedEmulatorDemo(argument === "--all-local-users");
    atomicJson(path.join(root, ".harness", "preview", `demo-${result.today}.json`), { schemaVersion: 1, ...result, fixture: demoDocuments("template", result.today) });
    console.log(`Histórico fictício carregado: ${result.users} usuário(s) local(is), ${result.days} dias, ${result.indicators} indicadores e ${result.entriesPerUser} registros por usuário. Volte aos dashboards A e B para comparar.`);
  } else if (command === "preflight") {
    const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
    const { plan, stageId } = activeStage(root);
    if (config.environmentFile) Object.assign(process.env, parseEnv(readFileSync(path.resolve(root, config.environmentFile), "utf8")));
    for (const task of plan.tasks) taskContext(root, task);
    if (config.execution?.allowedTaskIds.some(id => !plan.tasks.some(task => task.id === id))) throw new Error("Piloto referencia tarefa inexistente.");
    const models = await preflightModels(config);
    console.log(JSON.stringify({ stageId, limitMicros: config.budget.limitMicros, execution: config.execution, models }, null, 2));
    terminalResult("Preflight local aprovado: catálogo, credenciais presentes e fontes. Sem requisições de inferência; saldo e geração real ainda dependem dos provedores.");
  } else if (command === "plan-check") {
    const plan = planSchema.parse(readJson(path.join(root, "plan.json")));
    for (const task of plan.tasks) {
      const eventsFile = path.join(root, ".harness", "runs", task.stageId, "events.jsonl");
      const accepted = existsSync(eventsFile) && readFileSync(eventsFile, "utf8").split("\n").filter(Boolean).some(line => {
        const event = JSON.parse(line) as { type?: string; payload?: { taskId?: string } };
        return event.type === "task.accepted" && event.payload?.taskId === task.id;
      });
      const sizing = inspectTaskSize(task);
      console.log(JSON.stringify({ ...sizing, accepted, ...(accepted ? { action: "preserve-history", message: "Tarefa aceita: preservar histórico; regra de tamanho vale para novos ensaios." } : {}) }));
    }
    terminalResult("Análise local de tamanho. Não divide tarefas automaticamente nem altera ensaios já iniciados.");
  } else if (command === "validate") {
    configSchema.parse(readJson(path.join(root, "harness.config.json")));
    const { plan } = activeStage(root);
    for (const task of plan.tasks) taskContext(root, task);
    console.log("Configuração, plano e hashes das fontes válidos.");
  } else if (["status", "costs"].includes(command)) {
    console.log(JSON.stringify(stageStatus(root, argument), null, 2));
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
    console.log("Comandos: preflight, plan-check, budget add <dólares>, budget set <dólares>, preview [taskId], preview-diagnostic [taskId], demo-seed --all-local-users, validate, run [taskId] [--check], resume [taskId] [--check] [--gates-only], revise <taskId> <A|B> [--check] [--recover-only], approve-tests <taskId> <A|B> <revision>, accept <taskId> <A|B>, import <state.json>, status [stageId], costs [stageId].");
    if (command !== "help") process.exitCode = 1;
  }
} catch (error) {
  terminalResult(error instanceof Error ? error.message : String(error), true);
  process.exitCode = 1;
}
