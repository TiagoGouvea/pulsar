import { Budget } from "./state/budget.js";
import type { EventStore } from "./state/store.js";
import type { HarnessConfig } from "./config/schema.js";

export const MAX_REPAIR_ROUNDS = 2;
export const repairLimits = { reservationMicros: "250000", timeoutMinutes: 10 };

export function correctionLimits(config: HarnessConfig, alias: string, role: "repair" | "human-revision" = "repair") {
  const merged = { ...repairLimits, ...config.corrections, ...config.corrections?.roles[role], ...config.corrections?.models[alias], ...config.corrections?.overrides[role]?.[alias] };
  return { reservationMicros: merged.reservationMicros ?? repairLimits.reservationMicros, timeoutMinutes: merged.timeoutMinutes ?? repairLimits.timeoutMinutes };
}

export function repairCount(store: EventStore, taskId: string, candidateId: string): number {
  return store.events.filter(event => event.type === "candidate.repair_started" && event.payload.taskId === taskId && event.payload.candidateId === candidateId).length;
}

/** Claim before inference; interrupted requests consume a round, unfunded ones do not. */
export function claimRepairRound(store: EventStore, limitMicros: string, taskId: string, candidateId: string, reason: string, limits = repairLimits): number | undefined {
  const round = repairCount(store, taskId, candidateId) + 1;
  if (round > MAX_REPAIR_ROUNDS) return undefined;
  const budget = new Budget(store, BigInt(limitMicros));
  budget.require(limits.reservationMicros);
  store.append("candidate.repair_started", { taskId, candidateId, round, reason, ...limits }, `repair:${taskId}:${candidateId}:${round}`);
  return round;
}
