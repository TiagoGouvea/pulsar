import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { configSchema } from "./config/schema.js";
import { activeStage } from "./stage.js";
import { checked, processCommand } from "./process.js";
import { atomicJson, EventStore } from "./state/store.js";
import { snapshotTestEvidence, weakenedTests } from "./test-protection.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const reviewSchema = z.object({ taskId: z.string(), candidateId: z.string(), baselineSha256: z.string(), revision: z.string(), actor: z.literal("human"), files: z.record(z.string(), z.string()), removedFiles: z.array(z.string()).default([]) });

/** Only an explicit operator approval for these exact file bytes may amend a baseline. */
export function approvedTestBaseline(baseline: Awaited<ReturnType<typeof snapshotTestEvidence>>, current: Awaited<ReturnType<typeof snapshotTestEvidence>>, repo: string, reviewFile: string, taskId: string, candidateId: string) {
  if (!existsSync(reviewFile)) return baseline;
  const review = reviewSchema.parse(JSON.parse(readFileSync(reviewFile, "utf8")));
  if (review.taskId !== taskId || review.candidateId !== candidateId || review.baselineSha256 !== sha(JSON.stringify(baseline))) return baseline;
  const result: typeof baseline = Object.fromEntries(Object.entries(baseline).filter(([file]) => !(review.removedFiles.includes(file) && !existsSync(path.resolve(repo, file)))));
  for (const [file, digest] of Object.entries(review.files)) {
    const resolved = path.resolve(repo, file);
    if (!resolved.startsWith(repo + path.sep) || !existsSync(resolved)) continue;
    const evidence = current[file];
    if (evidence && baseline[file] && evidence.disabledTests <= baseline[file].disabledTests && sha(readFileSync(resolved, "utf8")) === digest) result[file] = evidence;
  }
  return result;
}

export async function approveTestAmendments(root: string, taskId: string, candidateId: string, revision: string) {
  if (!/^[\w-]+$/.test(taskId) || !/^[A-Z]$/.test(candidateId) || !/^[a-f0-9]{40}$/.test(revision)) throw new Error("Use approve-tests <taskId> <A|B> <revisão Git completa revisada>.");
  const { plan, directory } = activeStage(root);
  if (!plan.tasks.some(task => task.id === taskId)) throw new Error("Tarefa desconhecida na etapa ativa.");
  const store = new EventStore(directory);
  try {
    const pending = store.events.filter(e => e.type === "human_revision.started" && e.payload.taskId === taskId).at(-1);
    if (store.events.some(event => event.type === "task.accepted" && event.payload.taskId === taskId)) throw new Error("Tarefa já aceita; aprovação não pode alterar a entrega encerrada.");
    const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
    const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
    const relative = path.relative(repo, path.resolve(root, config.project.workspace));
    const tree = path.join(root, ".harness/worktrees", `${taskId}-${candidateId}`);
    const cwd = path.join(tree, relative);
    const started = store.events.find(e => e.type === "run.started");
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative) || await checked(["git", "branch", "--show-current"], root) !== started?.payload.branch) throw new Error("Aplicação ou branch divergiu da execução.");
    if (await checked(["git", "rev-parse", "HEAD"], tree) !== revision || await checked(["git", "status", "--porcelain"], tree)) throw new Error("Revise o diff e informe a revisão atual exata de uma worktree sem alterações locais.");
    const dir = path.join(store.directory, "tasks", taskId, candidateId);
    const candidate = JSON.parse(readFileSync(path.join(dir, "candidate.json"), "utf8")) as { revision: string; cwd: string };
    if (candidate.revision !== revision || candidate.cwd !== cwd) throw new Error("Candidato divergiu da revisão registrada.");
    const humanPending = pending && pending.payload.candidateId === candidateId && !store.events.some(event => event.type === "human_revision.completed" && event.payload.requestId === pending.payload.requestId);
    const initialPending = !pending && store.events.some(event => event.type === "call.started" && event.payload.taskId === taskId && event.payload.role === "implementer" && event.payload.cwd === cwd);
    const manualPending = store.events.filter(event => ["human_revision.validated", "human_revision.manual_prepared"].includes(event.type) && event.payload.taskId === taskId && event.payload.revision === revision).map(event => {
      const requestFile = path.join(store.directory, "tasks", taskId, "human-revisions", String(event.payload.requestId), "request.json");
      if (!existsSync(requestFile)) return undefined;
      const request = z.object({ id: z.string(), mode: z.string(), candidateId: z.string(), manualRevision: z.string().optional() }).parse(JSON.parse(readFileSync(requestFile, "utf8")));
      return request.mode === "manual" && request.candidateId === candidateId && request.manualRevision === revision ? request : undefined;
    }).find(request => request !== undefined);
    if (!humanPending && !initialPending && !manualPending) throw new Error("É necessária uma implementação ou revisão humana pendente deste candidato.");
    const baseline = JSON.parse(readFileSync(path.join(dir, "repair-test-baseline.json"), "utf8")) as Awaited<ReturnType<typeof snapshotTestEvidence>>;
    const current = await snapshotTestEvidence(cwd);
    const files: Record<string, string> = {};
    const removedFiles: string[] = [];
    const taskBase = (JSON.parse(readFileSync(path.join(store.directory, "tasks", taskId, "manifest.json"), "utf8")) as { base: string }).base;
    for (const [file, before] of Object.entries(baseline)) {
      const after = current[file];
      if (after && after.disabledTests <= before.disabledTests) {
        if (weakenedTests({ [file]: before }, { [file]: after }).length) files[file] = sha(readFileSync(path.join(tree, file), "utf8"));
        continue;
      }
      const createdByCandidate = !after && (await processCommand(["git", "cat-file", "-e", `${taskBase}:${file}`], tree)).code !== 0;
      if (!createdByCandidate) throw new Error("Aprovação não permite remover arquivos de teste da base aceita ou adicionar skip/todo/only.");
      removedFiles.push(file);
    }
    if (!Object.keys(files).length && !removedFiles.length) throw new Error("Não há alterações de assertions pendentes de aprovação.");
    const review = { taskId, candidateId, revision, actor: "human" as const, baselineSha256: sha(JSON.stringify(baseline)), files, removedFiles };
    atomicJson(path.join(dir, "test-amendment-approval.json"), review);
    store.append("human_revision.test_amendments_approved", { ...review, requestId: manualPending?.id ?? pending?.payload.requestId ?? `task:${taskId}` }, `test-amendments:${taskId}:${candidateId}:${revision}`);
    console.log(`Alterações de ${Object.keys(files).length} arquivo(s) de teste aprovadas pelo operador para a revisão ${revision.slice(0, 8)}. Baseline original preservado; gates e julgamentos continuam obrigatórios.\n\n👤 Execute yarn harness ${manualPending ? `review ${taskId} ${candidateId} --gates-only` : humanPending ? `revise ${taskId} ${candidateId}` : `resume ${taskId} --gates-only`}.`);
  } finally { store.close(); }
}
