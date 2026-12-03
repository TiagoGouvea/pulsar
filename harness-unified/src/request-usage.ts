import path from "node:path";
import { appendFileSync } from "node:fs";
import type { RequestCorrelation } from "./request-performance.js";
import type { EventStore } from "./state/store.js";

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

/** Store usage only: never prompts, credentials, reasoning or tool arguments. */
export class RequestUsageRecorder {
  private readonly seen = new WeakSet<object>();
  private readonly ids = new Set<string>();
  constructor(private readonly store: EventStore, private readonly artifact: string, private readonly context: { callId: string; taskId: string; alias: string; role: string; provider: string; modelId: string }) {}

  event(event: unknown, phase: string, correlation?: RequestCorrelation) {
    const e = record(event);
    const message = record(e.message);
    if (e.type !== "message_end" || message.role !== "assistant" || !message.usage || this.seen.has(message)) return;
    this.seen.add(message);
    const responseId = typeof message.responseId === "string" ? message.responseId : null;
    if (responseId && this.ids.has(responseId)) return;
    if (responseId) this.ids.add(responseId);
    const usage = record(message.usage);
    const payload = { ...this.context, schemaVersion: 2, requestId: correlation?.requestId ?? null, attemptId: correlation?.attemptId ?? null, ...(correlation?.generationId ? { generationId: correlation.generationId } : {}), phase, responseId, responseModel: typeof message.responseModel === "string" ? message.responseModel : null,
      stopReason: message.stopReason, durationMs: number(message.durationMs),
      tokens: Object.fromEntries(["input", "output", "cacheRead", "cacheWrite", "reasoning", "totalTokens"].map(key => [key, number(usage[key])])),
      estimatedCostUsd: number(record(usage.cost).total), costStatus: "estimated", at: new Date().toISOString() };
    appendFileSync(path.join(this.artifact, "usage.jsonl"), JSON.stringify(payload) + "\n", { mode: 0o600 });
    this.store.append("call.request_usage", payload);
  }
}
