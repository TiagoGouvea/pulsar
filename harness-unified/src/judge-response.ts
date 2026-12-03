import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { assessmentSchema, type Assessment } from "./comparison.js";
import { atomicJson, type EventStore } from "./state/store.js";
import { attemptJsonRepair, jsonRepairVersion, preservesJsonLiterals, recordJsonRepairCase, type JsonRepairDiagnostic, type RepairObserver } from "./llm-json-repair.js";
import { terminalLog } from "./terminal.js";

type FormatRepair = {
  kind: string; originalSha256: string; repairedSha256: string;
  offset?: number; inserted?: string; rejectionOnly?: boolean; movedFields?: string[]; libraryVersion?: string;
};
export class JudgeFormatError extends Error {
  constructor(readonly fields: string[]) {
    super(`Resposta do julgador salva, mas fora do formato esperado. Campos ausentes ou inválidos: ${fields.join(", ")}. Nenhuma nova chamada foi iniciada; o texto original e os achados foram preservados.`);
  }
}
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

const adrStatuses = new Set(["compliant", "violated", "not_applicable", "insufficient_evidence"]);

/** An ADR status outside the contract is not a verdict: keep the judge's text, record it as insufficient evidence and never infer compliance or violation. */
function normalizeAdrStatuses(value: unknown): { value: unknown; changed: string[] } {
  if (!isRecord(value) || !Array.isArray(value.candidates)) return { value, changed: [] };
  const changed: string[] = [];
  const candidates = value.candidates.map((candidate: unknown, c) => {
    if (!isRecord(candidate) || !Array.isArray(candidate.adrCompliance)) return candidate;
    return { ...candidate, adrCompliance: candidate.adrCompliance.map((row: unknown, r) => {
      if (!isRecord(row) || typeof row.status !== "string" || adrStatuses.has(row.status)) return row;
      changed.push(`candidates[${c}].adrCompliance[${r}].status "${row.status}" -> insufficient_evidence`);
      return { ...row, status: "insufficient_evidence", reason: `[Status original "${row.status}" fora do contrato; tratado como evidência insuficiente] ${typeof row.reason === "string" ? row.reason : ""}`.trim() };
    }) };
  });
  return { value: { ...value, candidates }, changed };
}

/** Relocate explicit comparison fields without choosing a winner or changing findings. */
function relocateComparisonFields(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.candidates) || !value.candidates.length) return null;
  if (value.candidates.length > 1) {
    if (Object.hasOwn(value, "preference") || Object.hasOwn(value, "reason")) return null;
    const entries: unknown[] = value.candidates;
    if (!entries.every(isRecord)) return null;
    const ids = entries.map(entry => entry.id);
    if (ids.some(id => typeof id !== "string" || !id.length) || new Set(ids).size !== ids.length) return null;
    const preference: unknown = entries[0]?.preference;
    if (preference !== null && (typeof preference !== "string" || !ids.includes(preference))) return null;
    if (entries.some(entry => !Object.hasOwn(entry, "preference") || entry.preference !== preference || typeof entry.reason !== "string" || !entry.reason.trim())) return null;
    const normalized = { ...value, preference, reason: entries.map(entry => `${String(entry.id)}: ${String(entry.reason)}`).join("\n\n") };
    const parsed = assessmentSchema.safeParse(normalized);
    if (!parsed.success) return null;
    return { assessment: parsed.data, kind: "relocate-unanimous-candidate-comparison-fields", movedFields: entries.flatMap((_, index) => [`candidates[${index}].preference -> preference (identical explicit values)`, `candidates[${index}].reason -> reason (verbatim, candidate-labelled)`]) };
  }
  const candidate: unknown = value.candidates[0];
  if (!isRecord(candidate)) return null;
  const keys = ["preference", "reason"];
  const missing = keys.filter(key => !Object.hasOwn(value, key));
  if (!missing.length || missing.some(key => !Object.hasOwn(candidate, key))) return null;
  if (keys.some(key => Object.hasOwn(value, key) && Object.hasOwn(candidate, key) && value[key] !== candidate[key])) return null;
  const normalized = { ...value, ...Object.fromEntries(missing.map(key => [key, candidate[key]])) };
  const parsed = assessmentSchema.safeParse(normalized);
  if (!parsed.success || (parsed.data.preference !== null && !parsed.data.candidates.some(entry => entry.id === parsed.data.preference))) return null;
  return { assessment: parsed.data, kind: "relocate-single-candidate-comparison-fields", movedFields: missing.map(key => `candidates[0].${key} -> ${key}`) };
}

/** Preserve all verdicts/findings; repair only explicit, unambiguous formatting defects. */
export function parseJudgeResponse(text: string, options: { allowTruncatedRejection?: boolean; observeRepair?: RepairObserver } = {}): { assessment: Assessment; repair: FormatRepair | null } {
  const source = text.trim().replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  try {
    const strict = assessmentSchema.safeParse(JSON.parse(source));
    if (strict.success) return { assessment: strict.data, repair: null };
  } catch { /* The local library must run before any harness-specific fallback. */ }
  const attempt = attemptJsonRepair(text);
  const diagnostic: JsonRepairDiagnostic = { library: "json-llm-repair", version: jsonRepairVersion, originalText: text, libraryStatus: "parse_failed", harnessStatus: "blocked" };
  if (attempt.ok) {
    diagnostic.parserOutput = attempt.value;
    const parsed = assessmentSchema.safeParse(attempt.value);
    if (!parsed.success) {
      diagnostic.libraryStatus = "schema_invalid";
      diagnostic.contractIssues = parsed.error.issues.map(issue => `${issue.path.join(".") || "root"}: ${issue.message}`);
      const normalizedAdr = preservesJsonLiterals(source, attempt.value) ? normalizeAdrStatuses(attempt.value) : { value: attempt.value, changed: [] as string[] };
      const adrParsed = normalizedAdr.changed.length ? assessmentSchema.safeParse(normalizedAdr.value) : undefined;
      if (adrParsed?.success) {
        diagnostic.harnessStatus = "resolved";
        diagnostic.fallbackKind = "unknown-adr-status-as-insufficient-evidence";
        options.observeRepair?.(diagnostic);
        return { assessment: adrParsed.data, repair: { kind: "unknown-adr-status-as-insufficient-evidence", movedFields: normalizedAdr.changed, libraryVersion: jsonRepairVersion, originalSha256: digest(source), repairedSha256: digest(JSON.stringify(adrParsed.data)) } };
      }
      // Syntax and layout errors may coexist; only compose repairs after literal preservation.
      const relocated = preservesJsonLiterals(source, attempt.value) ? relocateComparisonFields(attempt.value) : null;
      if (relocated) {
        diagnostic.harnessStatus = "resolved";
        diagnostic.fallbackKind = relocated.kind;
        options.observeRepair?.(diagnostic);
        return { assessment: relocated.assessment, repair: { kind: relocated.kind, movedFields: relocated.movedFields, libraryVersion: jsonRepairVersion, originalSha256: digest(source), repairedSha256: digest(JSON.stringify(relocated.assessment)) } };
      }
    } else if (preservesJsonLiterals(source, attempt.value)) {
      diagnostic.libraryStatus = "resolved";
      diagnostic.harnessStatus = "resolved";
      options.observeRepair?.(diagnostic);
      return { assessment: parsed.data, repair: { kind: "json-llm-repair", libraryVersion: jsonRepairVersion, originalSha256: digest(source), repairedSha256: digest(JSON.stringify(attempt.value)) } };
    } else {
      diagnostic.libraryStatus = "unsafe";
      diagnostic.parserError = "A saída reparada não preserva todos os campos/valores literais ou contém posições vazias; aprovação automática bloqueada.";
    }
  } else diagnostic.parserError = attempt.error;
  try {
    const fallback = parseConservativeJudgeResponse(text, options);
    diagnostic.harnessStatus = "resolved";
    if (fallback.repair) diagnostic.fallbackKind = fallback.repair.kind;
    return fallback;
  } finally { options.observeRepair?.(diagnostic); }
}

function parseConservativeJudgeResponse(text: string, options: { allowTruncatedRejection?: boolean }): { assessment: Assessment; repair: FormatRepair | null } {
  const source = text.trim().replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  try {
    const value: unknown = JSON.parse(source);
    const parsed = assessmentSchema.safeParse(value);
    if (parsed.success) return { assessment: parsed.data, repair: null };
    const relocated = relocateComparisonFields(value);
    if (relocated) return { assessment: relocated.assessment, repair: { kind: relocated.kind, movedFields: relocated.movedFields, originalSha256: digest(source), repairedSha256: digest(JSON.stringify(relocated.assessment)) } };
    throw new JudgeFormatError([...new Set(parsed.error.issues.map(issue => issue.path.join(".") || "root"))]);
  }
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

export function judgeRepairObserver(store: EventStore, context: { taskId: string; alias: string; modelId: string; callId: string }): RepairObserver {
  return diagnostic => {
    const saved = recordJsonRepairCase(store, { ...context, role: "judge" }, diagnostic);
    const outcome = diagnostic.libraryStatus === "resolved" ? "resposta recuperada" : diagnostic.harnessStatus === "resolved" ? "formato recuperado pelo harness · limitação da biblioteca registrada para análise" : "caso não resolvido registrado para análise";
    if (saved.recorded) terminalLog(`json-llm-repair ${diagnostic.version} · ${outcome} · ${context.alias} · caso ${saved.caseId.slice(0, 8)}`, { tone: diagnostic.harnessStatus === "resolved" ? "green" : "yellow" });
  };
}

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
    const result = JSON.parse(readFileSync(resultFile, "utf8")) as { text?: unknown; completion?: { text?: string; stopReason?: string; usable?: boolean } };
    if (typeof result.text !== "string") throw new Error("Resposta produtiva salva sem texto válido; nenhuma chamada substituta iniciada.");
    let truncatedRejection = false;
    let completedAfterCostLimit = false;
    if (event.type === "call.failed") {
      completedAfterCostLimit = result.completion?.stopReason === "stop" && result.completion.usable === true && result.completion.text === result.text
        && store.events.some(entry => entry.type === "call.limit_reached" && entry.payload.callId === callId && entry.payload.reason === "cost");
      if (completedAfterCostLimit) {
        // Only a complete, schema-valid verdict from this exact request may be reused.
        // Preserve call.failed and its financial overrun; this is not a retry or a refund.
        if (parseJudgeResponse(result.text, { observeRepair: judgeRepairObserver(store, { taskId: options.taskId, alias: options.alias, modelId: options.modelId, callId }) }).repair !== null) throw new Error("Julgamento acima do limite exige resposta completa sem reparo; original preservado.");
      } else {
      if (result.completion?.stopReason !== "length") continue;
      const oldPolicy = store.events.find(entry => entry.type === "worker.provider_policy" && entry.payload.callId === callId);
      if (options.expectedThinkingLevel && typeof oldPolicy?.payload.thinkingLevel === "string" && oldPolicy.payload.thinkingLevel !== options.expectedThinkingLevel) {
        store.append("judge.failed_response_policy_changed", { taskId: options.taskId, alias: options.alias, callId, previousThinkingLevel: oldPolicy.payload.thinkingLevel, expectedThinkingLevel: options.expectedThinkingLevel });
        continue;
      }
      try {
        const parsed = parseJudgeResponse(result.text, { allowTruncatedRejection: true, observeRepair: judgeRepairObserver(store, { taskId: options.taskId, alias: options.alias, modelId: options.modelId, callId }) });
        if (parsed.repair?.kind !== "close-truncated-root-reason-rejection-only") continue;
        truncatedRejection = true;
      } catch { throw new Error("Julgamento truncado não recuperável com segurança. Original preservado; nenhuma nova chamada automática."); }
      }
    }
    const response = { binding, callId, text: result.text, truncatedRejection };
    atomicJson(options.cacheFile, response);
    store.append("judge.response_recovered", { taskId: options.taskId, alias: options.alias, callId, binding, source: completedAfterCostLimit ? "completed-verdict-after-cost-limit" : truncatedRejection ? "failed-length-rejection-artifact" : "completed-call-artifact" });
    return response;
  }
  if (!options.allowInvoke) throw new Error("Recuperação offline: não há resposta concluída para este pedido exato. Nenhum modelo foi chamado.");
  const response = await options.invoke();
  atomicJson(options.cacheFile, { binding, ...response, truncatedRejection: false });
  return { ...response, truncatedRejection: false };
}
