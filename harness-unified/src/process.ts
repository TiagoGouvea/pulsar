import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export async function processCommand(command: string[], cwd: string, input = "", timeoutMs = 1_200_000, env: NodeJS.ProcessEnv = process.env, onStdout?: (chunk: string) => void, extendTimeout?: () => number | undefined) {
  const executable = command[0];
  if (!executable) throw new Error("Comando vazio.");
  return new Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>((resolve, reject) => {
    const child = spawn(executable, command.slice(1), { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let forceTimer: NodeJS.Timeout | undefined;
    const kill = (signal: NodeJS.Signals) => {
      if (child.pid) {
        try { process.kill(-child.pid, signal); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") reject(error instanceof Error ? error : new Error(String(error))); }
      }
    };
    const onDeadline = () => {
      const extraMs = extendTimeout?.();
      if (extraMs && extraMs > 0) { timer = setTimeout(onDeadline, extraMs); return; }
      timedOut = true;
      kill("SIGTERM");
      forceTimer = setTimeout(() => kill("SIGKILL"), 3000);
    };
    let timer = setTimeout(onDeadline, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (data: string) => { stdout += data; onStdout?.(data); });
    child.stderr.setEncoding("utf8").on("data", (data: string) => { stderr += data; });
    child.on("error", error => { clearTimeout(timer); reject(error); });
    child.stdin.on("error", error => { if ((error as NodeJS.ErrnoException).code !== "EPIPE") reject(error); });
    child.stdin.end(input);
    child.on("close", code => {
      clearTimeout(timer);
      if (forceTimer) clearTimeout(forceTimer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

export async function checked(command: string[], cwd: string, timeoutMs?: number, env?: NodeJS.ProcessEnv) {
  const result = await processCommand(command, cwd, "", timeoutMs, env);
  if (result.code !== 0 || result.timedOut) throw new Error(`${command[0]} falhou: ${result.stderr.slice(-3000) || result.stdout.slice(-3000)}`);
  return result.stdout.trimEnd();
}

/** Resolve nvm once and pass the selected Node to application subprocesses. */
export async function applicationEnvironment(cwd: string, fallbackVersion = "22", inherited: NodeJS.ProcessEnv = process.env) {
  const versionFile = path.join(cwd, ".nvmrc");
  const version = existsSync(versionFile) ? readFileSync(versionFile, "utf8").trim() : fallbackVersion;
  const nvmDir = inherited.NVM_DIR ?? path.join(homedir(), ".nvm");
  const result = await processCommand(["bash", "-c", '. "$1/nvm.sh" && nvm which "$2"', "harness-node", nvmDir, version], cwd, "", 30_000, inherited);
  if (result.code !== 0) throw new Error(`Node ${version} da aplicação indisponível no nvm. Execute nvm install ${version}. ${result.stderr.trim()}`);
  const executable = result.stdout.trim();
  if (!path.isAbsolute(executable) || !existsSync(executable)) throw new Error("nvm retornou um executável Node inválido.");
  const bin = path.dirname(executable);
  // Yarn lifecycle wrappers hardcode the parent's Node, even after PATH changes.
  const inheritedPaths = (inherited.PATH ?? "").split(path.delimiter).filter(directory => !path.basename(directory).startsWith("yarn--"));
  return {
    ...inherited,
    PATH: [bin, ...inheritedPaths].join(path.delimiter),
    NODE: executable,
    npm_node_execpath: executable,
    NVM_DIR: nvmDir,
    NVM_BIN: bin,
  };
}
