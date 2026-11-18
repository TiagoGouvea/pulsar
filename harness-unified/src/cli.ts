import path from "node:path";
import { readFileSync } from "node:fs";
import { EventStore } from "./state/store.js";
import { importMirror } from "./state/import.js";
import { Budget } from "./state/budget.js";
import { configSchema, planSchema } from "./config/schema.js";
import { simulate } from "./simulation.js";

const [command = "help", argument] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "..");
const directory = path.join(root, ".harness", "runs", "preparation");
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

try {
  if (command === "validate") {
    configSchema.parse(readJson(path.join(root, "harness.config.json")));
    planSchema.parse(readJson(path.join(root, "plan.json")));
    console.log("Configuração e plano válidos.");
  } else if (["import", "status", "costs", "simulate"].includes(command)) {
    const store = new EventStore(command === "simulate" ? path.join(root, ".harness", "runs", "simulation") : directory);
    try {
      if (command === "simulate") {
        console.log(JSON.stringify(simulate(store, readJson(path.join(root, "harness.config.json")), readJson(path.join(root, "plan.json"))), null, 2));
      } else if (command === "import") {
        if (!argument) throw new Error("Informe o arquivo state.json exportado pelo Codex.");
        console.log(JSON.stringify(importMirror(store, path.resolve(argument)), null, 2));
      } else {
        const config = configSchema.parse(readJson(path.join(root, "harness.config.json")));
        console.log(JSON.stringify({ phase: "preparation", events: store.events.length, budget: new Budget(store, BigInt(config.budget.limitMicros)).summary(), next: "yarn harness validate" }, null, 2));
      }
    } finally { store.close(); }
  } else {
    console.log("Comandos disponíveis neste bloco: validate, simulate, import <state.json>, status, costs.");
    if (command !== "help") process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
