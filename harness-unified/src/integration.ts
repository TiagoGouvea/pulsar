import { checked, processCommand } from "./process.js";

/** Integrate the complete candidate diff, including every repair commit. */
export async function integrateCandidate(repo: string, base: string, revision: string, relative: string): Promise<void> {
  if (await checked(["git", "status", "--porcelain", "--", relative], repo)) throw new Error("Aplicação alvo tem alterações locais; preserve-as antes do aceite.");
  const files = await checked(["git", "diff", "--name-only", base, revision], repo);
  if (files.split("\n").filter(Boolean).some(file => !file.startsWith(relative + "/"))) throw new Error("Candidato contém alterações fora da aplicação.");
  const diff = await processCommand(["git", "diff", "--binary", "--no-ext-diff", "--no-textconv", base, revision, "--", relative], repo);
  if (diff.code !== 0 || diff.timedOut) throw new Error(`Não foi possível ler o diff do candidato: ${diff.stderr}`);
  const patch = diff.stdout;
  if (!patch) return;
  for (const command of [["git", "apply", "--check", "--index"], ["git", "apply", "--index"]]) {
    const result = await processCommand(command, repo, patch);
    if (result.code !== 0 || result.timedOut) throw new Error(`Integração do candidato falhou: ${result.stderr}`);
  }
  await checked(["git", "commit", "--only", "-m", "Integrate approved harness candidate and repairs", "--", relative], repo);
}
