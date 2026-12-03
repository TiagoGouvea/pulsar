import { randomUUID, createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import path from "node:path";
import type { SimpleStreamOptions } from "@earendil-works/pi-ai";
import { atomicJson, type EventStore } from "./state/store.js";

const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
const numeric = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const label = (value: unknown): string | null => typeof value === "string" ? value.slice(0, 200) : null;
const percentile = (values: number[], fraction: number) => [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * fraction) - 1)] ?? null;
export const performanceHash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

interface Attempt {
  attemptId: string; startMs: number; headersMs: number | null; status: number | null; endMs: number | null;
  retryAfterMs: number | null; errorKind: string | null; waitBeforeMs: number; transport: "http";
}
interface Request {
  requestId: string; phase: string; startMs: number; startedAt: string;
  payloadHash: string | null; payloadBytes: number | null; toolSchemaHash: string | null; toolsCount: number | null; routingPolicyHash: string | null; cacheRetention: string | null; maxOutputTokens: number | null;
  thinkingLevel: string | null; temperature: number | null; transport: string | null; sdkMaxRetriesConfigured: number | null;
  firstHeadersMs: number | null; firstContentMs: number | null; firstTextMs: number | null;
  firstThinkingMs: number | null; firstToolArgumentsMs: number | null; lastContentMs: number | null;
  maximumContentGapMs: number | null; contentDeltas: number;
  effectiveProvider: string | null; effectiveProviderSource: string | null;
  responseModel: string | null; requestedServiceTier: string | null; serviceTier: string | null; responseId: string | null; generationId: string | null;
  attempts: Attempt[];
}
export interface RequestCorrelation { requestId: string; attemptId: string | null; generationId?: string }
type Tokens = Record<"input" | "output" | "cacheRead" | "cacheWrite" | "reasoning" | "totalTokens", number | null>;
export interface RequestMeasurement extends Request, Omit<RequestCorrelation, "generationId"> {
  schemaVersion: 1; durationMs: number; stopReason: string | null;
  outcome: "completed" | "truncated" | "error" | "aborted" | "incomplete";
  tokens: Tokens; effectiveOutputTokensPerSecond: number | null; estimatedCostUsd: number | null;
  completionAfterLastContentMs: number | null;
  gateway: string | null; configuredProvider: string; requestedModel: string;
  providerInternalRetries: null;
}

/** Numeric/allowlisted metadata only. No payloads, deltas, headers or error bodies are persisted. */
export class RequestPerformance {
  private current: Request | undefined;
  private readonly finished: RequestMeasurement[] = [];
  private readonly seen = new WeakSet<object>();
  private readonly origin: number;
  constructor(private readonly store: EventStore, private readonly artifact: string,
    private readonly context: { callId: string; taskId: string; alias: string; role: string; provider: string; modelId: string },
    private readonly clock: () => number = () => performance.now()) { this.origin = clock(); }

  private journal(type: string, data: Record<string, unknown>): void {
    appendFileSync(path.join(this.artifact, "performance.jsonl"), JSON.stringify({ schemaVersion: 1, ...this.context, at: new Date().toISOString(), type, ...data }) + "\n", { mode: 0o600 });
  }

  start(phase: string, options?: SimpleStreamOptions): RequestCorrelation {
    this.close({}, "incomplete");
    const request: Request = {
      requestId: randomUUID(), phase, startMs: this.clock() - this.origin, startedAt: new Date().toISOString(),
      payloadHash: null, payloadBytes: null, toolSchemaHash: null, toolsCount: null, routingPolicyHash: null, cacheRetention: label(options?.cacheRetention), maxOutputTokens: numeric(options?.maxTokens), thinkingLevel: label(options?.reasoning),
      temperature: numeric(options?.temperature), transport: label(options?.transport), sdkMaxRetriesConfigured: numeric(options?.maxRetries),
      firstHeadersMs: null, firstContentMs: null, firstTextMs: null, firstThinkingMs: null, firstToolArgumentsMs: null,
      lastContentMs: null, maximumContentGapMs: null, contentDeltas: 0,
      effectiveProvider: this.context.provider === "openrouter" || this.context.provider === "vercel-ai-gateway" ? null : this.context.provider,
      effectiveProviderSource: this.context.provider === "openrouter" || this.context.provider === "vercel-ai-gateway" ? null : "direct_configuration",
      responseModel: null, requestedServiceTier: null, serviceTier: null, responseId: null, generationId: null, attempts: [],
    };
    this.current = request;
    this.journal("request.started", { requestId: request.requestId, phase, startMs: request.startMs });
    return { requestId: request.requestId, attemptId: null };
  }

  /** The callbacks close over their request, so delayed headers never attach to another turn. */
  instrument(options: SimpleStreamOptions | undefined, api: string): SimpleStreamOptions {
    const request = this.current;
    if (!request) return { ...options };
    const elapsed = () => this.clock() - this.origin - request.startMs;
    const generation = (headers: unknown) => {
      request.generationId = null;
      const value = headers instanceof Headers ? headers.get("x-generation-id") : object(headers)["x-generation-id"];
      if (this.context.provider === "openrouter" && typeof value === "string" && /^gen-[\w-]+$/.test(value)) request.generationId = value;
    };
    const metadata = (raw: unknown) => {
      const event = object(raw); const response = object(event.response ?? event.message);
      const provider = label(event.provider) ?? label(response.provider);
      if (provider) { request.effectiveProvider = provider; request.effectiveProviderSource = "provider_stream"; }
      request.responseModel = label(event.model) ?? label(response.model) ?? request.responseModel;
      request.serviceTier = label(event.service_tier) ?? label(response.service_tier) ?? request.serviceTier;
    };
    const supportsFetch = ["openai-completions", "openai-responses", "anthropic-messages"].includes(api);
    const fetcher = options?.fetch ?? globalThis.fetch;
    return {
      ...options,
      ...(supportsFetch ? { fetch: (async (input, init) => {
        const previous = request.attempts.at(-1);
        const attempt: Attempt = { attemptId: `${request.requestId}:${request.attempts.length + 1}`, startMs: elapsed(), headersMs: null, status: null, endMs: null, retryAfterMs: null, errorKind: null,
          waitBeforeMs: previous ? Math.max(0, elapsed() - (previous.endMs ?? previous.headersMs ?? previous.startMs)) : 0, transport: "http" };
        request.attempts.push(attempt);
        this.journal("http.started", { requestId: request.requestId, phase: request.phase, ...attempt });
        try {
          const response = await fetcher(input, init);
          generation(response.headers);
          attempt.headersMs = elapsed(); attempt.endMs = attempt.headersMs; attempt.status = response.status;
          const retryAfter = response.headers.get("retry-after");
          attempt.retryAfterMs = retryAfter === null ? null : Number.isFinite(Number(retryAfter)) ? Math.max(0, Number(retryAfter) * 1000) : Number.isFinite(Date.parse(retryAfter)) ? Math.max(0, Date.parse(retryAfter) - Date.now()) : null;
          request.firstHeadersMs ??= attempt.headersMs;
          this.journal("http.headers", { requestId: request.requestId, phase: request.phase, ...attempt });
          return response;
        } catch (error) {
          attempt.endMs = elapsed(); attempt.errorKind = error instanceof Error && error.name === "AbortError" ? "aborted" : "transport_error";
          this.journal("http.failed", { requestId: request.requestId, phase: request.phase, ...attempt });
          throw error;
        }
      }) satisfies typeof fetch } : {}),
      onPayload: async (payload, model) => {
        const replaced: unknown = await options?.onPayload?.(payload, model);
        const effective = replaced === undefined ? payload : replaced;
        const data = object(effective);
        request.payloadHash = performanceHash(effective); request.payloadBytes = Buffer.byteLength(JSON.stringify(effective));
        request.toolSchemaHash = Array.isArray(data.tools) ? performanceHash(data.tools) : null; request.toolsCount = Array.isArray(data.tools) ? data.tools.length : 0;
        request.routingPolicyHash = data.provider === undefined ? null : performanceHash(data.provider);
        request.maxOutputTokens = numeric(data.max_output_tokens ?? data.max_tokens ?? data.max_completion_tokens) ?? request.maxOutputTokens;
        request.thinkingLevel = label(object(data.reasoning).effort ?? data.reasoning_effort) ?? request.thinkingLevel;
        request.requestedServiceTier = label(data.service_tier); request.temperature = numeric(data.temperature) ?? request.temperature;
        this.journal("request.configured", { requestId: request.requestId, phase: request.phase, payloadHash: request.payloadHash, payloadBytes: request.payloadBytes, toolSchemaHash: request.toolSchemaHash, toolsCount: request.toolsCount, maxOutputTokens: request.maxOutputTokens, thinkingLevel: request.thinkingLevel });
        return replaced;
      },
      onResponse: async (response, model) => {
        generation(response.headers);
        request.firstHeadersMs ??= elapsed();
        await options?.onResponse?.(response, model);
      },
      onProviderStreamEvent: async (data, model) => { metadata(data); await options?.onProviderStreamEvent?.(data, model); },
    };
  }

  event(raw: unknown): RequestCorrelation | undefined {
    const event = object(raw); const request = this.current;
    if (!request) return undefined;
    const delta = object(event.assistantMessageEvent);
    const kind = delta.type === "text_delta" ? "text" : delta.type === "thinking_delta" ? "thinking" : delta.type === "toolcall_delta" ? "tool" : undefined;
    if (event.type === "message_update" && kind && typeof delta.delta === "string" && delta.delta.length > 0) {
      const elapsed = this.clock() - this.origin - request.startMs;
      const firstKind = kind === "text" ? request.firstTextMs : kind === "thinking" ? request.firstThinkingMs : request.firstToolArgumentsMs;
      if (firstKind === null) this.journal("content.first", { requestId: request.requestId, phase: request.phase, kind, elapsedMs: elapsed });
      request.firstContentMs ??= elapsed;
      if (kind === "text") request.firstTextMs ??= elapsed;
      if (kind === "thinking") request.firstThinkingMs ??= elapsed;
      if (kind === "tool") request.firstToolArgumentsMs ??= elapsed;
      if (request.lastContentMs !== null) request.maximumContentGapMs = Math.max(request.maximumContentGapMs ?? 0, elapsed - request.lastContentMs);
      request.lastContentMs = elapsed; request.contentDeltas++;
    }
    const message = object(event.message);
    if (event.type !== "message_end" || message.role !== "assistant" || this.seen.has(message)) return undefined;
    this.seen.add(message);
    return this.close(message);
  }

  private close(message: Record<string, unknown>, forced?: "incomplete"): RequestCorrelation | undefined {
    const request = this.current;
    if (!request) return undefined;
    this.current = undefined;
    const durationMs = this.clock() - this.origin - request.startMs;
    const usage = object(message.usage);
    const tokens = Object.fromEntries(["input", "output", "cacheRead", "cacheWrite", "reasoning", "totalTokens"].map(key => [key, numeric(usage[key])])) as Tokens;
    const reason = label(message.stopReason);
    const outcome = forced ?? (reason === "stop" || reason === "toolUse" ? "completed" : reason === "length" ? "truncated" : reason === "aborted" ? "aborted" : reason === "error" ? "error" : "incomplete");
    const result: RequestMeasurement = {
      schemaVersion: 1, ...request, durationMs, stopReason: reason, outcome, tokens,
      attemptId: request.attempts.at(-1)?.attemptId ?? null,
      gateway: ["openrouter", "vercel-ai-gateway"].includes(this.context.provider) ? this.context.provider : null,
      configuredProvider: this.context.provider, requestedModel: this.context.modelId,
      responseId: label(message.responseId) ?? request.responseId, responseModel: label(message.responseModel) ?? request.responseModel,
      estimatedCostUsd: numeric(object(usage.cost).total),
      effectiveOutputTokensPerSecond: tokens.output !== null && durationMs > 0 ? tokens.output * 1000 / durationMs : null,
      completionAfterLastContentMs: request.lastContentMs === null ? null : durationMs - request.lastContentMs,
      providerInternalRetries: null,
    };
    this.finished.push(result);
    this.journal("request.finished", result as unknown as Record<string, unknown>);
    this.store.append("call.request_performance", { ...this.context, ...result });
    return { requestId: request.requestId, attemptId: result.attemptId, ...(request.generationId ? { generationId: request.generationId } : {}) };
  }

  finish(): void {
    this.close({}, "incomplete");
    const byPhase: Record<string, unknown> = {};
    for (const phase of new Set(this.finished.map(request => request.phase))) {
      const requests = this.finished.filter(request => request.phase === phase);
      const valid = requests.filter(request => ["completed", "truncated"].includes(request.outcome) && request.tokens.output !== null && request.durationMs > 0);
      const durationMs = valid.reduce((sum, request) => sum + request.durationMs, 0);
      const outputTokens = valid.reduce((sum, request) => sum + (request.tokens.output ?? 0), 0);
      const latencies = valid.flatMap(request => request.firstContentMs === null ? [] : [request.firstContentMs]);
      byPhase[phase] = { requests: requests.length, measuredResponses: valid.length, incompleteOrErrorResponses: requests.length - valid.length,
        measuredDurationMs: durationMs, outputTokens, effectiveOutputTokensPerSecond: durationMs > 0 ? outputTokens * 1000 / durationMs : null,
        firstContentSamples: latencies.length, firstContentP50Ms: percentile(latencies, .5), firstContentP95Ms: percentile(latencies, .95),
        httpAttempts: requests.reduce((sum, request) => sum + request.attempts.length, 0),
        retryGapUpperBoundMs: requests.reduce((sum, request) => sum + request.attempts.reduce((total, attempt) => total + attempt.waitBeforeMs, 0), 0),
      };
    }
    atomicJson(path.join(this.artifact, "performance.json"), { schemaVersion: 1, ...this.context, byPhase, requests: this.finished });
  }
}
