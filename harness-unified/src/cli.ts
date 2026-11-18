import path from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { EventStore } from "./state/store.js";
import { importMirror } from "./state/import.js";
import { Budget } from "./state/budget.js";
import { configSchema, planSchema } from "./config/schema.js";
import { simulate } from "./simulation.js";
import { runTask, acceptTask, taskContext } from "./runner.js";

const [command = "help", argument] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "..");
const directory = path.join(root, ".harness", "runs", "preparation");
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

try {
  if (["run", "resume", "accept"].includes(command)) {
    const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
    if (command === "accept") {
      const candidate = process.argv[4];
      if (!argument || !candidate) throw new Error("Use yarn harness accept <taskId> <A|B>.");
      await acceptTask(root, argument, candidate);
    } else {
      if (config.environmentFile) Object.assign(process.env, parseEnv(readFileSync(path.resolve(root, config.environmentFile), "utf8")));
      await runTask(root, argument);
    }
  } else if (command === "validate") {
    configSchema.parse(readJson(path.join(root, "harness.config.json")));
    const plan = planSchema.parse(readJson(path.join(root, "plan.json")));
    for (const task of plan.tasks) taskContext(root, task);
    console.log("Configuração, plano e hashes das fontes válidos.");
  } else if (["status", "costs"].includes(command) && existsSync(path.join(root, ".harness", "runs", "3-insights", "state.json"))) {
    console.log(readFileSync(path.join(root, ".harness", "runs", "3-insights", "state.json"), "utf8"));
  } else if (["import", "status", "costs", "simulate"].includes(command)) {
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
    console.log("Comandos: validate, run [taskId], resume [taskId], accept <taskId> <A|B>, import <state.json>, status, costs.");
    if (command !== "help") process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
