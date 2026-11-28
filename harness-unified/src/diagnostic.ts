import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, symlinkSync } from "node:fs";
import path from "node:path";
import { configSchema } from "./config/schema.js";
import { atomicJson } from "./state/store.js";
import { checked, processCommand } from "./process.js";

/** Apply a versioned manual UI bridge in a separate detached worktree only. */
export async function prepareDiagnosticA(root: string, taskId = "statistics") {
  if (taskId !== "statistics") throw new Error("Diagnóstico manual disponível apenas para statistics.");
  const manifestFile = path.join(root, "manual-fixes", "statistics-A-dashboard.json");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as { sourceRevision: string; patchSha256: string; originalModelSha256: string; files: string[] };
  if (!/^[a-f0-9]{40}$/.test(manifest.sourceRevision)) throw new Error("Revisão de origem do diagnóstico inválida.");
  const comparison = JSON.parse(readFileSync(path.join(root, ".harness/runs/3-insights/tasks/statistics/comparison.json"), "utf8")) as { candidates: { id: string; cwd: string; revision: string }[] };
  const original = comparison.candidates.find(candidate => candidate.id === "A");
  if (!original || original.revision !== manifest.sourceRevision) throw new Error("A versão julgada de A mudou; o patch manual precisa de nova revisão.");
  if (await checked(["git", "rev-parse", "HEAD"], original.cwd) !== manifest.sourceRevision || await checked(["git", "status", "--porcelain", "--", "."], original.cwd)) throw new Error("A original foi alterado após julgamento. Preserve as alterações antes do diagnóstico.");
  const archived = path.join(root, "stages", "3-insights", "harness.config.json");
  const config = configSchema.parse(JSON.parse(readFileSync(existsSync(archived) ? archived : path.join(root, "harness.config.json"), "utf8")));
  const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
  const relative = path.relative(repo, path.resolve(root, config.project.workspace));
  if (!relative || relative.startsWith("..") || manifest.files.some(file => !file.startsWith(relative + "/src/"))) throw new Error("Patch manual fora da aplicação autorizada.");
  const patch = readFileSync(path.join(root, "manual-fixes", "statistics-A-dashboard.patch"), "utf8");
  const hash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
  if (hash(patch) !== manifest.patchSha256) throw new Error("Patch de diagnóstico mudou; revise o manifesto antes de aplicar.");
  const modelRelative = "src/features/stats/model.ts";
  if (hash(readFileSync(path.join(original.cwd, modelRelative))) !== manifest.originalModelSha256) throw new Error("As fórmulas de A original mudaram.");
  const tree = path.join(root, ".harness/worktrees/statistics-A-diagnostic");
  if (!existsSync(tree)) await checked(["git", "worktree", "add", "--detach", tree, manifest.sourceRevision], repo);
  if (await checked(["git", "rev-parse", "HEAD"], tree) !== manifest.sourceRevision) throw new Error("A cópia de diagnóstico tem outra revisão. Nada foi sobrescrito.");
  const check = await processCommand(["git", "apply", "--check"], tree, patch);
  if (check.code === 0) {
    const apply = await processCommand(["git", "apply"], tree, patch);
    if (apply.code !== 0) throw new Error(`Falha ao aplicar diagnóstico: ${apply.stderr}`);
  } else {
    const already = await processCommand(["git", "apply", "--reverse", "--check"], tree, patch);
    if (already.code !== 0) throw new Error("A cópia de diagnóstico divergiu do patch. Alterações preservadas; revisão manual necessária.");
  }
  const cwd = path.join(tree, relative);
  if (hash(readFileSync(path.join(cwd, modelRelative))) !== manifest.originalModelSha256) throw new Error("O motor da cópia de diagnóstico foi alterado. O preview manual foi bloqueado.");
  for (const item of ["node_modules", "functions/node_modules"]) {
    const source = path.join(original.cwd, item);
    const target = path.join(cwd, item);
    if (!existsSync(target) && existsSync(source)) { mkdirSync(path.dirname(target), { recursive: true }); symlinkSync(source, target, "dir"); }
  }
  atomicJson(path.join(root, ".harness/diagnostics/statistics-A.json"), { schemaVersion: 1, kind: "manual-diagnostic", sourceRevision: manifest.sourceRevision, patchSha256: manifest.patchSha256, cwd, sourceCandidate: "A", originalJudgmentUnchanged: true });
  return cwd;
}
