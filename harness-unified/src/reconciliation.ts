import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { HarnessConfig } from "./config/schema.js";
import { Budget } from "./state/budget.js";
import { atomicJson, type EventStore } from "./state/store.js";

const chargeSchema = z.object({ data: z.object({ id: z.string(), total_cost: z.number().nonnegative(), is_byok: z.boolean(), model: z.string().optional(), created_at: z.string().optional() }) });
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

/** Reconcile only complete response sets, never price-catalog estimates or aggregate unrelated bills. */
export async function reconcileCharges(store: EventStore, config: HarnessConfig, options: { dryRun?: boolean; callId?: string; fetcher?: typeof fetch; environment?: NodeJS.ProcessEnv; maxRequests?: number; deadlineMs?: number } = {}) {
  const budget = new Budget(store, BigInt(config.budget.limitMicros));
  const before = budget.summary();
  const environment = options.environment ?? process.env;
  const groups: { reservationId: string; ids: string[]; credential: string }[] = [];
  const unsupported = new Set<string>();
  const settled = new Set(store.events.filter(event => event.type === "budget.settled").map(event => String(event.payload.callId)));
  let incomplete = 0;
  for (const reservation of store.events.filter(event => event.type === "budget.reserved" && !settled.has(String(event.payload.callId)))) {
    const reservationId = String(reservation.payload.callId);
    const callId = reservationId.split(":")[0] ?? "";
    if (options.callId && callId !== options.callId) continue;
    const started = store.events.find(event => event.type === "call.started" && event.payload.callId === callId);
    if (!started || !store.events.some(event => ["call.completed", "call.failed"].includes(event.type) && event.payload.callId === callId)) continue;
    const alias = String(started.payload.alias);
    const route = config.models[alias];
    if (!route || route.adapter !== started.payload.adapter || route.modelId !== started.payload.modelId) { incomplete++; continue; }
    if (route.provider !== "openrouter") { unsupported.add(route.provider); continue; }
    const phase = reservationId === callId ? "primary" : reservationId === `${callId}:reflection` ? "reflection" : reservationId === `${callId}:response-recovery` ? "recovery" : undefined;
    if (!phase) { incomplete++; continue; }
    const rows = store.events.filter(event => event.type === "call.request_usage" && event.payload.callId === callId);
    const primary = rows.filter(event => ["primary", "recovery"].includes(String(event.payload.phase)));
    const file = path.join(store.directory, "calls", callId, "result.json");
    if (!existsSync(file)) { incomplete++; continue; }
    let result: { usage?: { assistantMessages?: number }; completion?: { stopReason?: string } };
    try { result = JSON.parse(readFileSync(file, "utf8")) as typeof result; }
    catch { incomplete++; continue; }
    if (result.completion?.stopReason !== "stop" || result.usage?.assistantMessages !== primary.length) { incomplete++; continue; }
    const records = rows.filter(event => event.payload.phase === phase);
    const generation = (payload: Record<string, unknown>) => typeof payload.generationId === "string" && /^gen-[\w-]+$/.test(payload.generationId) ? payload.generationId : typeof payload.responseId === "string" && /^gen-[\w-]+$/.test(payload.responseId) ? payload.responseId : null;
    if (!records.length || (phase !== "primary" && records.length !== 1) || records.some(event => event.payload.provider !== "openrouter" || !generation(event.payload) || !["stop", "toolUse"].includes(String(event.payload.stopReason)))) { incomplete++; continue; }
    const ids = records.map(event => generation(event.payload) ?? "");
    if (new Set(ids).size !== ids.length) { incomplete++; continue; }
    const completeHttpTrace = records.every(row => {
      const proof = store.events.find(event => event.type === "call.request_performance" && event.payload.callId === callId && event.payload.phase === phase && (row.payload.requestId ? event.payload.requestId === row.payload.requestId : event.payload.responseId === row.payload.responseId));
      const attempts = proof?.payload.attempts;
      const attempt = Array.isArray(attempts) ? attempts[0] as { status?: number } | undefined : undefined;
      return proof?.payload.outcome === "completed" && Array.isArray(attempts) && attempts.length === 1 && attempt?.status === 200;
    });
    if (!completeHttpTrace) { incomplete++; continue; }
    groups.push({ reservationId, ids, credential: route.credentialEnv });
  }
  const owners = new Map<string, Set<string>>();
  for (const group of groups) for (const id of group.ids) { const set = owners.get(id) ?? new Set<string>(); set.add(group.reservationId); owners.set(id, set); }
  const safeGroups = groups.filter(group => group.ids.every(id => owners.get(id)?.size === 1));
  const receipts = new Map(store.events.filter(event => event.type === "provider.charge_verified" && event.payload.provider === "openrouter").map(event => [String(event.payload.responseId), { amountUsd: String(event.payload.amountUsd), proofHash: String(event.payload.proofHash) }]));
  let lookups = 0; let lookupFailures = 0; let verifiedRequests = 0; let reconciledReservations = 0;
  if (!options.dryRun) {
    const fetcher = options.fetcher ?? fetch;
    const pending = new Map<string, string>();
    for (const group of [...safeGroups].sort((a, b) => a.ids.length - b.ids.length)) for (const id of group.ids) if (!receipts.has(id) && environment[group.credential]) pending.set(id, group.credential);
    const queue = [...pending.entries()].slice(0, options.maxRequests ?? 80);
    const deadline = Date.now() + (options.deadlineMs ?? 8000);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (next < queue.length && Date.now() < deadline) {
        const item = queue[next++];
        if (!item) break;
        const [id, credential] = item;
        lookups++;
        try {
          const url = new URL("https://openrouter.ai/api/v1/generation"); url.searchParams.set("id", id);
          const response = await fetcher(url, { method: "GET", headers: { Authorization: `Bearer ${environment[credential] ?? ""}` }, signal: AbortSignal.timeout(3500), redirect: "error" });
          if (!response.ok) { lookupFailures++; continue; }
          const charge = chargeSchema.parse(await response.json()).data;
          if (charge.id !== id || charge.is_byok) { lookupFailures++; continue; }
          const proofHash = hash(JSON.stringify(charge));
          const proofFile = path.join("billing", "openrouter", `${hash(id)}.json`);
          atomicJson(path.join(store.directory, proofFile), { schemaVersion: 1, provider: "openrouter", retrievedAt: new Date().toISOString(), endpoint: "https://openrouter.ai/api/v1/generation", charge, proofHash });
          store.append("provider.charge_verified", { provider: "openrouter", responseId: id, amountUsd: String(charge.total_cost), proofHash, proofFile }, `verified-charge:openrouter:${id}`);
          receipts.set(id, { amountUsd: String(charge.total_cost), proofHash }); verifiedRequests++;
        } catch { lookupFailures++; } // Never dump credential-bearing requests or release uncertain funds on failure.
      }
    }));
    for (const group of safeGroups) {
      if (!group.ids.every(id => receipts.has(id))) continue;
      const totalUsd = group.ids.reduce((sum, id) => sum + Number(receipts.get(id)?.amountUsd ?? "0"), 0);
      if (!Number.isFinite(totalUsd) || totalUsd < 0) continue;
      const amount = String(BigInt(Math.ceil(totalUsd * 1_000_000)));
      budget.settle(group.reservationId, amount, `OpenRouter generation receipts: ${hash(JSON.stringify(group.ids.map(id => ({ id, proof: receipts.get(id)?.proofHash }))))}; ${group.ids.length} resposta(s) com custo confirmado, cobertura completa.`);
      reconciledReservations++;
    }
  }
  const after = budget.summary();
  return { dryRun: options.dryRun === true, eligibleReservations: safeGroups.length, incompleteReservations: incomplete, unsupportedProviders: [...unsupported], cachedReceipts: receipts.size, lookups, lookupFailures, verifiedRequests, reconciledReservations, releasedMicros: String(BigInt(after.availableMicros) - BigInt(before.availableMicros)), budget: after,
    note: "Somente custos confirmados por geração OpenRouter liberam reservas. Cobranças agregadas/OpenAI, BYOK e conjuntos incompletos permanecem incertos; nenhuma estimativa é convertida em cobrança." };
}
