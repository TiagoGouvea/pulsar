import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { assessmentSchema, type Assessment } from "./comparison.js";
import { atomicJson, type EventStore } from "./state/store.js";
import { terminalLog } from "./terminal.js";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
type Entry = Assessment["candidates"][number];
type Evidence = { id: string; packet: unknown };
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
function canonicalPacket(value: unknown) {
  const packet = record(value);
  return Array.isArray(packet.gates) ? { ...packet, gates: packet.gates.map(gate => {
    const proof = record(gate); return { command: proof.command, code: proof.code, timedOut: proof.timedOut, policyHash: proof.policyHash };
  }) } : value;
}

/** Cache findings separately from the relative preference, which is always refreshed for a new pair. */
export function candidateJudgments(options: {
  store: EventStore; taskDir: string; taskId: string; task: unknown; alias: string; judgeId: string; revisionSet: string;
  identity: { modelId: string; adapter: string; provider: string; thinkingLevel: string | null };
  evidence: Evidence[]; facts: { id: string; [key: string]: unknown }[];
}) {
  const { store } = options;
  const frozen = new Map<string, Entry>();
  const bindings = new Map(options.evidence.map(entry => [entry.id, hash({ version: 1, task: options.task, alias: options.alias, identity: options.identity, evidence: { ...entry, packet: canonicalPacket(entry.packet) }, facts: options.facts.find(fact => fact.id === entry.id), reviewEpoch: store.events.filter(event => event.type === "human_revision.started" && event.payload.taskId === options.taskId && event.payload.candidateId === entry.id).at(-1)?.payload.requestId ?? null })]));
  const cacheFile = (binding: string) => path.join(options.taskDir, "candidate-judgments", `${binding}.json`);
  const save = (id: string, entry: Entry, source: { callId: string; kind: string; reviewSet: string }) => {
    const binding = bindings.get(id);
    if (!binding) throw new Error("Candidato fora do pedido de julgamento.");
    const file = cacheFile(binding);
    if (existsSync(file)) return;
    const record = { version: 1, binding, candidateId: id, identity: options.identity, alias: options.alias, assessment: entry, assessmentHash: hash(entry), source };
    atomicJson(file, record);
    store.append("judge.candidate_assessment_saved", { taskId: options.taskId, alias: options.alias, candidateId: id, binding, assessmentHash: record.assessmentHash, source });
  };
  for (const entry of options.evidence) {
    const binding = bindings.get(entry.id);
    if (!binding) throw new Error("Vínculo do candidato ausente.");
    const file = cacheFile(binding);
    if (!existsSync(file)) {
      // Import only an immutable legacy packet from the identical task, model and thinking policy.
      const reviews = path.join(options.taskDir, "reviews");
      const legacy = (existsSync(reviews) ? readdirSync(reviews) : []).map(revision => {
        const responseFile = path.join(reviews, revision, `${options.judgeId}-response.json`);
        if (!existsSync(responseFile)) return { revision, sequence: -1 };
        const response = JSON.parse(readFileSync(responseFile, "utf8")) as { callId: string };
        return { revision, sequence: store.events.find(event => event.type === "call.started" && event.payload.callId === response.callId)?.sequence ?? -1 };
      }).sort((a, b) => b.sequence - a.sequence);
      for (const { revision } of legacy) {
        const directory = path.join(reviews, revision);
        const packetFile = path.join(directory, `${entry.id}-evidence.json`);
        const verdictFile = path.join(directory, `${options.judgeId}.json`);
        const responseFile = path.join(directory, `${options.judgeId}-response.json`);
        if (![packetFile, verdictFile, responseFile].every(existsSync)) continue;
        if (hash(JSON.parse(readFileSync(packetFile, "utf8"))) !== hash(entry.packet)) continue;
        const response = JSON.parse(readFileSync(responseFile, "utf8")) as { callId: string };
        if (!/^[\w-]+$/.test(response.callId)) continue;
        const started = store.events.find(event => event.type === "call.started" && event.payload.callId === response.callId);
        if (started?.payload.role !== "judge" || started.payload.alias !== options.alias || started.payload.taskId !== options.taskId || started.payload.modelId !== options.identity.modelId || started.payload.adapter !== options.identity.adapter) continue;
        const epoch = store.events.filter(event => event.type === "human_revision.started" && event.payload.taskId === options.taskId && event.payload.candidateId === entry.id).at(-1);
        if (epoch && started.sequence < epoch.sequence) continue;
        const policy = store.events.find(event => event.type === "worker.provider_policy" && event.payload.callId === response.callId);
        if (options.identity.thinkingLevel !== null && policy?.payload.thinkingLevel !== options.identity.thinkingLevel) continue;
        const requestFile = path.join(store.directory, "calls", response.callId, "request.json");
        if (!existsSync(requestFile)) continue;
        const request = JSON.parse(readFileSync(requestFile, "utf8")) as { prompt: string };
        if (!request.prompt.includes(JSON.stringify(options.task)) || !request.prompt.includes(JSON.stringify(entry))) continue;
        const fact = options.facts.find(item => item.id === entry.id);
        if (Array.isArray(fact?.contractPolicy)) {
          const manifestFile = path.join(options.taskDir, "manifest.json");
          if (!existsSync(manifestFile)) continue;
          const manifest = record(JSON.parse(readFileSync(manifestFile, "utf8")));
          if (record(record(manifest.models)[options.alias]).provider !== options.identity.provider) continue;
          const changes = store.events.filter(event => event.type === "protocol.operational_policy_changed" && event.payload.taskId === options.taskId);
          let contracts: unknown = changes.length ? record(changes[0]?.payload.before).contractGates : manifest.contractGates;
          for (const change of changes) if (change.sequence < started.sequence) contracts = record(change.payload.after).contractGates;
          const scoped = (Array.isArray(contracts) ? contracts : []).filter(gate => Array.isArray(record(gate).tasks) && (record(gate).tasks as unknown[]).includes(options.taskId));
          if (hash(scoped) !== hash(fact.contractPolicy)) continue;
        }
        if (fact?.testAmendmentApproval && !request.prompt.includes(JSON.stringify(fact.testAmendmentApproval))) continue;
        const parsed = assessmentSchema.parse(JSON.parse(readFileSync(verdictFile, "utf8")));
        const entries = parsed.candidates.filter(candidate => candidate.id === entry.id);
        if (entries.length !== 1) continue;
        const prior = entries[0];
        if (!prior) continue;
        save(entry.id, prior, { callId: response.callId, kind: "legacy-joint-verdict-exact-evidence", reviewSet: revision });
        break;
      }
    }
    if (!existsSync(file)) continue;
    const saved = JSON.parse(readFileSync(file, "utf8")) as { binding: string; candidateId: string; assessment: Entry; assessmentHash: string };
    if (saved.binding !== binding || saved.candidateId !== entry.id || hash(saved.assessment) !== saved.assessmentHash) throw new Error("Cache individual do julgador divergente; original preservado.");
    const validated = assessmentSchema.shape.candidates.element.parse(saved.assessment);
    frozen.set(entry.id, validated);
    store.append("judge.candidate_assessment_reused", { taskId: options.taskId, alias: options.alias, candidateId: entry.id, binding, revisionSet: options.revisionSet }, `reuse-judge:${options.revisionSet}:${options.alias}:${binding}`);
    terminalLog(`Parecer reaproveitado · ${options.identity.modelId} · candidato ${entry.id} · sem nova análise do código deste candidato`, { tone: "cyan" });
  }
  const missingIds = options.evidence.filter(entry => !frozen.has(entry.id)).map(entry => entry.id);
  return {
    missingIds,
    frozen: [...frozen.values()],
    merge(assessment: Assessment, callId: string): Assessment {
      const ids = assessment.candidates.map(entry => entry.id);
      if (new Set(ids).size !== ids.length || ids.some(id => !bindings.has(id)) || missingIds.some(id => !ids.includes(id))) throw new Error("Julgamento incremental incompleto, duplicado ou de candidato desconhecido.");
      for (const entry of assessment.candidates) {
        const original = frozen.get(entry.id);
        if (original && hash(original) !== hash(entry)) throw new Error("Julgador tentou alterar um parecer congelado de candidato inalterado; resposta preservada.");
      }
      const fresh = assessment.candidates.filter(entry => missingIds.includes(entry.id));
      for (const entry of fresh) save(entry.id, entry, { callId, kind: "independent-assessment", reviewSet: options.revisionSet });
      return { ...assessment, candidates: [...frozen.values(), ...fresh] };
    },
  };
}
