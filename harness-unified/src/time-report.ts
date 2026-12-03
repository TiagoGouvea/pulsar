import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { activeStage, stageDirectory } from "./stage.js";
import { eventSchema, type Event } from "./state/store.js";

const timingSchema = z.object({ totalMs: z.number().nonnegative(), phases: z.array(z.object({ phase: z.string(), durationMs: z.number().nonnegative() })), requests: z.array(z.object({ startMs: z.number(), durationMs: z.number().nonnegative(), phase: z.string(), incomplete: z.boolean().optional() })), tools: z.array(z.object({ name: z.string(), startMs: z.number(), endMs: z.number(), phase: z.string(), category: z.string().optional() })) });
type Timing = z.infer<typeof timingSchema>;
type Interval = [number, number];
function union(intervals: Interval[]): Interval[] {
  const merged: Interval[] = [];
  for (const [start, end] of intervals.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
const length = (intervals: Interval[]) => intervals.reduce((sum, [start, end]) => sum + end - start, 0);
function overlap(a: Interval[], b: Interval[]) {
  let total = 0; let left = 0; let right = 0;
  while (left < a.length && right < b.length) {
    const x = a[left]; const y = b[right];
    if (!x || !y) break;
    total += Math.max(0, Math.min(x[1], y[1]) - Math.max(x[0], y[0]));
    if (x[1] < y[1]) left++; else right++;
  }
  return total;
}

/** Requests/tools may overlap: allocate that overlap to tools exactly once. */
export function summarizeTimings(events: Event[], timings: Map<string, Timing>) {
  const durations: Record<string, number> = { implementationRequests: 0, judgeRequests: 0, otherRequests: 0, agentTools: 0, reflection: 0, recovery: 0, setup: 0, unclassifiedSession: 0, localGates: 0, reconciliation: 0 };
  const windows: Interval[] = [];
  const missingTimingCalls: string[] = [];
  let requestCount = 0; let incompleteRequests = 0; let toolCount = 0; let categorizedTools = 0; let measuredCalls = 0;
  let gateCount = 0; let measuredGates = 0;
  for (const event of events.filter(entry => entry.type === "call.started")) {
    const id = String(event.payload.callId);
    const timing = timings.get(id);
    if (!timing) { missingTimingCalls.push(id); continue; }
    measuredCalls++;
    const clip = ([start, end]: Interval): Interval => [Math.max(0, Math.min(start, timing.totalMs)), Math.max(0, Math.min(end, timing.totalMs))];
    const requests = union(timing.requests.filter(request => request.phase === "primary").map(request => clip([request.startMs, request.startMs + request.durationMs])));
    const tools = union(timing.tools.filter(tool => tool.phase === "primary").map(tool => clip([tool.startMs, tool.endMs])));
    const role = event.payload.role;
    const key = role === "judge" ? "judgeRequests" : ["implementer", "human-revision"].includes(String(role)) ? "implementationRequests" : "otherRequests";
    const modelMs = length(requests) - overlap(requests, tools);
    const phaseMs = (phase: string) => timing.phases.filter(entry => entry.phase === phase).reduce((sum, entry) => sum + entry.durationMs, 0);
    durations[key] = (durations[key] ?? 0) + modelMs;
    durations.agentTools = (durations.agentTools ?? 0) + length(tools);
    for (const phase of ["reflection", "recovery", "setup"]) durations[phase] = (durations[phase] ?? 0) + phaseMs(phase);
    durations.unclassifiedSession = (durations.unclassifiedSession ?? 0) + Math.max(0, timing.totalMs - modelMs - length(tools) - phaseMs("reflection") - phaseMs("recovery") - phaseMs("setup"));
    requestCount += timing.requests.length; incompleteRequests += timing.requests.filter(request => request.incomplete).length;
    toolCount += timing.tools.length; categorizedTools += timing.tools.filter(tool => tool.category !== undefined).length;
    const start = Date.parse(event.at);
    windows.push([start, start + timing.totalMs]);
  }
  for (const event of events.filter(entry => entry.type === "candidate.gate_completed")) {
    gateCount++;
    const ms = event.payload.durationMs;
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) continue;
    measuredGates++;
    durations.localGates = (durations.localGates ?? 0) + ms;
    const end = Date.parse(event.at); windows.push([end - ms, end]);
  }
  for (const event of events.filter(entry => entry.type === "billing.reconciliation")) {
    const ms = event.payload.durationMs;
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) continue;
    durations.reconciliation = (durations.reconciliation ?? 0) + ms;
    const end = Date.parse(event.at); windows.push([end - ms, end]);
  }
  const totalMeasuredMs = Object.values(durations).reduce((sum, ms) => sum + ms, 0);
  const elapsedMs = events.length ? Math.max(0, Date.parse(events.at(-1)?.at ?? "") - Date.parse(events[0]?.at ?? "")) : 0;
  return { throughEventSequence: events.at(-1)?.sequence ?? 0, throughAt: events.at(-1)?.at ?? null, totalMeasuredMs,
    breakdown: Object.entries(durations).map(([category, durationMs]) => ({ category, durationMs, percent: totalMeasuredMs ? durationMs / totalMeasuredMs * 100 : 0 })),
    elapsedMs, outsideMeasuredIntervalsMs: Math.max(0, elapsedMs - length(union(windows))),
    coverage: { startedCalls: events.filter(event => event.type === "call.started").length, measuredCalls, missingTimingCalls, gateCount, measuredGates, requestCount, incompleteRequests, toolCount, categorizedTools, providerDetailedRequests: events.filter(event => event.type === "call.request_performance").length },
    limitations: ["Percentuais usam somente o tempo instrumentado: sessões, gates e conciliação. Ferramentas sobrepostas não são contadas duas vezes.", "Requisições incluem espera, rede e geração do provedor; não permitem separar processamento interno do modelo.", "Tempo fora dos intervalos medidos inclui pausas e atividades não instrumentadas, sem atribuição automática ao humano.", "Classificação detalhada das ferramentas e métricas de rede só existem nas chamadas instrumentadas com esses campos; a cobertura é informada."] };
}

export function stageTimings(root: string, requestedStage?: string) {
  const stageId = requestedStage ?? activeStage(root).stageId;
  const directory = stageDirectory(root, stageId);
  const file = path.join(directory, "events.jsonl");
  const events = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map(line => eventSchema.parse(JSON.parse(line))) : [];
  const timings = new Map<string, Timing>();
  for (const event of events.filter(entry => entry.type === "call.started")) {
    const callId = String(event.payload.callId);
    if (!/^[\w-]+$/.test(callId)) throw new Error("Identificador de chamada inválido.");
    const timingFile = path.join(directory, "calls", callId, "timing.json");
    if (existsSync(timingFile)) timings.set(callId, timingSchema.parse(JSON.parse(readFileSync(timingFile, "utf8"))));
  }
  return { stageId, ...summarizeTimings(events, timings) };
}

export function formatTimings(report: ReturnType<typeof stageTimings>) {
  const labels: Record<string, string> = { implementationRequests: "Requisições de implementação/correção", judgeRequests: "Requisições dos julgadores", otherRequests: "Outras requisições", agentTools: "Ferramentas dos agentes (inclui testes internos)", reflection: "Reflexões", recovery: "Recuperação de resposta", setup: "Preparação das sessões", unclassifiedSession: "Intervalos não atribuídos nas sessões", localGates: "Gates locais do controlador", reconciliation: "Conciliação de custos (sem inferência)" };
  return [`Tempos da etapa ${report.stageId} · até ${report.throughAt ?? "sem execução"}`, "", "Atividade | Minutos | % do tempo instrumentado", ...report.breakdown.filter(row => row.durationMs > 0).map(row => `${labels[row.category] ?? row.category} | ${(row.durationMs / 60000).toFixed(2)} | ${row.percent.toFixed(2)}%`), `Total | ${(report.totalMeasuredMs / 60000).toFixed(2)} | 100%`, "", `Cobertura: ${report.coverage.measuredCalls}/${report.coverage.startedCalls} sessões; ${report.coverage.measuredGates}/${report.coverage.gateCount} gates; ${report.coverage.requestCount} requisições (${report.coverage.incompleteRequests} com encerramento incompleto).`, `Ferramentas com categoria: ${report.coverage.categorizedTools}/${report.coverage.toolCount}. Requisições com detalhe do provedor: ${report.coverage.providerDetailedRequests}.`, ...report.limitations].join("\n");
}
