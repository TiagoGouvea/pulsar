import { activePreviewBackends, previewBackend, type PreviewCandidate } from "./preview-backends.js";
export const DEMO_PROJECT = "demo-pulsar-codex";
export const AUTH_EMULATOR = "http://127.0.0.1:9124";
export const FIRESTORE_EMULATOR = "http://127.0.0.1:8123";
const headers = { authorization: "Bearer owner", "content-type": "application/json" };

type DemoDocument = { name: string; data: Record<string, unknown> };
export function demoToday(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(now);
}
export function demoDocuments(uid: string, today = demoToday(), projectId = DEMO_PROJECT): DemoDocument[] {
  if (!/^demo-[a-z0-9-]+$/.test(projectId)) throw new Error("Projeto demonstrativo inválido.");
  const root = `projects/${projectId}/databases/(default)/documents`;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) throw new Error("UID local inválido.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isFinite(Date.parse(`${today}T12:00:00Z`))) throw new Error("Data demonstrativa inválida.");
  const day = (offset: number) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - offset);
    return date.toISOString().slice(0, 10);
  };
  const definitions = [
    { id: "harness-demo-exercise", name: "Exercício", abbreviation: "DEX", group: "factor", valueType: "boolean", emoji: "🏃" },
    { id: "harness-demo-sleep", name: "Sono", abbreviation: "DSO", group: "factor", valueType: "numeric", emoji: "🌙", numeric: { unit: "h", min: 0, max: 24, step: 0.25 } },
    { id: "harness-demo-energy", name: "Energia", abbreviation: "DEN", group: "result", valueType: "scale", emoji: "⚡", scale: { min: 0, max: 10, step: 1 } },
    { id: "harness-demo-focus", name: "Foco", abbreviation: "DFO", group: "result", valueType: "numeric", emoji: "🎯", numeric: { unit: "pontos", min: 0, max: 200, step: 1 } },
  ];
  const documents: DemoDocument[] = definitions.map(({ id, ...data }, index) => ({
    name: `${root}/users/${uid}/indicators/${id}`,
    data: { ...data, frequency: "single_per_day", desiredDirection: "neutral", sortOrder: (index + 1) * 10, archivedAt: null, firstEntryAt: new Date(`${day(27)}T12:00:00Z`), createdAt: new Date(`${day(27)}T12:00:00Z`), updatedAt: new Date(`${today}T12:00:00Z`) },
  }));
  for (let offset = 0; offset < 28; offset += 1) {
    const exercise = offset % 2 === 0;
    const sleep = 6 + ((offset * 5) % 9) * 0.25;
    const values = [{ boolean: exercise }, { number: sleep }, { number: 3 + (exercise ? 3 : 0) + (offset < 7 ? 2 : 0) }, { number: Math.round(30 + sleep * 12 + (offset < 7 ? 18 : 0)) }];
    for (const [index, definition] of definitions.entries()) documents.push({
      name: `${root}/users/${uid}/entries/${definition.id}_${day(offset)}`,
      data: { indicatorId: definition.id, localDate: day(offset), recordedAt: new Date(`${day(offset)}T12:00:00Z`), valueType: definition.valueType, value: values[index], note: "Histórico fictício para avaliação A/B do harness." },
    });
  }
  return documents;
}

export function firestoreValue(value: unknown): Record<string, unknown> {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === "string") return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  if (value && typeof value === "object") return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, firestoreValue(item)])) } };
  throw new Error("Valor inválido na carga demonstrativa.");
}

export class NoPreviewUsersError extends Error {}

export async function seedEmulatorDemo(allLocalUsers: boolean, fetcher: typeof fetch = fetch, candidate: PreviewCandidate = "B", today = demoToday()) {
  const target = previewBackend(candidate);
  if (!allLocalUsers) throw new Error("Use yarn harness demo-seed --all-local-users após abrir A e B e concluir o tutorial. Somente emuladores locais recebem a carga.");
  const uids: string[] = [];
  let token = "";
  do {
    const url = `${target.authUrl}/identitytoolkit.googleapis.com/v1/projects/${target.projectId}/accounts:batchGet?maxResults=1000${token ? `&nextPageToken=${encodeURIComponent(token)}` : ""}`;
    const response = await fetcher(url, { headers, redirect: "error", signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Não foi possível listar usuários do Auth local: HTTP ${response.status}.`);
    const body = await response.json() as { users?: { localId: string }[]; nextPageToken?: string };
    uids.push(...(body.users ?? []).map(user => user.localId));
    token = body.nextPageToken ?? "";
    if (uids.length > 50) throw new Error("Há mais de 50 usuários locais. Use uma instância de emuladores dedicada à avaliação A/B.");
  } while (token);
  if (!uids.length) throw new NoPreviewUsersError("Abra A e B e conclua o tutorial antes de carregar o histórico: nenhum usuário local encontrado.");
  for (const uid of new Set(uids)) {
    const writes = demoDocuments(uid, today, target.projectId).map(document => ({ update: { name: document.name, fields: Object.fromEntries(Object.entries(document.data).map(([key, value]) => [key, firestoreValue(value)])) } }));
    const response = await fetcher(`${target.firestoreUrl}/v1/projects/${target.projectId}/databases/(default)/documents:commit`, { method: "POST", headers, body: JSON.stringify({ writes }), redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Carga demonstrativa falhou para usuário local: HTTP ${response.status}.`);
  }
  return { candidate, projectId: target.projectId, users: new Set(uids).size, days: 28, indicators: 4, entriesPerUser: 112, today };
}

/** Only active, allowlisted local backends can receive administrative demo writes. */
export async function seedPreviewDemo(root: string, allLocalUsers: boolean, fetcher: typeof fetch = fetch) {
  if (!allLocalUsers) throw new Error("Use yarn harness demo-seed --all-local-users.");
  const targets = activePreviewBackends(root);
  const today = demoToday();
  const results = [];
  const skipped: string[] = [];
  for (const target of targets) {
    try { results.push(await seedEmulatorDemo(true, fetcher, target.candidate, today)); }
    catch (error) { if (error instanceof NoPreviewUsersError) skipped.push(target.candidate); else throw error; }
  }
  const users = results.reduce((sum, result) => sum + result.users, 0);
  if (!users) throw new Error("Abra as versões e conclua o tutorial: nenhum usuário nos previews isolados.");
  return { users, days: 28, indicators: 4, entriesPerUser: 112, today, results, skipped };
}
