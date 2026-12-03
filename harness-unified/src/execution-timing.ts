import { createHash } from "node:crypto";

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
const percentile = (values: number[], ratio: number) => [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * ratio) - 1)] ?? null;
export const TIME_POLICY = { version: 1, extensionMs: 300_000, maximumExtraMs: 900_000, recentActivityMs: 120_000, recentProgressMs: 300_000 };

/** Monotonic durations; no prompts, arguments or tool output enter timing artifacts. */
export class ExecutionTiming {
  private readonly start: number;
  private lastEvent: number;
  private lastProgress = -Infinity;
  private phaseStart: number;
  private phase = "setup";
  private readonly phases: { phase: string; durationMs: number }[] = [];
  private readonly gaps: number[] = [];
  private readonly active = new Map<string, { name: string; start: number; signature: string; phase: string; requestId: string | null; category: string }>();
  private readonly seen = new Set<string>();
  private readonly tools: { name: string; durationMs: number; failed: boolean; phase: string; requestId: string | null; category: string; startMs: number; endMs: number; incomplete: boolean }[] = [];
  private readonly requests: { requestId: string | null; startMs: number; durationMs: number; firstEventMs: number | null; phase: string; stopReason: unknown; incomplete: boolean }[] = [];
  private request: { requestId: string | null; start: number; first: number | null; phase: string } | undefined;
  private lastRequestId: string | null = null;
  private extensions = 0;
  private deadline: number;
  private extensionCheck: Record<string, unknown> | undefined;

  constructor(readonly normalMs: number, readonly extensible: boolean, private readonly clock: () => number = () => performance.now()) {
    this.start = this.lastEvent = this.phaseStart = clock();
    this.deadline = normalMs;
  }

  setPhase(phase: string): void {
    const now = this.clock();
    this.phases.push({ phase: this.phase, durationMs: now - this.phaseStart });
    this.phase = phase; this.phaseStart = now;
  }

  startRequest(requestId: string | null = null): void {
    this.closeRequest("superseded", true);
    this.lastRequestId = requestId;
    this.request = { requestId, start: this.clock(), first: null, phase: this.phase };
  }

  private closeRequest(stopReason: unknown, incomplete = false): void {
    if (!this.request) return;
    const now = this.clock();
    this.requests.push({ requestId: this.request.requestId, startMs: this.request.start - this.start, durationMs: now - this.request.start, firstEventMs: this.request.first === null ? null : this.request.first - this.request.start, phase: this.request.phase, stopReason, incomplete });
    this.request = undefined;
  }

  event(event: Record<string, unknown>): void {
    const now = this.clock();
    const type = String(event.type);
    const item = record(event.item);
    const message = record(event.message);
    const meaningful = type.startsWith("tool_execution_") || type === "message_start" || type === "message_update" || (type === "message_end" && message.role === "assistant") || type === "item.started" || type === "item.completed";
    if (!meaningful) return;
    this.gaps.push(now - this.lastEvent); this.lastEvent = now;
    if (this.request && (type === "message_start" || type === "message_update" || type === "message_end") && this.request.first === null) this.request.first = now;
    if (type === "message_end" && message.role === "assistant") this.closeRequest(message.stopReason ?? null);
    const codexTool = ["command_execution", "file_change", "mcp_tool_call"].includes(String(item.type));
    const starting = type === "tool_execution_start" || (type === "item.started" && codexTool);
    const ending = type === "tool_execution_end" || (type === "item.completed" && codexTool);
    const rawId = event.toolCallId ?? item.id;
    const id = typeof rawId === "string" ? rawId : "unknown";
    if (starting) this.active.set(id, { phase: this.phase, requestId: this.lastRequestId, category: ["read", "grep", "find", "ls"].includes(String(event.toolName)) ? "read" : ["edit", "write"].includes(String(event.toolName)) || item.type === "file_change" ? "mutation" : /test|vitest|playwright|tsc|eslint|build/i.test(JSON.stringify(event.args ?? item.command ?? {})) ? "validation" : "other", name: String(event.toolName ?? item.type), start: now, signature: JSON.stringify(event.args ?? item.command ?? item.changes ?? {}) });
    if (ending) {
      const tool = this.active.get(id);
      const name = tool?.name ?? String(event.toolName ?? item.type);
      const failed = event.isError === true || item.status === "failed" || (typeof item.exit_code === "number" && item.exit_code !== 0);
      if (tool) this.tools.push({ name, durationMs: now - tool.start, failed, phase: tool.phase, requestId: tool.requestId, category: tool.category, startMs: tool.start - this.start, endMs: now - this.start, incomplete: false });
      this.active.delete(id);
      // Successful, distinct mutations are a bounded proxy for progress, not proof of correctness.
      const validation = name === "bash" && /test|vitest|playwright|tsc|eslint|build/i.test(tool?.signature ?? "");
      if (!failed && (["edit", "write", "file_change"].includes(name) || validation)) {
        const signature = createHash("sha256").update(name + (tool?.signature ?? JSON.stringify(item.changes ?? {})) + (validation ? JSON.stringify(event.result) : "")).digest("hex");
        if (!this.seen.has(signature)) { this.seen.add(signature); this.lastProgress = now; }
      }
    }
  }

  /** Called only at the current deadline; heartbeat alone cannot buy more time. */
  extend(): number | undefined {
    const now = this.clock();
    const idleMs = now - this.lastEvent;
    const progressAgeMs = Number.isFinite(this.lastProgress) ? now - this.lastProgress : null;
    const allowed = this.extensible && this.phase === "primary" && this.extensions * TIME_POLICY.extensionMs < TIME_POLICY.maximumExtraMs && idleMs <= TIME_POLICY.recentActivityMs && progressAgeMs !== null && progressAgeMs <= TIME_POLICY.recentProgressMs;
    this.extensionCheck = { allowed, idleMs, progressAgeMs, phase: this.phase };
    if (!allowed) return undefined;
    this.extensions += 1; this.deadline += TIME_POLICY.extensionMs;
    return TIME_POLICY.extensionMs;
  }

  snapshot() {
    const now = this.clock();
    const tools = [...this.tools, ...[...this.active.values()].map(tool => ({ name: tool.name, durationMs: now - tool.start, failed: false, phase: tool.phase, requestId: tool.requestId, category: tool.category, startMs: tool.start - this.start, endMs: now - this.start, incomplete: true }))];
    const intervals = tools.map(tool => [tool.startMs, tool.endMs] as const).sort((a, b) => a[0] - b[0]);
    let toolWallMs = 0; let end = 0;
    for (const [from, to] of intervals) { toolWallMs += Math.max(0, to - Math.max(from, end)); end = Math.max(end, to); }
    const requests = [...this.requests, ...(this.request ? [{ requestId: this.request.requestId, startMs: this.request.start - this.start, durationMs: now - this.request.start, firstEventMs: this.request.first === null ? null : this.request.first - this.request.start, phase: this.request.phase, stopReason: null, incomplete: true }] : [])];
    return { schemaVersion: 1, policy: TIME_POLICY, totalMs: now - this.start, normalLimitMs: this.normalMs, effectiveLimitMs: this.deadline, extensions: this.extensions, extensionCheck: this.extensionCheck ?? null, idleMs: now - this.lastEvent,
      phases: [...this.phases, { phase: this.phase, durationMs: now - this.phaseStart }], requests, tools,
      toolWallMs, toolSummedMs: tools.reduce((sum, tool) => sum + tool.durationMs, 0),
      toolP50Ms: percentile(tools.map(tool => tool.durationMs), .5), toolP95Ms: percentile(tools.map(tool => tool.durationMs), .95),
      eventGapP95Ms: percentile(this.gaps, .95), maximumEventGapMs: this.gaps.reduce((max, gap) => Math.max(max, gap), now - this.lastEvent), distinctMutations: this.seen.size };
  }
}
