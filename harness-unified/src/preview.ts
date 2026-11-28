import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { activeStage } from "./stage.js";
import { configSchema } from "./config/schema.js";
import { applicationEnvironment, checked } from "./process.js";
import { prepareDiagnosticA } from "./diagnostic.js";
import { AUTH_EMULATOR, DEMO_PROJECT, FIRESTORE_EMULATOR } from "./emulator-demo.js";

export function previewEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return { ...env, VITE_USE_FIREBASE_EMULATORS: "true", VITE_FIREBASE_PROJECT_ID: DEMO_PROJECT,
    VITE_FIREBASE_API_KEY: "demo-api-key", VITE_FIREBASE_AUTH_DOMAIN: `${DEMO_PROJECT}.firebaseapp.com`, VITE_FIREBASE_APP_ID: "demo-app",
    VITE_AUTH_EMULATOR_PORT: "9124", VITE_FIRESTORE_EMULATOR_PORT: "8123", VITE_FUNCTIONS_EMULATOR_PORT: "5123" };
}

/** Keep candidate labels outside the reviewed application revisions. */
export function candidatePreviewConfig(root: string, cwd: string, candidate: "A" | "B"): string {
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
        return code.replace(">Beta V1</span>", ">${candidate}</span>");
      }
    },
    transformIndexHtml(html) {
      return html.replace(new RegExp("<title>[^<]*</title>", "i"), "<title>Pulsar · ${candidate}</title>");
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
  const apps = ["A", "B"].map(id => ({ id, cwd: path.join(root, ".harness", "worktrees", `${taskId}-${id}`, relative), port: id === "A" ? 3124 : 3123 }));
  for (const app of apps) if (!existsSync(path.join(app.cwd, "package.json"))) throw new Error(`Worktree ${app.id} não encontrada. A avaliação usa candidatos já preparados pelo harness.`);
  for (const port of [3124, 3123, 4423, 4523, 5123, 9124, 8123, 9123, 9323, 9523]) await freePort(port);
  const first = apps[0];
  const second = apps[1];
  if (!first || !second) throw new Error("Candidatos A/B ausentes.");
  const envA = previewEnvironment(await applicationEnvironment(first.cwd, config.project.nodeVersion));
  const envB = previewEnvironment(await applicationEnvironment(second.cwd, config.project.nodeVersion));
  for (const [app, env] of [[first, envA], [second, envB]] as const) {
    if (!existsSync(path.join(app.cwd, "node_modules")) || !existsSync(path.join(app.cwd, "functions", "node_modules"))) await checked(["yarn", "install", "--frozen-lockfile"], app.cwd, 600_000, env);
  }
  await checked(["yarn", "build:functions"], second.cwd, 120_000, envB);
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
    console.log("Iniciando avaliação A/B local. Não executa modelos nem altera arquivos fonte dos candidatos.");
    start("emuladores", ["yarn", "firebase", "emulators:start", "--config", "firebase.test.json", "--project", DEMO_PROJECT, "--only", "auth,firestore,functions"], second.cwd, envB);
    await waitFor([AUTH_EMULATOR, FIRESTORE_EMULATOR, "http://127.0.0.1:5123"]);
    if (isStopping()) return;
    start("A", ["yarn", "dev", "--config", candidatePreviewConfig(root, first.cwd, "A"), "--host", "127.0.0.1", "--port", "3124", "--strictPort"], first.cwd, envA);
    start("B", ["yarn", "dev", "--config", candidatePreviewConfig(root, second.cwd, "B"), "--host", "127.0.0.1", "--port", "3123", "--strictPort"], second.cwd, envB);
    await waitFor(["http://127.0.0.1:3124", "http://127.0.0.1:3123"]);
    if (isStopping()) return;
    console.log("\nA: http://127.0.0.1:3124\nB: http://127.0.0.1:3123\nAbra as duas versões em janela anônima e conclua o tutorial em cada uma.\nDepois, em outro terminal: yarn harness demo-seed --all-local-users\nCtrl+C encerra os servidores desta avaliação.");
    const result = await Promise.race([signalled, ...children.map(child => child.done)]);
    if (!isStopping()) throw new Error(`Servidor ${result.label} encerrou (código ${result.code ?? "desconhecido"}).`);
  } finally {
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

/** Serve only the manual A copy; leave the operator's original preview running. */
export async function previewDiagnosticA(root: string, taskId = "statistics") {
  await freePort(3125);
  try {
    await Promise.all([AUTH_EMULATOR, FIRESTORE_EMULATOR].map(url => fetch(url, { signal: AbortSignal.timeout(2000), redirect: "error" })));
  } catch {
    throw new Error("Inicie yarn harness preview em outro terminal para disponibilizar os emuladores e a versão B.");
  }
  const cwd = await prepareDiagnosticA(root, taskId);
  const env = previewEnvironment(await applicationEnvironment(cwd, "22"));
  const child = spawn("yarn", ["dev", "--host", "127.0.0.1", "--port", "3125", "--strictPort"], { cwd, env, stdio: ["ignore", "inherit", "inherit"], detached: true });
  const diagnosticState = { stopping: false };
  const wasStopped = (): boolean => diagnosticState.stopping;
  let force: NodeJS.Timeout | undefined;
  const stop = () => {
    diagnosticState.stopping = true;
    if (child.exitCode !== null || child.signalCode !== null) return;
    if (child.pid) {
      try { process.kill(-child.pid, "SIGTERM"); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") console.error(String(error)); }
      if (!force) force = setTimeout(() => {
        if (!child.pid) return;
        try { process.kill(-child.pid, "SIGKILL"); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") console.error(String(error)); }
      }, 5000);
    }
  };
  const done = new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  console.log("A diagnóstico manual: http://127.0.0.1:3125\nB original: http://127.0.0.1:3123\nA original permanece em 3124. Conclua o tutorial na cópia e repita demo-seed. Não altera gates, julgamentos ou contadores de correção.");
  try {
    const code = await done;
    if (!wasStopped() && code !== 0) throw new Error(`Preview de diagnóstico encerrou com código ${code ?? "desconhecido"}.`);
  } finally {
    stop();
    if (force) clearTimeout(force);
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}
