import { spawn } from "node:child_process";

export async function processCommand(command: string[], cwd: string, input = "", timeoutMs = 1_200_000) {
  const executable = command[0];
  if (!executable) throw new Error("Comando vazio.");
  return new Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>((resolve, reject) => {
    const child = spawn(executable, command.slice(1), { cwd, stdio: ["pipe", "pipe", "pipe"], detached: true });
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
    const timer = setTimeout(() => {
      timedOut = true;
      kill("SIGTERM");
      forceTimer = setTimeout(() => kill("SIGKILL"), 3000);
    }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (data: string) => { stdout += data; });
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

export async function checked(command: string[], cwd: string, timeoutMs?: number) {
  const result = await processCommand(command, cwd, "", timeoutMs);
  if (result.code !== 0 || result.timedOut) throw new Error(`${command[0]} falhou: ${result.stderr.slice(-3000) || result.stdout.slice(-3000)}`);
  return result.stdout.trimEnd();
}
