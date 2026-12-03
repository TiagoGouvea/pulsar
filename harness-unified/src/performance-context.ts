import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { arch, availableParallelism, platform, totalmem } from "node:os";
import path from "node:path";
import { performanceHash } from "./request-performance.js";

function git(cwd: string, args: string[]): string | null {
  try { return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000, maxBuffer: 16 * 1024 * 1024 }).trimEnd(); }
  catch { return null; }
}
function version(root: string, name: string): string | null {
  try { return (JSON.parse(readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8")) as { version: string }).version; }
  catch { return null; }
}
function source(cwd: string) {
  const diff = git(cwd, ["diff", "HEAD", "--no-ext-diff", "--no-textconv", "--", "."]);
  const status = git(cwd, ["status", "--porcelain", "--untracked-files=all", "--", "."]);
  return { revision: git(cwd, ["rev-parse", "HEAD"]), dirty: status === null ? null : status.length > 0,
    trackedDiffHash: diff === null ? null : performanceHash(diff), statusHash: status === null ? null : performanceHash(status) };
}

/** Reproducibility metadata; no environment dump, prompts or Git diffs are written. */
export function performanceContext(cwd: string, taskId: string, prompt: string, environment: NodeJS.ProcessEnv = process.env) {
  const collectionStart = performance.now();
  const root = path.resolve(import.meta.dirname, "..");
  let taskHash: string | null = null;
  try {
    const plan = JSON.parse(readFileSync(path.join(root, "plan.json"), "utf8")) as { tasks: { id: string }[] };
    const task = plan.tasks.find(item => item.id === taskId);
    if (task) taskHash = performanceHash(task);
  } catch { /* A standalone worker may have no plan. */ }
  let applicationNodeVersion: string | null = null;
  if (environment.NODE) {
    try { applicationNodeVersion = execFileSync(environment.NODE, ["--version"], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim(); }
    catch { /* Unknown is distinct from the harness Node version. */ }
  }
  return { schemaVersion: 1, promptHash: performanceHash(prompt), taskHash, application: source(cwd), harness: source(root),
    runtime: { node: process.version, applicationNodeVersion, platform: platform(), arch: arch(), availableParallelism: availableParallelism(), totalMemoryBytes: totalmem(),
      sdk: { piAi: version(root, "@earendil-works/pi-ai"), piCodingAgent: version(root, "@earendil-works/pi-coding-agent") } },
    concurrency: { harnessCandidates: "sequential", externalWorkload: "unknown", playwrightWorkersConfigured: environment.PLAYWRIGHT_WORKERS ?? null,
      vitestMaxWorkersConfigured: environment.VITEST_MAX_THREADS ?? null },
    collectionDurationMs: performance.now() - collectionStart,
    limitations: ["Tracked diffs and status are hashed; untracked file contents are not fingerprinted.", "External load and provider-internal retries are not observable from local timings."],
  };
}
