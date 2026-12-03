import os from "node:os";
import type { HarnessConfig } from "./config/schema.js";
import { occupiedGatePorts } from "./gate-environment.js";

export type PreflightCheck = { name: string; status: "ok" | "warn" | "fail"; detail: string };
type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<{ status: number; json: () => Promise<unknown> }>;

export type LivePreflightOptions = { aliases: string[]; appCwd: string; requiredUsd?: number; env?: NodeJS.ProcessEnv; fetcher?: Fetcher; load?: () => { load1: number; cpus: number }; ports?: (cwd: string) => Promise<number[]> };

/** Free read-only provider checks: no inference and no tokens. Fails before any reservation when a run could not finish. */
export async function livePreflight(config: HarnessConfig, options: LivePreflightOptions): Promise<PreflightCheck[]> {
  const env = options.env ?? process.env;
  const fetcher: Fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  const required = options.requiredUsd ?? 4;
  const checks: PreflightCheck[] = [];
  const seen = new Set<string>();
  for (const alias of options.aliases) {
    const route = config.models[alias];
    if (!route || seen.has(route.credentialEnv)) continue;
    seen.add(route.credentialEnv);
    const key = env[route.credentialEnv];
    const name = `${route.provider} (${route.credentialEnv})`;
    if (!key) { checks.push({ name, status: "fail", detail: "chave ausente" }); continue; }
    const target = route.provider === "openrouter" ? { url: "https://openrouter.ai/api/v1/key", headers: { Authorization: `Bearer ${key}` } }
      : route.provider === "openai" ? { url: "https://api.openai.com/v1/models", headers: { Authorization: `Bearer ${key}` } }
      : route.provider === "google" ? { url: `https://generativelanguage.googleapis.com/v1beta/models/${route.modelId}`, headers: { "x-goog-api-key": key } } : undefined;
    if (!target) { checks.push({ name, status: "warn", detail: "provedor sem verificação automática" }); continue; }
    try {
      const response = await fetcher(target.url, { headers: target.headers, signal: AbortSignal.timeout(10_000) });
      if (response.status !== 200) { checks.push({ name, status: "fail", detail: `HTTP ${response.status}: chave inválida, expirada ou sem acesso` }); continue; }
      if (route.provider === "openrouter") {
        const data = ((await response.json()) as { data?: { limit_remaining?: number | null } }).data;
        const remaining = data?.limit_remaining;
        if (typeof remaining === "number") checks.push({ name, status: remaining < 1 ? "fail" : remaining < required ? "warn" : "ok", detail: `saldo restante da chave US$ ${remaining.toFixed(2)} (necessário ≈US$ ${required.toFixed(2)})` });
        else checks.push({ name, status: "ok", detail: "chave válida, sem limite configurado" });
      } else checks.push({ name, status: "ok", detail: "chave válida" });
    } catch (error) { checks.push({ name, status: "fail", detail: `sem resposta do provedor: ${error instanceof Error ? error.message : String(error)}` }); }
  }
  const ports = await (options.ports ?? occupiedGatePorts)(options.appCwd);
  checks.push({ name: "portas dos emuladores", status: ports.length ? "fail" : "ok", detail: ports.length ? `ocupadas: ${ports.join(", ")}. Encerre o preview ou o processo que as usa` : "livres" });
  const { load1, cpus } = (options.load ?? (() => ({ load1: os.loadavg()[0] ?? 0, cpus: os.cpus().length })))();
  checks.push({ name: "carga da máquina", status: load1 > cpus * 1.5 ? "warn" : "ok", detail: `carga ${load1.toFixed(1)} em ${cpus} núcleos${load1 > cpus * 1.5 ? "; E2E pode estourar tempo" : ""}` });
  return checks;
}
