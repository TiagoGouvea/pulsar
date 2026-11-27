import { createHash } from "node:crypto";
import { checked } from "./process.js";

const dependencyFiles = [
  "src/features/insights/engine.ts", "src/features/insights/types.ts", "src/features/insights/useInsights.ts",
  "src/features/entries/model.ts", "src/features/entries/useTodayLocalDate.ts", "src/features/privacy/store.ts",
];

/** Read only immutable Git blobs. Do not let the judge rediscover the repository. */
export async function judgePacket(tree: string, base: string, revision: string, relative: string, gates: unknown) {
  const changed = (await checked(["git", "diff", "--name-only", base, revision, "--", relative], tree)).split("\n").filter(Boolean);
  const listed = new Set((await checked(["git", "ls-tree", "-r", "--name-only", revision, "--", relative], tree)).split("\n"));
  const allowed = (file: string) => file.startsWith(relative + "/") && /\.(?:[cm]?[jt]sx?|rules|json)$/.test(file) && !/(?:^|\/)(?:yarn\.lock|package-lock\.json|pnpm-lock\.yaml)$/.test(file);
  const files = [...new Set([...changed.filter(allowed), ...dependencyFiles.map(file => `${relative}/${file}`).filter(file => listed.has(file))])].sort();
  let total = 0;
  const sources: { path: string; sha256: string; content: string }[] = [];
  for (const file of files) {
    if (!listed.has(file)) continue; // Deleted files remain explicit in the patch and changedPaths.
    const content = await checked(["git", "show", `${revision}:${file}`], tree);
    total += content.length;
    if (total > 400000) throw new Error("Pacote do julgador excedeu o limite local de 400 mil caracteres. Nenhuma inferência iniciada; reduza o escopo de forma explícita.");
    sources.push({ path: file, sha256: createHash("sha256").update(content).digest("hex"), content });
  }
  return { version: 1, base, revision, changedPaths: changed, sources, gates, sourceCharacters: total };
}

export function mayReserveAuxiliary(available: string, floor: string, amount = "50000") {
  return BigInt(available) - BigInt(amount) >= BigInt(floor);
}

/** Reduce reservations below route maxima only when every pending judge still fits. */
export function allocateJudgeBudgets(available: string, caps: string[]): bigint[] {
  if (!caps.length) return [];
  const share = BigInt(available) / BigInt(caps.length);
  const amounts = caps.map(cap => share < BigInt(cap) ? share : BigInt(cap));
  if (amounts.some((amount, index) => amount <= 0n || amount < (BigInt(caps[index] ?? "0") < 200000n ? BigInt(caps[index] ?? "0") : 200000n))) throw new Error("Saldo insuficiente para reservar todos os julgamentos pendentes com o piso financeiro. Nenhuma inferência iniciada.");
  return amounts;
}
