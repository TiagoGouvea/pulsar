import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { z } from "zod";

export const eventSchema = z.object({
  schemaVersion: z.literal(1), sequence: z.number().int().positive(),
  eventId: z.string(), operationId: z.string(), at: z.string(), type: z.string(),
  payload: z.record(z.string(), z.unknown()),
});
export type Event = z.infer<typeof eventSchema>;
export function atomicJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  const fd = openSync(temp, "wx", 0o600);
  try { writeFileSync(fd, JSON.stringify(value, null, 2) + "\n"); fsyncSync(fd); }
  finally { closeSync(fd); }
  renameSync(temp, file);
}

/** One writer owns the directory for the lifetime of this store. */
export class EventStore {
  readonly directory: string;
  readonly events: Event[] = [];
  private readonly owner = randomUUID();
  private readonly lockPath: string;
  private closed = false;

  constructor(directory: string) {
    this.directory = path.resolve(directory);
    mkdirSync(this.directory, { recursive: true });
    this.lockPath = path.join(this.directory, "writer.lock");
    this.acquire();
    try { this.recover(); }
    catch (error) { this.close(); throw error; }
  }

  private acquire(): void {
    try {
      const fd = openSync(this.lockPath, "wx", 0o600);
      try { writeFileSync(fd, JSON.stringify({ pid: process.pid, owner: this.owner })); fsyncSync(fd); }
      finally { closeSync(fd); }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const lock = z.object({ pid: z.number().int().positive(), owner: z.string() }).parse(JSON.parse(readFileSync(this.lockPath, "utf8")));
      try { process.kill(lock.pid, 0); }
      catch (probeError) {
        if ((probeError as NodeJS.ErrnoException).code !== "ESRCH") throw probeError;
        const recoveryPath = `${this.lockPath}.recovery`;
        const recovery = openSync(recoveryPath, "wx", 0o600);
        try {
          const current = JSON.parse(readFileSync(this.lockPath, "utf8")) as { owner: string };
          if (current.owner !== lock.owner) throw new Error("O gravador mudou durante a recuperação.");
          unlinkSync(this.lockPath);
          this.acquire();
        } finally { closeSync(recovery); unlinkSync(recoveryPath); }
        return;
      }
      throw new Error("Outro gravador está ativo nesta execução.");
    }
  }

  private recover(): void {
    const file = path.join(this.directory, "events.jsonl");
    if (!existsSync(file)) return;
    const raw = readFileSync(file, "utf8");
    const end = raw.lastIndexOf("\n") + 1;
    const tail = raw.slice(end);
    const lines = raw.slice(0, end).split("\n").filter(Boolean);
    const operations = new Set<string>();
    for (const line of lines) {
      const event = eventSchema.parse(JSON.parse(line));
      if (event.sequence !== this.events.length + 1 || operations.has(event.operationId)) throw new Error("Histórico inconsistente. Preserve events.jsonl para inspeção.");
      operations.add(event.operationId);
      this.events.push(event);
    }
    if (tail) {
      writeFileSync(path.join(this.directory, `incomplete-${randomUUID()}.txt`), tail, { mode: 0o600 });
      const fd = openSync(file, "w", 0o600);
      try { writeFileSync(fd, raw.slice(0, end)); fsyncSync(fd); }
      finally { closeSync(fd); }
      this.append("history.tail_recovered", { discardedBytes: Buffer.byteLength(tail) });
    }
  }

  append(type: string, payload: Record<string, unknown>, operationId: string = randomUUID()): Event {
    if (this.closed) throw new Error("Gravador encerrado.");
    const existing = this.events.find(event => event.operationId === operationId);
    if (existing) {
      if (existing.type !== type || JSON.stringify(existing.payload) !== JSON.stringify(payload)) throw new Error("ID de operação reutilizado com outro conteúdo.");
      return existing;
    }
    const event = eventSchema.parse({ schemaVersion: 1, sequence: this.events.length + 1, eventId: randomUUID(), operationId, at: new Date().toISOString(), type, payload });
    const fd = openSync(path.join(this.directory, "events.jsonl"), "a", 0o600);
    try {
      const data = Buffer.from(JSON.stringify(event) + "\n");
      let offset = 0;
      while (offset < data.length) offset += writeSync(fd, data, offset);
      fsyncSync(fd);
    } finally { closeSync(fd); }
    this.events.push(event);
    return event;
  }

  snapshot(value: unknown): void {
    atomicJson(path.join(this.directory, "state.json"), { schemaVersion: 1, lastSequence: this.events.length, value });
  }

  close(): void {
    if (this.closed) return;
    const lock = JSON.parse(readFileSync(this.lockPath, "utf8")) as { owner: string };
    if (lock.owner !== this.owner) throw new Error("Trava pertence a outro gravador.");
    unlinkSync(this.lockPath);
    this.closed = true;
  }
}
