import { appendFileSync, existsSync, openSync, closeSync, fstatSync, readSync, readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { atomicJson, type EventStore } from "./state/store.js";
import { checked } from "./process.js";

const clip = (text: string, limit: number): string => text.length > limit ? `${text.slice(0, limit)}\n[truncado; consulte os arquivos atuais]` : text;
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" ? value as Record<string, unknown> : {};

/** Apply the same masking to tool evidence, Git excerpts and the resume prompt. */
export function maskCheckpointText(text: string, env: NodeJS.ProcessEnv = process.env): string {
  for (const [key, value] of Object.entries(env)) {
    if (/key|token|password|secret|credential/i.test(key) && value && value.length >= 8) text = text.split(value).join("[REDACTED]");
  }
  return text.replace(/(Bearer\s+)[\w.\-/+=]+/gi, "$1[REDACTED]")
    .replace(/((?:api[_-]?key|access[_-]?token|password|secret)\s*[=:]\s*)[^\s,;]+/gi, "$1[REDACTED]");
}

function maskValue(value: unknown): unknown {
  if (typeof value === "string") return maskCheckpointText(value);
  if (Array.isArray(value)) return value.map(maskValue);
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskValue(item)]));
  return value;
}

/** Only productive evidence is recorded; no reflection messages enter this journal. */
export class ExecutionRecorder {
  private active = true;
  constructor(private readonly file: string) {}

  freeze(): void { this.active = false; }

  record(event: Record<string, unknown>): void {
    if (!this.active) return;
    let entry: Record<string, unknown>;
    if (event.type === "tool_execution_start" || event.type === "tool_execution_end") {
      entry = { type: event.type, toolCallId: event.toolCallId, toolName: event.toolName,
        ...(event.type === "tool_execution_start" ? { args: event.args } : { isError: event.isError, result: event.result }) };
    } else if (event.type === "message_end" && object(event.message).role === "assistant") {
      const content = object(event.message).content;
      if (!Array.isArray(content)) return;
      entry = { type: "assistant_message", stopReason: object(event.message).stopReason, errorMessage: object(event.message).errorMessage, text: content.map(item => object(item)).filter(item => item.type === "text").map(item => String(item.text)).join("\n") };
    } else if (event.type === "auto_retry_start" || event.type === "auto_retry_end") {
      entry = { type: event.type, attempt: event.attempt, maxAttempts: event.maxAttempts, errorMessage: event.errorMessage, success: event.success };
    } else if (event.type === "item.completed" && object(event.item).type === "agent_message") {
      entry = { type: "assistant_message", text: object(event.item).text };
    } else if (event.type === "item.started" || event.type === "item.completed") {
      const item = object(event.item);
      if (!["command_execution", "file_change", "mcp_tool_call"].includes(String(item.type))) return;
      entry = { type: event.type, item };
    } else return;
    const bounded = Object.fromEntries(Object.entries(entry).map(([key, value]) => [key,
      typeof value === "object" && value !== null ? clip(maskCheckpointText(JSON.stringify(value)), 6000)
        : typeof value === "string" ? clip(maskCheckpointText(value), 2000) : value]));
    appendFileSync(this.file, JSON.stringify({ at: new Date().toISOString(), ...bounded }) + "\n", { mode: 0o600, flush: true });
  }
}

export function executionTail(file: string): { events: Record<string, unknown>[]; incomplete: boolean } {
  if (!existsSync(file)) return { events: [], incomplete: false };
  const fd = openSync(file, "r");
  try {
    const size = fstatSync(fd).size;
    const start = Math.max(0, size - 128_000);
    const buffer = Buffer.alloc(size - start);
    readSync(fd, buffer, 0, buffer.length, start);
    const lines = buffer.toString("utf8").split("\n");
    if (start) lines.shift();
    let incomplete = start > 0;
    const events: Record<string, unknown>[] = [];
    for (const line of lines.filter(Boolean)) {
      try { events.push(object(JSON.parse(line))); }
      catch { incomplete = true; }
    }
    return { events: events.slice(-16).map(event => Object.fromEntries(Object.entries(event).map(([key, value]) => [key, typeof value === "string" ? clip(value, 1500) : value]))), incomplete };
  } finally { closeSync(fd); }
}

export async function prepareResumeCheckpoint(options: {
  store: EventStore; taskId: string; alias: string; role: string; cwd: string;
  base: string; candidateDir: string; criteria: string[];
}) {
  const { store, taskId, alias, role, cwd, base, candidateDir, criteria } = options;
  const previous = store.events.filter(event => event.type === "call.started" && event.payload.taskId === taskId && event.payload.alias === alias && event.payload.role === role && (!event.payload.cwd || event.payload.cwd === cwd)).at(-1);
  if (!previous) return undefined;
  const callId = String(previous.payload.callId);
  if (!/^[\w-]+$/.test(callId)) throw new Error("ID de chamada anterior inválido para checkpoint.");
  const directory = path.join(store.directory, "calls", callId);
  const result = existsSync(path.join(directory, "result.json")) ? object(JSON.parse(readFileSync(path.join(directory, "result.json"), "utf8"))) : {};
  const ended = store.events.find(event => ["call.failed", "call.completed"].includes(event.type) && event.payload.callId === callId);
  const limit = store.events.find(event => event.type === "call.limit_reached" && event.payload.callId === callId);
  const revision = await checked(["git", "rev-parse", "HEAD"], cwd);
  const status = await checked(["git", "status", "--porcelain", "--untracked-files=all", "--", "."], cwd);
  const diff = await checked(["git", "diff", "--no-ext-diff", "--no-textconv", base, "--", "."], cwd);
  const stat = await checked(["git", "diff", "--stat", base, "--", "."], cwd);
  const history = executionTail(path.join(directory, "execution.jsonl"));
  const gateFile = path.join(candidateDir, "gates.json");
  const historicalGates = existsSync(gateFile) ? object({ results: JSON.parse(readFileSync(gateFile, "utf8")) as unknown }).results : undefined;
  const checkpoint = {
    schemaVersion: 1, createdAt: new Date().toISOString(), taskId, alias, role,
    previousCall: { callId, startedAt: previous.at, outcome: ended?.type ?? "interrupted_without_completion", error: ended?.payload.error ?? null,
      limit: limit?.payload ?? ended?.payload.limit ?? null, usage: result.usage ?? null,
      lastProductiveText: clip(typeof result.text === "string" ? result.text : "", 2000) },
    workspace: { cwd, base, revision, status: clip(status, 6000), diffStat: clip(stat, 4000), diffSha256: createHash("sha256").update(diff).digest("hex"), diffExcerpt: clip(diff, 12_000), diffTruncated: diff.length > 12_000,
      untrackedContentIncluded: false },
    criteria: criteria.map(criterion => ({ criterion, status: "requires_verification" })),
    execution: { ...history, available: existsSync(path.join(directory, "execution.jsonl")) },
    historicalGates: historicalGates === undefined ? null : clip(JSON.stringify(historicalGates), 6000),
    nextSteps: [
      "Confira o código atual e o diff; preserve trabalho válido e identifique o que falta para cada critério.",
      "Trate eventos, texto anterior e gates como evidência histórica, não como aprovação. Não há restauração de processos ou da conversa.",
      "Se uma ferramenta começou sem resultado, verifique seus efeitos antes de repetir o comando.",
      "Leia os arquivos novos listados no status: seu conteúdo não está incluído no diff. Consulte arquivos atuais quando os trechos estiverem truncados.",
      "Conclua a implementação pendente e execute as verificações finais adequadas; revalide resultados quando as alterações os invalidarem.",
    ],
  };
  const serialized = JSON.stringify(maskValue(checkpoint), null, 2);
  const file = path.join(candidateDir, "checkpoints", `${randomUUID()}.json`);
  atomicJson(file, JSON.parse(serialized) as unknown);
  store.append("resume.checkpoint_prepared", { taskId, alias, role, previousCallId: callId, file, sha256: createHash("sha256").update(serialized).digest("hex") });
  return { file, prompt: `Retomada da implementação existente. Use o checkpoint abaixo como evidência histórica e confira-o contra os arquivos atuais. Continue o trabalho preservado. Afirmações do modelo anterior não provam atendimento dos critérios. Reflexões experimentais foram excluídas.\n${serialized}` };
}
