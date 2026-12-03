import { createHash } from "node:crypto";
import { checked, processCommand } from "./process.js";

const dependencyFiles = [
  "src/features/insights/engine.ts", "src/features/insights/types.ts", "src/features/insights/useInsights.ts",
  "src/features/entries/model.ts", "src/features/entries/useTodayLocalDate.ts", "src/features/privacy/store.ts",
];

const maxCodeCharacters = 400000;
const maxV2PacketCharacters = 600000;

/** Read only immutable Git blobs. Do not let the judge rediscover the repository. */
export async function judgePacket(tree: string, base: string, revision: string, relative: string, gates: unknown, version = 2, referenceDocuments: { path: string; sha256: string; content: string }[] = [], evidencePaths: string[] = []) {
  const changed = (await checked(["git", "diff", "--name-only", base, revision, "--", relative], tree)).split("\n").filter(Boolean);
  const listed = new Set((await checked(["git", "ls-tree", "-r", "--name-only", revision, "--", relative], tree)).split("\n"));
  const allowed = (file: string) => file.startsWith(relative + "/") && /\.(?:[cm]?[jt]sx?|rules|json)$/.test(file) && !/(?:^|\/)(?:yarn\.lock|package-lock\.json|pnpm-lock\.yaml)$/.test(file);
  const files = [...new Set([...changed.filter(allowed), ...dependencyFiles.map(file => `${relative}/${file}`).filter(file => listed.has(file)), ...(version >= 2 ? evidencePaths.map(file => `${relative}/${file}`).filter(file => allowed(file) && listed.has(file)) : [])])].sort();
  let total = 0;
  const sources: { path: string; sha256: string; content: string }[] = [];
  for (const file of files) {
    if (!listed.has(file)) continue; // Deleted files remain explicit in the patch and changedPaths.
    const content = await checked(["git", "show", `${revision}:${file}`], tree);
    total += content.length;
    if (total > maxCodeCharacters) throw new Error("Pacote do julgador excedeu o limite local de 400 mil caracteres. Nenhuma inferência iniciada; reduza o escopo de forma explícita.");
    sources.push({ path: file, sha256: createHash("sha256").update(content).digest("hex"), content });
  }
  if (version === 1) return { version: 1, base, revision, changedPaths: changed, sources, gates, sourceCharacters: total };
  const baseline = new Set((await checked(["git", "ls-tree", "-r", "--name-only", base, "--", relative], tree)).split("\n"));
  const markdown = [...new Set([...baseline, ...listed])].filter(file => file.startsWith(relative + "/") && /\.md$/i.test(file)).sort();
  const readDocument = async (commit: string, file: string) => {
    const result = await processCommand(["git", "show", `${commit}:${file}`], tree);
    if (result.code !== 0) throw new Error(`Não foi possível ler o documento versionado: ${file}. Nenhum julgador chamado.`);
    return { sha256: createHash("sha256").update(result.stdout).digest("hex"), content: result.stdout };
  };
  const documents: { path: string; state: string; sha256?: string; content?: string; baselineSha256?: string; baseline?: { sha256: string; content: string }; current?: { sha256: string; content: string } }[] = [];
  for (const file of markdown) {
    const prior = baseline.has(file) ? await readDocument(base, file) : undefined;
    const current = listed.has(file) ? (base === revision ? prior : await readDocument(revision, file)) : undefined;
    if (prior && current?.sha256 === prior.sha256) {
      // Send identical content once; account only the actual packet payload.
      total += current.content.length;
      documents.push({ path: file, state: "unchanged", ...current, baselineSha256: prior.sha256 });
    } else {
      total += (prior?.content.length ?? 0) + (current?.content.length ?? 0);
      documents.push({ path: file, state: !prior ? "added-by-candidate" : !current ? "deleted-by-candidate" : "changed-by-candidate", ...(prior ? { baseline: prior } : {}), ...(current ? { current } : {}) });
    }
    if (total > maxV2PacketCharacters) throw new Error("Pacote com código e Markdown excedeu 600 mil caracteres. Nenhuma inferência iniciada; reduza o escopo explicitamente.");
  }
  for (const document of referenceDocuments) {
    if (createHash("sha256").update(document.content).digest("hex") !== document.sha256) throw new Error(`Fonte oficial divergente: ${document.path}. Nenhum julgador chamado.`);
    total += document.content.length;
    if (total > maxV2PacketCharacters) throw new Error("Pacote com código e Markdown excedeu 600 mil caracteres. Nenhuma inferência iniciada; reduza o escopo explicitamente.");
  }
  return { version: 2, base, revision, changedPaths: changed, sources, documents, referenceDocuments, gates, sourceCharacters: total };

}

export function mayReserveAuxiliary(available: string, floor: string, amount = "50000") {
  return BigInt(available) - BigInt(amount) >= BigInt(floor);
}

/** Reduce reservations below route maxima only when every pending judge still fits. */
export function allocateJudgeBudgets(available: string, caps: string[]): bigint[] {
  if (!caps.length) return [];
  const maxima = caps.map(cap => BigInt(cap));
  if (maxima.every(cap => cap > 0n) && maxima.reduce((sum, cap) => sum + cap, 0n) <= BigInt(available)) return maxima;
  const share = BigInt(available) / BigInt(caps.length);
  const amounts = caps.map(cap => share < BigInt(cap) ? share : BigInt(cap));
  if (amounts.some((amount, index) => amount <= 0n || amount < (BigInt(caps[index] ?? "0") < 200000n ? BigInt(caps[index] ?? "0") : 200000n))) throw new Error("Saldo insuficiente para reservar todos os julgamentos pendentes com o piso financeiro. Nenhuma inferência iniciada.");
  return amounts;
}
