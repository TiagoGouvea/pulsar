import { EventStore } from "./store.js";

export function micros(value: unknown): bigint {
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new Error("Valor financeiro deve ser uma string inteira não negativa em microdólares.");
  return BigInt(value);
}
export class Budget {
  constructor(private readonly store: EventStore, private readonly limit: bigint) {}

  summary() {
    const calls = new Map<string, { reserved: bigint; confirmed: bigint; status: string }>();
    for (const event of this.store.events) {
      const p = event.payload;
      if (event.type === "budget.reserved") calls.set(String(p.callId), { reserved: micros(p.amountMicros), confirmed: 0n, status: "reserved" });
      if (event.type === "budget.settled") {
        const call = calls.get(String(p.callId));
        if (!call) throw new Error("Conciliação sem reserva.");
        call.confirmed = micros(p.amountMicros);
        call.status = "confirmed";
      }
      if (event.type === "budget.uncertain") {
        const call = calls.get(String(p.callId));
        if (call) call.status = "uncertain";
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

  reserve(callId: string, amount: string): void {
    const existing = this.store.events.find(e => e.type === "budget.reserved" && e.payload.callId === callId);
    if (existing) {
      if (existing.payload.amountMicros !== amount) throw new Error("Reserva existente com outro valor.");
      return;
    }
    if (micros(amount) > BigInt(this.summary().availableMicros)) throw new Error("Orçamento insuficiente.");
    this.store.append("budget.reserved", { callId, amountMicros: amount }, `reserve:${callId}`);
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
