import { EventStore } from "./store.js";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function formatBudgetUsd(amount: bigint): string {
  const sign = amount < 0n ? "-" : "";
  const positive = amount < 0n ? -amount : amount;
  const fraction = String(positive % 1_000_000n).padStart(6, "0").replace(/0+$/, "").padEnd(2, "0");
  return `US$ ${sign}${positive / 1_000_000n}.${fraction}`;
}

const asRecord = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" ? value as Record<string, unknown> : {};


export function micros(value: unknown): bigint {
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new Error("Valor financeiro deve ser uma string inteira não negativa em microdólares.");
  return BigInt(value);
}
export class BudgetShortage extends Error {
  constructor(message: string, readonly requiredMicros: string, readonly availableMicros: string) { super(message); }
}
export class Budget {
  constructor(private readonly store: EventStore, private readonly limit: bigint) {}

  summary() {
    const calls = new Map<string, { reserved: bigint; confirmed: bigint; status: string }>();
    for (const event of this.store.events) {
      const p = event.payload;
      if (event.type === "budget.reserved") calls.set(String(p.callId), { reserved: micros(p.amountMicros), confirmed: 0n, status: "reserved" });
      if (event.type === "budget.exposure_increased") {
        const call = calls.get(String(p.callId));
        if (call && micros(p.amountMicros) > call.reserved) call.reserved = micros(p.amountMicros);
      }
      if (event.type === "budget.settled") {
        const call = calls.get(String(p.callId));
        if (!call) throw new Error("Conciliação sem reserva.");
        call.confirmed = micros(p.amountMicros);
        call.status = "confirmed";
      }
      if (event.type === "budget.uncertain") {
        const call = calls.get(String(p.callId));
        if (call && call.status !== "confirmed") call.status = "uncertain";
      }
    }
    let confirmed = 0n;
    let reserved = 0n;
    let uncertain = 0n;
    for (const call of calls.values()) {
      confirmed += call.confirmed;
      if (call.status !== "confirmed") reserved += call.reserved;
      if (call.status === "uncertain") uncertain += call.reserved;
    }
    return { confirmedMicros: String(confirmed), reservedMicros: String(reserved), uncertainMicros: String(uncertain), availableMicros: String(this.limit - confirmed - reserved) };
  }

  /** SDK estimates are informational; they never release uncertain reservations. */
  recordedEstimates() {
    let estimatedUsd = 0;
    let recordedCalls = 0;
    let missingCalls = 0;
    const calls = new Set(this.store.events.filter(event => event.type === "call.started").map(event => String(event.payload.callId)));
    for (const callId of calls) {
      let cost: unknown;
      const completed = this.store.events.find(event => event.type === "call.completed" && event.payload.callId === callId);
      cost = asRecord(completed?.payload.usage).cost;
      if (typeof cost !== "number" && /^[\w-]+$/.test(callId)) {
        const file = path.join(this.store.directory, "calls", callId, "result.json");
        if (existsSync(file)) {
          try { cost = asRecord(asRecord(JSON.parse(readFileSync(file, "utf8"))).usage).cost; }
          catch { /* A missing estimate must not hide the financial block. */ }
        }
      }
      if (typeof cost === "number" && Number.isFinite(cost) && cost >= 0) { estimatedUsd += cost; recordedCalls += 1; }
      else missingCalls += 1;
    }
    return { estimatedUsd, recordedCalls, missingCalls };
  }

  insufficientMessage(amount: string): string {
    const summary = this.summary();
    const estimates = this.recordedEstimates();
    const missing = micros(amount) - BigInt(summary.availableMicros);
    return [
      `Orçamento insuficiente para reservar ${formatBudgetUsd(micros(amount))}.`,
      `Teto: ${formatBudgetUsd(this.limit)} · cobranças conciliadas: ${formatBudgetUsd(BigInt(summary.confirmedMicros))}.`,
      `Reservas pendentes: ${formatBudgetUsd(BigInt(summary.reservedMicros))} (incertas: ${formatBudgetUsd(BigInt(summary.uncertainMicros))}). Reservas representam exposição, não cobrança conciliada.`,
      `Disponível para reservar: ${formatBudgetUsd(BigInt(summary.availableMicros))} · faltam: ${formatBudgetUsd(missing > 0n ? missing : 0n)}.`,
      estimates.recordedCalls ? `Consumo estimado parcial dos turnos produtivos: US$ ${estimates.estimatedUsd.toFixed(4)} · ${estimates.recordedCalls} chamada(s) com estimativa · ${estimates.missingCalls} sem estimativa. Reflexões não incluídas.` : "Consumo estimado indisponível nos registros produtivos. Cobrança final ainda depende de conciliação.",
      "Reservas incertas permanecem bloqueadas até conciliação; o teto não foi aumentado.",
    ].join("\n");
  }

  reserve(callId: string, amount: string): void {
    const existing = this.store.events.find(e => e.type === "budget.reserved" && e.payload.callId === callId);
    if (existing) {
      if (existing.payload.amountMicros !== amount) throw new Error("Reserva existente com outro valor.");
      return;
    }
    this.require(amount);
    this.store.append("budget.reserved", { callId, amountMicros: amount }, `reserve:${callId}`);
  }

  require(amount: string): void {
    const available = this.summary().availableMicros;
    if (micros(amount) > BigInt(available)) throw new BudgetShortage(this.insufficientMessage(amount), amount, available);
  }

  recordExposure(callId: string, estimatedUsd: number): void {
    if (!Number.isFinite(estimatedUsd) || estimatedUsd < 0) return;
    const reservation = this.store.events.find(event => event.type === "budget.reserved" && event.payload.callId === callId);
    const amount = BigInt(Math.ceil(estimatedUsd * 1_000_000));
    if (reservation && amount > micros(reservation.payload.amountMicros)) this.store.append("budget.exposure_increased", { callId, amountMicros: String(amount), costStatus: "estimated", reason: "Provider returned usage above the reservation; no charge reconciliation or additional inference." }, `exposure:${callId}:${amount}`);
  }

  settle(callId: string, amount: string, evidence: string): void {
    micros(amount);
    if (!evidence.trim()) throw new Error("Informe a evidência da cobrança.");
    if (!this.store.events.some(e => e.type === "budget.reserved" && e.payload.callId === callId)) throw new Error("Chamada sem reserva.");
    this.store.append("budget.settled", { callId, amountMicros: amount, evidence }, `settle:${callId}`);
  }

  uncertain(callId: string): void {
    if (!this.store.events.some(e => e.type === "budget.reserved" && e.payload.callId === callId)) throw new Error("Chamada sem reserva.");
    this.store.append("budget.uncertain", { callId }, `uncertain:${callId}`);
  }
}
