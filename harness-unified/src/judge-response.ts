import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { assessmentSchema } from "./comparison.js";
import { atomicJson, type EventStore } from "./state/store.js";

/** Repair only a missing final candidate/object-array closure before root preference. */
export function parseJudgeResponse(text: string, options: { allowTruncatedRejection?: boolean } = {}) {
  const source = text.trim().replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  try { return { assessment: assessmentSchema.parse(JSON.parse(source)), repair: null }; }
  catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    if (options.allowTruncatedRejection && !source.endsWith("\\")) {
      try {
        const assessment = assessmentSchema.parse(JSON.parse(source + '"}'));
        if (assessment.candidates.length && assessment.candidates.every(candidate => candidate.findings.some(finding => finding.severity === "major" || finding.severity === "blocker"))) {
          return { assessment, repair: { kind: "close-truncated-root-reason-rejection-only", offset: source.length, inserted: '"}', originalSha256: digest(source), repairedSha256: digest(source + '"}'), rejectionOnly: true } };
        }
      } catch { /* Incomplete findings, approval or missing fields must remain blocked. */ }
    }
    const stack: string[] = [];
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      if (char === '"') {
        const start = index;
        index += 1;
        for (; index < source.length; index += 1) {
          if (source[index] === "\\") index += 1;
          else if (source[index] === '"') break;
        }
        if (stack.join("") !== "{[{" || source.slice(start, index + 1) !== '"preference"' || !/^\s*:/.test(source.slice(index + 1))) continue;
        let comma = start - 1;
        while (/\s/.test(source[comma] ?? "") && comma >= 0) comma -= 1;
        if (source[comma] !== ",") continue;
        const repaired = source.slice(0, comma) + "}]" + source.slice(comma);
        try {
          return { assessment: assessmentSchema.parse(JSON.parse(repaired)), repair: { kind: "close-candidates-before-preference", offset: comma, inserted: "}]", originalSha256: digest(source), repairedSha256: digest(repaired) } };
        } catch { /* No invented values or broader repair is allowed. */ }
      } else if (char === "{" || char === "[") stack.push(char);
      else if (char === "}" || char === "]") stack.pop();
    }
    throw new Error("Resposta do julgador salva, mas o JSON não pôde ser recuperado com segurança. Nenhuma nova chamada é feita automaticamente; revise o texto original.", { cause: error });
  }
}
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function judgeResponse(options: {
  store: EventStore; cacheFile: string; taskId: string; alias: string; cwd: string;
  modelId: string; adapter: string; prompt: string; allowInvoke: boolean; expectedThinkingLevel?: string;
  invoke: () => Promise<{ callId: string; text: string }>;
}) {
  const { store } = options;
  const binding = digest(JSON.stringify({ taskId: options.taskId, alias: options.alias, cwd: options.cwd, modelId: options.modelId, adapter: options.adapter, prompt: options.prompt }));
  if (existsSync(options.cacheFile)) {
    const saved = JSON.parse(readFileSync(options.cacheFile, "utf8")) as { binding: string; callId: string; text: string; truncatedRejection?: boolean };
    if (saved.binding !== binding || typeof saved.text !== "string" || typeof saved.callId !== "string") throw new Error("Cache de resposta do julgador divergiu do pedido; preservado sem nova chamada.");
    return { ...saved, truncatedRejection: saved.truncatedRejection === true };
  }
  // Migration: calls completed before raw-response caching still have immutable artifacts.
  for (const event of [...store.events].reverse()) {
    if (!["call.completed", "call.failed"].includes(event.type) || event.payload.taskId !== options.taskId || event.payload.alias !== options.alias || !/^[\w-]+$/.test(String(event.payload.callId))) continue;
    const callId = String(event.payload.callId);
    const started = store.events.find(entry => entry.type === "call.started" && entry.payload.callId === callId);
    if (started?.payload.role !== "judge" || started.payload.cwd !== options.cwd || started.payload.modelId !== options.modelId || started.payload.adapter !== options.adapter) continue;
    const directory = path.join(store.directory, "calls", callId);
    const requestFile = path.join(directory, "request.json");
    const resultFile = path.join(directory, "result.json");
    if (!existsSync(requestFile) || !existsSync(resultFile)) continue;
    const request = JSON.parse(readFileSync(requestFile, "utf8")) as { prompt?: string };
    if (request.prompt !== options.prompt) continue;
    const result = JSON.parse(readFileSync(resultFile, "utf8")) as { text?: unknown; completion?: { stopReason?: string } };
    if (typeof result.text !== "string") throw new Error("Resposta produtiva salva sem texto válido; nenhuma chamada substituta iniciada.");
    let truncatedRejection = false;
    if (event.type === "call.failed") {
      if (result.completion?.stopReason !== "length") continue;
      const oldPolicy = store.events.find(entry => entry.type === "worker.provider_policy" && entry.payload.callId === callId);
      if (options.expectedThinkingLevel && typeof oldPolicy?.payload.thinkingLevel === "string" && oldPolicy.payload.thinkingLevel !== options.expectedThinkingLevel) {
        store.append("judge.failed_response_policy_changed", { taskId: options.taskId, alias: options.alias, callId, previousThinkingLevel: oldPolicy.payload.thinkingLevel, expectedThinkingLevel: options.expectedThinkingLevel });
        continue;
      }
      try {
        const parsed = parseJudgeResponse(result.text, { allowTruncatedRejection: true });
        if (parsed.repair?.kind !== "close-truncated-root-reason-rejection-only") continue;
        truncatedRejection = true;
      } catch { throw new Error("Julgamento truncado não recuperável com segurança. Original preservado; nenhuma nova chamada automática."); }
    }
    const response = { binding, callId, text: result.text, truncatedRejection };
    atomicJson(options.cacheFile, response);
    store.append("judge.response_recovered", { taskId: options.taskId, alias: options.alias, callId, binding, source: truncatedRejection ? "failed-length-rejection-artifact" : "completed-call-artifact" });
    return response;
  }
  if (!options.allowInvoke) throw new Error("Recuperação offline: não há resposta concluída para este pedido exato. Nenhum modelo foi chamado.");
  const response = await options.invoke();
  atomicJson(options.cacheFile, { binding, ...response, truncatedRejection: false });
  return { ...response, truncatedRejection: false };
}
