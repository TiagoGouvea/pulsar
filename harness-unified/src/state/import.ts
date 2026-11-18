import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { EventStore, atomicJson } from "./store.js";

const mirrorSchema = z.object({
  runId: z.string(),
  exportedAt: z.string(),
  run: z.record(z.string(), z.unknown()),
  tasks: z.array(z.record(z.string(), z.unknown())),
  milestones: z.array(z.record(z.string(), z.unknown())),
  approvals: z.array(z.record(z.string(), z.unknown())),
  providerCalls: z.array(z.record(z.string(), z.unknown())),
  ledgerEntries: z.array(z.record(z.string(), z.unknown())),
  costReservations: z.array(z.record(z.string(), z.unknown())),
}).loose();

export function importMirror(store: EventStore, source: string) {
  const raw = readFileSync(source, "utf8");
  const mirror = mirrorSchema.parse(JSON.parse(raw));
  const sha256 = createHash("sha256").update(raw).digest("hex");
  const previous = store.events.find(event => event.type === "history.imported");
  if (previous && previous.payload.sha256 !== sha256) throw new Error("Esta execução já herdou outro snapshot.");
  const file = path.join(store.directory, "inherited.json");
  atomicJson(file, { source: path.resolve(source), sha256, importedAs: "historical", mirror });
  store.append("history.imported", {
    sourceRunId: mirror.runId, sha256, sourceExportedAt: mirror.exportedAt,
    tasks: mirror.tasks.length, approvals: mirror.approvals.length,
    calls: mirror.providerCalls.length, reservations: mirror.costReservations.length,
  }, `import:${sha256}`);
  return { sha256, tasks: mirror.tasks.length, approvals: mirror.approvals.length };
}
