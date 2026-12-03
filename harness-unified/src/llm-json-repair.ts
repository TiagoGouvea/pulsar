import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseFromLLM } from "json-llm-repair";
import { atomicJson, type EventStore } from "./state/store.js";

const require = createRequire(import.meta.url);
export const jsonRepairVersion = (require("json-llm-repair/package.json") as { version: string }).version;
export type JsonRepairDiagnostic = {
  library: "json-llm-repair"; version: string; originalText: string;
  libraryStatus: "resolved" | "parse_failed" | "schema_invalid" | "unsafe";
  harnessStatus: "resolved" | "blocked";
  parserOutput?: unknown; parserError?: string; contractIssues?: string[]; fallbackKind?: string;
};
export type RepairObserver = (diagnostic: JsonRepairDiagnostic) => void;

/** Purely local: this package does not invoke a model. */
export function attemptJsonRepair(text: string) {
  try { return { ok: true as const, value: parseFromLLM<unknown>(text, { mode: "repair" }) }; }
  catch (error) { return { ok: false as const, error: String(error) }; }
}

/** Syntax repair must preserve every key/value, including strings inside evidence. */
export function preservesJsonLiterals(source: string, value: unknown): boolean {
  const literals = (text: string): string[] | null => {
    const result: string[] = [];
    let previous = "";
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (!char || /\s/.test(char)) continue;
      if (char === '"') {
        const start = index++;
        for (; index < text.length; index += 1) {
          if (text[index] === "\\") index += 1;
          else if (text[index] === '"') break;
        }
        if (index >= text.length) return null;
        try { result.push(JSON.stringify(JSON.parse(text.slice(start, index + 1)))); }
        catch { return null; }
        previous = "value";
      } else if ("{}[],:".includes(char)) {
        if ((char === "," && ["[", "{", ",", ":"].includes(previous)) || ((char === "]" || char === "}") && previous === ":")) return null;
        previous = char;
      } else {
        const token = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(index))?.[0];
        if (!token) return null;
        result.push(token); index += token.length - 1; previous = "value";
      }
    }
    return result;
  };
  const original = literals(source);
  return original !== null && JSON.stringify(original) === JSON.stringify(literals(JSON.stringify(value)));
}

/** Private full cases plus a small index; replay does not duplicate the same case. */
export function recordJsonRepairCase(store: EventStore, context: { taskId: string; alias: string; modelId: string; callId: string; role: string }, diagnostic: JsonRepairDiagnostic) {
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");
  const originalSha256 = hash(diagnostic.originalText);
  const caseId = hash(JSON.stringify({ ...context, originalSha256, version: diagnostic.version, status: diagnostic.libraryStatus, harnessStatus: diagnostic.harnessStatus, fallbackKind: diagnostic.fallbackKind }));
  const directory = path.join(store.directory, "json-repair");
  const writeIndex = () => atomicJson(path.join(directory, "unresolved.json"), { schemaVersion: 1, cases: store.events.filter(event => event.type === "llm_json.repair_unresolved").map(event => event.payload) });
  const prior = store.events.find(event => event.payload.caseId === caseId && event.type.startsWith("llm_json.repair_"));
  if (prior) { writeIndex(); return { caseId, recorded: false }; }
  const relativeFile = `json-repair/cases/${caseId}.json`;
  const file = path.join(store.directory, relativeFile);
  if (!existsSync(file)) atomicJson(file, { schemaVersion: 1, caseId, at: new Date().toISOString(), ...context, originalSha256, ...diagnostic });
  // Recover a case written just before an interrupted index/event write verbatim.
  const saved = JSON.parse(readFileSync(file, "utf8")) as { at: string };
  store.append(diagnostic.libraryStatus === "resolved" ? "llm_json.repair_resolved" : "llm_json.repair_unresolved", { caseId, at: saved.at, ...context, library: diagnostic.library, version: diagnostic.version, libraryStatus: diagnostic.libraryStatus, harnessStatus: diagnostic.harnessStatus, originalSha256, file: relativeFile }, `json-repair:${caseId}`);
  writeIndex();
  return { caseId, recorded: true };
}
