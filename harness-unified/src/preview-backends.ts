import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { atomicJson } from "./state/store.js";

export const previewCandidates = ["A", "B", "diagnostic-A"] as const;
export type PreviewCandidate = typeof previewCandidates[number];
const basePorts = { hub: 4423, logging: 4523, functions: 5123, auth: 9124, firestore: 8123, websocket: 9123, eventarc: 9323, tasks: 9523 };
export function previewBackend(candidate: PreviewCandidate) {
  const offset = candidate === "B" ? 0 : candidate === "A" ? 10000 : 20000;
  const ports = Object.fromEntries(Object.entries(basePorts).map(([key, port]) => [key, port + offset])) as typeof basePorts;
  const projectId = candidate === "B" ? "demo-pulsar-codex" : candidate === "A" ? "demo-pulsar-codex-a" : "demo-pulsar-codex-diagnostic-a";
  return { candidate, projectId, ports, frontendPort: candidate === "B" ? 3123 : candidate === "A" ? 3124 : 3125,
    authUrl: "http://127.0.0.1:" + String(ports.auth), firestoreUrl: "http://127.0.0.1:" + String(ports.firestore), functionsUrl: "http://127.0.0.1:" + String(ports.functions) };
}
export type PreviewBackend = ReturnType<typeof previewBackend>;
type FirebaseConfig = { functions?: { source: string } | { source: string }[]; firestore: { rules: string; indexes?: string }; emulators?: Record<string, unknown> };

/** Every generated path resolves to this candidate, never another worktree. */
export function isolatedFirebaseConfig(root: string, cwd: string, candidate: PreviewCandidate) {
  const target = previewBackend(candidate);
  const config = JSON.parse(readFileSync(path.join(cwd, "firebase.test.json"), "utf8")) as FirebaseConfig;
  const file = path.join(root, ".harness", "firebase-preview-" + candidate + ".json");
  const relative = (source: string) => {
    const resolved = path.resolve(cwd, source);
    if (!resolved.startsWith(path.resolve(cwd) + path.sep)) throw new Error("Fonte de backend fora da aplicação do candidato; preview bloqueado.");
    return path.relative(path.dirname(file), resolved);
  };
  config.firestore.rules = relative(config.firestore.rules);
  if (config.firestore.indexes) config.firestore.indexes = relative(config.firestore.indexes);
  if (config.functions) {
    const sources = Array.isArray(config.functions) ? config.functions : [config.functions];
    for (const source of sources) source.source = relative(source.source);
  }
  config.emulators = { ...config.emulators, ...Object.fromEntries(Object.entries(target.ports).filter(([key]) => key !== "websocket").map(([key, port]) => [key, { host: "127.0.0.1", port }])),
    firestore: { host: "127.0.0.1", port: target.ports.firestore, websocketPort: target.ports.websocket }, ui: { enabled: false }, singleProjectMode: true };
  atomicJson(file, config);
  return file;
}

const manifestFile = (root: string, candidate: PreviewCandidate) => path.join(root, ".harness/preview", "active-" + candidate + ".json");
export function registerPreview(root: string, cwd: string, taskId: string, candidate: PreviewCandidate, configFile: string) {
  const config = JSON.parse(readFileSync(configFile, "utf8")) as FirebaseConfig;
  const rules = path.resolve(path.dirname(configFile), config.firestore.rules);
  const manifest = { schemaVersion: 1, taskId, cwd, pid: process.pid, backend: previewBackend(candidate), rules, rulesSha256: createHash("sha256").update(readFileSync(rules)).digest("hex") };
  atomicJson(manifestFile(root, candidate), manifest);
}
export function unregisterPreview(root: string, candidate: PreviewCandidate) {
  const file = manifestFile(root, candidate);
  if (existsSync(file) && (JSON.parse(readFileSync(file, "utf8")) as { pid: number }).pid === process.pid) unlinkSync(file);
}
export function activePreviewBackends(root: string): PreviewBackend[] {
  const backends: PreviewBackend[] = [];
  for (const candidate of previewCandidates) {
    const file = manifestFile(root, candidate);
    if (!existsSync(file)) continue;
    const saved = JSON.parse(readFileSync(file, "utf8")) as { pid: unknown; backend: PreviewBackend };
    if (typeof saved.pid !== "number" || !Number.isInteger(saved.pid) || saved.pid < 1) throw new Error("Manifesto de preview inválido; reabra o preview.");
    try { process.kill(saved.pid, 0); } catch { continue; }
    const expected = previewBackend(candidate);
    if (JSON.stringify(saved.backend) !== JSON.stringify(expected)) throw new Error("Destino do preview divergiu; reabra o preview antes do seed.");
    backends.push(expected);
  }
  if (!backends.length) throw new Error("Nenhum preview isolado ativo. Reabra yarn harness preview <tarefa> antes do seed.");
  return backends;
}
