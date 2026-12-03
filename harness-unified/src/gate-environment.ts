import { createServer } from "node:net";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** Inspect local test configuration without changing ports or stopping processes. */
export function configuredGatePorts(cwd: string): number[] {
  const ports = new Set<number>();
  const add = (value: unknown) => { if (typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 65535) ports.add(value); };
  const file = path.join(cwd, "firebase.test.json");
  if (!existsSync(file)) return [];
  const config = JSON.parse(readFileSync(file, "utf8")) as { emulators?: Record<string, unknown> };
  for (const value of Object.values(config.emulators ?? {})) {
    if (!value || typeof value !== "object") continue;
    const entry = value as { port?: unknown; websocketPort?: unknown };
    add(entry.port); add(entry.websocketPort);
  }
  const packageFile = path.join(cwd, "package.json");
  if (existsSync(packageFile)) {
    const pkg = JSON.parse(readFileSync(packageFile, "utf8")) as { scripts?: Record<string, string> };
    const match = /\bE2E_PORT=(\d+)/.exec(pkg.scripts?.["test:e2e:emulators"] ?? "");
    if (match?.[1]) add(Number(match[1]));
  }
  return [...ports].sort((a, b) => a - b);
}

async function occupied(port: number, host: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") resolve(true);
      else if (["EAFNOSUPPORT", "EADDRNOTAVAIL"].includes(error.code ?? "")) resolve(false);
      else reject(error);
    });
    server.listen({ port, host, ipv6Only: host === "::1" }, () => server.close(error => error ? reject(error) : resolve(false)));
  });
}

export async function occupiedGatePorts(cwd: string): Promise<number[]> {
  const ports = configuredGatePorts(cwd);
  const results = await Promise.all(ports.map(async port => ({ port, used: (await Promise.all([occupied(port, "127.0.0.1"), occupied(port, "::1")])).some(Boolean) })));
  return results.filter(result => result.used).map(result => result.port);
}

/** A startup collision is infrastructure, not a failed application assertion. */
export function gatePortFailure(gate: { code: number | null; timedOut: boolean; stdout: string; stderr: string }): number[] | undefined {
  if (gate.code === 0 && !gate.timedOut) return undefined;
  const text = `${gate.stdout}\n${gate.stderr}`.replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), "");
  if (!/Could not start.*(?:emulator|hub).*port taken|(?:EADDRINUSE|address already in use).*\b(?:127\.0\.0\.1|localhost|::1)\b/i.test(text)) return undefined;
  const ports = new Set<number>();
  for (const match of text.matchAll(/\bPort\s+(\d+)\s+is not open on localhost|(?:127\.0\.0\.1|localhost|::1):(\d+)/gi)) {
    const port = Number(match[1] ?? match[2]);
    if (port > 0 && port <= 65535) ports.add(port);
  }
  return [...ports].sort((a, b) => a - b);
}
