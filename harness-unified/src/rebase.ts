import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { configSchema } from "./config/schema.js";
import { applicationEnvironment, checked, processCommand } from "./process.js";
import { e2eEnvironment } from "./e2e-profile.js";
import { activeStage } from "./stage.js";
import { atomicJson, EventStore } from "./state/store.js";
import { terminalLog, terminalResult } from "./terminal.js";

export type RebaseRecord = {
  schemaVersion: 1; at: string; taskId: string; candidateId: string; fromBase: string; toBase: string; fromRevision: string; toRevision: string;
  tree: string; cwd: string; gatesPassed: boolean; gates: { command: string; passed: boolean; durationMs: number }[];
};

export function latestRebase(taskDirectory: string, candidateId: string): RebaseRecord | undefined {
  const directory = path.join(taskDirectory, "rebases");
  if (!existsSync(directory)) return undefined;
  const records = readdirSync(directory).filter(file => file.startsWith(`${candidateId}-`) && file.endsWith(".json")).map(file => JSON.parse(readFileSync(path.join(directory, file), "utf8")) as RebaseRecord);
  return records.sort((a, b) => a.at.localeCompare(b.at)).at(-1);
}

/** Replay a gate-approved candidate on the current application code in a fresh worktree and rerun every gate. No model is called. */
export type RebaseHooks = { environment?: ((cwd: string, version?: string) => Promise<NodeJS.ProcessEnv>) | undefined; install?: ((cwd: string, env: NodeJS.ProcessEnv) => Promise<void>) | undefined; gate?: typeof processCommand | undefined };

export async function rebaseCandidate(root: string, taskId: string, candidateId: string, hooks: RebaseHooks = {}) {
  if (!/^[\w-]+$/.test(taskId) || !/^[A-Z]$/.test(candidateId)) throw new Error("Use yarn harness rebase <taskId> <A|B>.");
  const { plan, directory } = activeStage(root);
  if (!plan.tasks.some(task => task.id === taskId)) throw new Error("Tarefa desconhecida na etapa ativa.");
  const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
  const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
  const relative = path.relative(repo, path.resolve(root, config.project.workspace));
  const store = new EventStore(directory);
  let tree = "";
  try {
    if (store.events.some(event => event.type === "task.accepted" && event.payload.taskId === taskId)) throw new Error("Tarefa já aceita; não há o que rebasear.");
    const taskDirectory = path.join(store.directory, "tasks", taskId);
    const read = <T>(file: string) => JSON.parse(readFileSync(path.join(taskDirectory, file), "utf8")) as T;
    const manifest = read<{ base: string; branch: string }>("manifest.json");
    const candidate = read<{ revision: string; gatesPassed: boolean }>(`${candidateId}/candidate.json`);
    if (!candidate.gatesPassed) throw new Error("O candidato não passou nos gates; rebase não resolve isso.");
    if (await checked(["git", "branch", "--show-current"], repo) !== manifest.branch) throw new Error("Branch mudou desde a execução da tarefa.");
    const head = await checked(["git", "rev-parse", "HEAD"], repo);
    if (await checked(["git", "rev-parse", `${manifest.base}:${relative}`], repo) === await checked(["git", "rev-parse", `HEAD:${relative}`], repo)) throw new Error("A aplicação não mudou desde a base da tarefa; use accept direto.");
    tree = path.join(root, ".harness/worktrees", `${taskId}-${candidateId}-rebased-${head.slice(0, 7)}`);
    if (existsSync(tree)) throw new Error(`Já existe ${path.relative(root, tree)}; remova-a ou use o resultado registrado.`);
    const diff = await processCommand(["git", "diff", "--binary", "--no-ext-diff", "--no-textconv", manifest.base, candidate.revision, "--", relative], repo);
    if (diff.code !== 0 || !diff.stdout) throw new Error(`Não foi possível ler o diff do candidato: ${diff.stderr}`);
    await checked(["git", "worktree", "add", "--detach", tree, head], repo);
    for (const command of [["git", "apply", "--check", "--index"], ["git", "apply", "--index"]]) {
      const result = await processCommand(command, tree, diff.stdout);
      if (result.code !== 0) {
        await processCommand(["git", "worktree", "remove", "--force", tree], repo);
        throw new Error(`Conflito ao replicar o candidato sobre o código atual; nada foi integrado. Decisão sua: ${result.stderr.trim().slice(0, 600)}`);
      }
    }
    await checked(["git", "-c", "user.name=harness-unified", "-c", "user.email=harness@localhost", "commit", "-m", `rebase(${taskId}): ${candidateId} onto ${head.slice(0, 7)}`], tree);
    const toRevision = await checked(["git", "rev-parse", "HEAD"], tree);
    const cwd = path.join(tree, relative);
    const env = await (hooks.environment ?? applicationEnvironment)(cwd, config.project.nodeVersion);
    terminalLog(`Rebase · ${taskId} · candidato ${candidateId} · instalando dependências`, { tone: "cyan" });
    if (hooks.install) await hooks.install(cwd, env);
    else await checked(["yarn", "install", "--frozen-lockfile"], cwd, 600_000, env);
    const steps = [...(config.contractGates ?? []).filter(gate => gate.tasks.includes(taskId)).map(gate => ({ command: `contract:${gate.id}`, args: gate.command })), ...["typecheck", "lint", "test", "build", "test:e2e:emulators"].map(command => ({ command, args: ["yarn", command] }))];
    const gates: RebaseRecord["gates"] = [];
    for (const step of steps) {
      terminalLog(`Rebase · ${taskId} · candidato ${candidateId} · gate ${step.command}`, { tone: "cyan" });
      const start = performance.now();
      const result = await (hooks.gate ?? processCommand)(step.args, cwd, "", undefined, step.command === "test:e2e:emulators" ? e2eEnvironment(config.e2e, taskId, env) : env);
      const passed = result.code === 0 && !result.timedOut;
      gates.push({ command: step.command, passed, durationMs: performance.now() - start });
      terminalLog(`${passed ? "✓ APROVADO" : "✗ REPROVADO"} · rebase ${candidateId} · ${step.command}${passed ? "" : `\n${(result.stderr || result.stdout).slice(-1500)}`}`, { tone: passed ? "green" : "red" });
      if (!passed) break;
    }
    const gatesPassed = gates.length === steps.length && gates.every(gate => gate.passed);
    const record: RebaseRecord = { schemaVersion: 1, at: new Date().toISOString(), taskId, candidateId, fromBase: manifest.base, toBase: head, fromRevision: candidate.revision, toRevision, tree, cwd, gatesPassed, gates };
    mkdirSync(path.join(taskDirectory, "rebases"), { recursive: true });
    atomicJson(path.join(taskDirectory, "rebases", `${candidateId}-${toRevision.slice(0, 8)}.json`), record);
    store.append("candidate.rebased", { taskId, candidateId, fromBase: manifest.base, toBase: head, fromRevision: candidate.revision, toRevision, gatesPassed, modelCalls: 0 });
    terminalResult(gatesPassed ? `Rebase concluído e validado (${toRevision.slice(0, 8)}). Nenhum modelo foi chamado.\n\n👤 Para integrar: yarn harness accept ${taskId} ${candidateId} --rebased` : `Rebase aplicado sem conflito, mas os gates reprovaram. Nada foi integrado e nenhum modelo foi chamado. Detalhes em ${path.relative(root, path.join(taskDirectory, "rebases"))}.`);
  } finally { store.close(); }
}
