import { Budget } from "./state/budget.js";
import type { EventStore } from "./state/store.js";

export const MAX_REPAIR_ROUNDS = 2;
export const repairLimits = { reservationMicros: "250000", timeoutMinutes: 10 };

export function repairCount(store: EventStore, taskId: string, candidateId: string): number {
  return store.events.filter(event => event.type === "candidate.repair_started" && event.payload.taskId === taskId && event.payload.candidateId === candidateId).length;
}

/** Claim before inference; interrupted requests consume a round, unfunded ones do not. */
export function claimRepairRound(store: EventStore, limitMicros: string, taskId: string, candidateId: string, reason: string): number | undefined {
  const round = repairCount(store, taskId, candidateId) + 1;
  if (round > MAX_REPAIR_ROUNDS) return undefined;
  const budget = new Budget(store, BigInt(limitMicros));
  if (BigInt(budget.summary().availableMicros) < BigInt(repairLimits.reservationMicros)) throw new Error(budget.insufficientMessage(repairLimits.reservationMicros));
  store.append("candidate.repair_started", { taskId, candidateId, round, reason, ...repairLimits }, `repair:${taskId}:${candidateId}:${round}`);
  return round;
}
