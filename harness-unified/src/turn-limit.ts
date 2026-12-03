import { elapsedLabel } from "./terminal.js";

export type TurnLimitReason = "time" | "cost";
export class ExecutionLimitError extends Error {
  constructor(message: string, readonly detail: { alias: string; role: string; reason: TurnLimitReason; reservationMicros: string; timeoutMinutes: number; estimatedCostUsd: number | null; correction: boolean }) { super(message); }
}

/** Keep the first limit reached, even if aborting produces more events. */
export class TurnLimit {
  reached: { reason: TurnLimitReason; elapsedMs: number; estimatedCostUsd: number | null } | undefined;

  constructor(public timeoutMs: number, readonly costLimitUsd: number) {}

  reach(reason: TurnLimitReason, elapsedMs: number, estimatedCostUsd: number | null): boolean {
    if (this.reached) return false;
    this.reached = { reason, elapsedMs, estimatedCostUsd };
    return true;
  }

  message(): string | undefined {
    if (!this.reached) return undefined;
    const { reason, elapsedMs, estimatedCostUsd } = this.reached;
    const cost = estimatedCostUsd === null ? "custo estimado indisponível" : `custo estimado US$ ${estimatedCostUsd.toFixed(4)}`;
    if (reason === "time") return `Limite de tempo atingido: duração ${elapsedLabel(elapsedMs)}, limite ${elapsedLabel(this.timeoutMs)}; ${cost}.`;
    return `Limite de custo atingido: ${cost}, limite US$ ${this.costLimitUsd.toFixed(4)}; duração ${elapsedLabel(elapsedMs)}.`;
  }
}
