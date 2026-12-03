import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { activeStage } from "./stage.js";
import { configSchema } from "./config/schema.js";
import { applicationEnvironment, checked } from "./process.js";
import { prepareDiagnosticA } from "./diagnostic.js";
import { previewBackend, isolatedFirebaseConfig, registerPreview, unregisterPreview, type PreviewCandidate } from "./preview-backends.js";

export function previewEnvironment(env: NodeJS.ProcessEnv, candidate: PreviewCandidate = "B"): NodeJS.ProcessEnv {
  const backend = previewBackend(candidate);
  return { ...env, VITE_USE_FIREBASE_EMULATORS: "true", VITE_FIREBASE_PROJECT_ID: backend.projectId,
    VITE_FIREBASE_API_KEY: "demo-api-key", VITE_FIREBASE_AUTH_DOMAIN: backend.projectId + ".firebaseapp.com", VITE_FIREBASE_APP_ID: "demo-app",
    VITE_AUTH_EMULATOR_PORT: String(backend.ports.auth), VITE_FIRESTORE_EMULATOR_PORT: String(backend.ports.firestore), VITE_FUNCTIONS_EMULATOR_PORT: String(backend.ports.functions) };
}

/** Keep candidate labels outside the reviewed application revisions. */
export function candidatePreviewConfig(root: string, cwd: string, candidate: PreviewCandidate): string {
  const label = candidate === "diagnostic-A" ? "A · diagnóstico" : candidate;
  const directory = path.join(root, ".harness", "preview");
  mkdirSync(directory, { recursive: true });
  const file = path.join(directory, `candidate-${candidate}.config.mts`);
  writeFileSync(file, `import base from ${JSON.stringify(path.join(cwd, "vite.config.ts"))};
export default {
  ...base,
  plugins: [...(base.plugins ?? []), {
    name: "harness-candidate-label",
    enforce: "pre",
    transform(code, id) {
      if (id.split("?")[0].replaceAll("\\\\", "/").endsWith("/src/components/layout/Header.tsx")) {
        return code.replace(">Beta V1</span>", ">${label}</span>");
      }
    },
    transformIndexHtml(html) {
      return html.replace(new RegExp("<title>[^<]*</title>", "i"), "<title>Pulsar · ${label}</title>");
    },
  }],
};
`);
  return file;
}

async function freePort(port: number) {
  await new Promise<void>((resolve, reject) => {
    const server = createServer();
    server.once("error", () => reject(new Error(`Porta ${port} ocupada. Encerre os servidores/emuladores anteriores com Ctrl+C antes de abrir a avaliação A/B.`)));
    server.listen(port, "127.0.0.1", () => server.close(error => error ? reject(error) : resolve()));
  });
}

type Managed = { child: ChildProcess; label: string; ended: boolean; done: Promise<{ label: string; code: number | null; error?: string }> };
export async function previewCandidates(root: string, requestedTaskId?: string) {
  const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
  const { plan, directory } = activeStage(root);
  const eventsFile = path.join(directory, "events.jsonl");
  const compared = existsSync(eventsFile) ? readFileSync(eventsFile, "utf8").split("\n").filter(Boolean).map(line => JSON.parse(line) as { payload?: { taskId?: string } }).reverse().find(event => event.payload?.taskId)?.payload?.taskId : undefined;
  const taskId = requestedTaskId ?? compared ?? plan.tasks[0]?.id;
  if (!plan.tasks.some(task => task.id === taskId)) throw new Error("Tarefa de avaliação desconhecida.");
  const repo = await checked(["git", "rev-parse", "--show-toplevel"], root);
  const relative = path.relative(repo, path.resolve(root, config.project.workspace));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Aplicação fora do monorepo.");
  const apps = (["A", "B"] as const).map(id => ({ id, cwd: path.join(root, ".harness", "worktrees", `${taskId}-${id}`, relative) }));
  await servePreviews(root, taskId ?? "", apps, config.project.nodeVersion);
}

async function servePreviews(root: string, taskId: string, apps: { id: PreviewCandidate; cwd: string }[], nodeVersion: string) {
  for (const app of apps) if (!existsSync(path.join(app.cwd, "package.json"))) throw new Error(`Worktree ${app.id} não encontrada.`);
  for (const app of apps) for (const port of [previewBackend(app.id).frontendPort, ...Object.values(previewBackend(app.id).ports)]) await freePort(port);
  const prepared = [];
  for (const app of apps) {
    const env = previewEnvironment(await applicationEnvironment(app.cwd, nodeVersion), app.id);
    if (!existsSync(path.join(app.cwd, "node_modules")) || !existsSync(path.join(app.cwd, "functions", "node_modules"))) await checked(["yarn", "install", "--frozen-lockfile"], app.cwd, 600_000, env);
    await checked(["yarn", "build:functions"], app.cwd, 120_000, env);
    prepared.push({ ...app, env, backend: previewBackend(app.id), configFile: isolatedFirebaseConfig(root, app.cwd, app.id) });
  }
  const children: Managed[] = [];
  const state = { stopping: false };
  let signalDone: () => void = () => undefined;
  const signalled = new Promise<{ label: string; code: number }>(resolve => { signalDone = () => { state.stopping = true; resolve({ label: "usuário", code: 0 }); }; });
  const isStopping = (): boolean => state.stopping;
  const onSignal = () => signalDone();
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  const start = (label: string, command: string[], cwd: string, env: NodeJS.ProcessEnv) => {
    const executable = command[0];
    if (!executable) throw new Error("Comando de preview vazio.");
    const child = spawn(executable, command.slice(1), { cwd, env, stdio: ["ignore", "inherit", "inherit"], detached: true });
    const managed: Managed = { child, label, ended: false, done: Promise.resolve({ label, code: 0 }) };
    managed.done = new Promise(resolve => {
      child.once("error", error => { managed.ended = true; resolve({ label, code: 1, error: error.message }); });
      child.once("close", code => { managed.ended = true; resolve({ label, code }); });
    });
    children.push(managed);
  };
  const waitFor = async (urls: string[]) => {
    const deadline = Date.now() + 90_000;
    while (!isStopping()) {
      if (children.some(child => child.ended)) throw new Error("Um servidor encerrou antes de ficar pronto. Confira a saída acima.");
      if (Date.now() > deadline) throw new Error("Tempo esgotado aguardando os servidores locais.");
      const ready = await Promise.all(urls.map(async url => {
        try { await fetch(url, { signal: AbortSignal.timeout(1000), redirect: "error" }); return true; }
        catch { return false; }
      }));
      if (ready.every(Boolean)) return;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  };
  try {
    console.log("Iniciando avaliação local com backend isolado por candidato. Não executa modelos.");
    for (const app of prepared) start("emuladores " + app.id, ["yarn", "firebase", "emulators:start", "--config", app.configFile, "--project", app.backend.projectId, "--only", "auth,firestore,functions"], app.cwd, app.env);
    await waitFor(prepared.flatMap(app => [app.backend.authUrl, app.backend.firestoreUrl, app.backend.functionsUrl]));
    if (isStopping()) return;
    for (const app of prepared) start(app.id, ["yarn", "dev", "--config", candidatePreviewConfig(root, app.cwd, app.id), "--host", "127.0.0.1", "--port", String(app.backend.frontendPort), "--strictPort"], app.cwd, app.env);
    await waitFor(prepared.map(app => "http://127.0.0.1:" + String(app.backend.frontendPort)));
    if (isStopping()) return;
    for (const app of prepared) registerPreview(root, app.cwd, taskId, app.id, app.configFile);
    console.log("\n" + prepared.map(app => app.id + ": http://127.0.0.1:" + String(app.backend.frontendPort)).join("\n") + "\n\n👤 Abra as versões e conclua o tutorial. Em outro terminal: yarn harness demo-seed --all-local-users\nCtrl+C encerra somente os servidores desta avaliação.");
    const result = await Promise.race([signalled, ...children.map(child => child.done)]);
    if (!isStopping()) throw new Error(`Servidor ${result.label} encerrou (código ${result.code ?? "desconhecido"}).`);
  } finally {
    for (const app of prepared) unregisterPreview(root, app.id);
    const kill = (child: Managed, signal: NodeJS.Signals) => {
      if (!child.child.pid) return;
      try { process.kill(-child.child.pid, signal); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") console.error(String(error)); }
    };
    for (const child of children) kill(child, "SIGTERM");
    const groupsAlive = () => children.some(child => {
      if (!child.child.pid) return false;
      try { process.kill(-child.child.pid, 0); return true; }
      catch { return false; }
    });
    const deadline = Date.now() + 5000;
    while (groupsAlive() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
    if (groupsAlive()) for (const child of children) kill(child, "SIGKILL");
    await Promise.all(children.map(child => child.done));
    process.removeListener("SIGINT", onSignal);
    process.removeListener("SIGTERM", onSignal);
  }
}

/** Diagnostic copies also receive their own backend instead of sharing a rival's rules. */
export async function previewDiagnosticA(root: string, taskId = "statistics") {
  const cwd = await prepareDiagnosticA(root, taskId);
  await servePreviews(root, taskId, [{ id: "diagnostic-A", cwd }], "22");
}
