import { expect, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';

// Integrated curation regression (REQ-4-001, task curation-integration).
//
// One deterministic fixture is seeded for TWO authenticated anonymous users
// in separate browser contexts, on both Playwright projects (Mobile Chrome and
// Mobile Safari). The suite verifies, against the real emulator Firestore:
//
// - the like on the association card survives a reload and the persisted
//   snapshot keeps the exact conclusion (headline), indicator IDs and values
//   shown by the timeline and by the historical details;
// - the dislike of the trend card persists after a reload and never creates a
//   snapshot;
// - the two accounts stay isolated: user B starts with an untouched dashboard
//   and empty curation collections, and every write lands only under the
//   acting user's UID — identical fixtures produce the same deterministic
//   conclusion and evidenceVersion for B, proving the values come from the
//   seed, not from A's writes. Cross-UID reads and writes are denied by the
//   Rules with a clean PERMISSION_DENIED (no evaluation error), verified
//   through authenticated REST sessions inside this suite;
// - the largest structured snapshot the real repository can produce — a day
//   portrait with 32 indicator references — is accepted by the Rules, and the
//   33-reference boundary is rejected by the client guard without leaving an
//   orphan snapshot or feedback.
const project = 'demo-pulsar-codex';
const firestorePort = process.env.VITE_FIRESTORE_EMULATOR_PORT || '8123';
const endpoint = `http://127.0.0.1:${firestorePort}/v1/projects/${project}/databases/(default)/documents:commit`;
const root = `projects/${project}/databases/(default)/documents`;

function encode(value: unknown): Record<string, unknown> {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return { integerValue: String(value) };
  if (typeof value === 'string') return { stringValue: value };
  if (value && typeof value === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item)])) } };
  throw new Error('Unsupported fixture value');
}

async function commit(request: APIRequestContext, writes: unknown[]) {
  const response = await request.post(endpoint, { headers: { authorization: 'Bearer owner' }, data: { writes } });
  expect(response.ok(), await response.text()).toBeTruthy();
}

function update(name: string, data: Record<string, unknown>) {
  return { update: { name, fields: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, encode(value)])) } };
}

async function session(page: Page) {
  const signup = page.waitForResponse(response => response.url().includes('accounts:signUp') && response.request().method() === 'POST');
  await page.goto('/dashboard');
  const user = await (await signup).json() as { localId: string; idToken: string };
  expect(user.localId).toBeTruthy();
  expect(user.idToken).toBeTruthy();
  await expect(page.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  return { uid: user.localId, token: user.idToken, today };
}

function localDay(today: string, offset: number) {
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

/** Deterministic 28-day EXE × ENE fixture: same values for both accounts. */
async function seed(request: APIRequestContext, uid: string, today: string) {
  const stamp = new Date(`${localDay(today, 27)}T12:00:00Z`);
  const common = { frequency: 'single_per_day', desiredDirection: 'neutral', archivedAt: null, firstEntryAt: stamp, createdAt: stamp, updatedAt: stamp, emoji: '' };
  const writes: unknown[] = [
    update(`${root}/users/${uid}/indicators/exe`, { ...common, id: 'exe', group: 'factor', name: 'Exercício', abbreviation: 'EXE', valueType: 'boolean', sortOrder: 10 }),
    update(`${root}/users/${uid}/indicators/ene`, { ...common, id: 'ene', group: 'result', name: 'Energia', abbreviation: 'ENE', valueType: 'scale', scale: { min: 0, max: 10, step: 1 }, sortOrder: 20 })
  ];
  for (let offset = 0; offset < 28; offset += 1) {
    const date = localDay(today, offset);
    const exercise = offset % 2 === 0;
    for (const [id, valueType, value] of [['exe', 'boolean', { boolean: exercise }], ['ene', 'scale', { number: (exercise ? 8 : 5) + (offset < 7 ? 2 : 0) }]] as const) {
      writes.push(update(`${root}/users/${uid}/entries/${id}_${date}`, { indicatorId: id, localDate: date, valueType, value, recordedAt: new Date(`${date}T12:00:00Z`) }));
    }
  }
  await commit(request, writes);
}

/** Deterministic day-portrait fixture: boolean indicators recorded today. */
async function seedPortrait(request: APIRequestContext, uid: string, today: string, count: number, from = 0) {
  const stamp = new Date(`${today}T12:00:00Z`);
  const writes: unknown[] = [];
  for (let index = from; index < from + count; index += 1) {
    const id = `ind${String(index).padStart(2, '0')}`;
    writes.push(update(`${root}/users/${uid}/indicators/${id}`, {
      id,
      group: 'factor',
      name: `Indicador ${index}`,
      abbreviation: `I${String(index).padStart(2, '0')}`,
      valueType: 'boolean',
      frequency: 'single_per_day',
      desiredDirection: 'neutral',
      archivedAt: null,
      firstEntryAt: stamp,
      createdAt: stamp,
      updatedAt: stamp,
      emoji: '',
      sortOrder: 100 + index
    }));
    writes.push(update(`${root}/users/${uid}/entries/${id}_${today}`, {
      indicatorId: id,
      localDate: today,
      valueType: 'boolean',
      value: { boolean: true },
      recordedAt: stamp
    }));
  }
  await commit(request, writes);
}

interface RestDocument {
  name: string;
  fields: Record<string, Record<string, unknown>>;
}

async function readCollection(request: APIRequestContext, path: string): Promise<RestDocument[]> {
  const response = await request.get(`http://127.0.0.1:${firestorePort}/v1/${root}/${path}`, { headers: { authorization: 'Bearer owner' } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const data = await response.json() as { documents?: RestDocument[] };
  return data.documents ?? [];
}

/** Authenticated read: the Rules evaluate the session and return own documents. */
async function readCollectionAs(request: APIRequestContext, token: string, path: string): Promise<RestDocument[]> {
  const response = await request.get(`http://127.0.0.1:${firestorePort}/v1/${root}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const data = await response.json() as { documents?: RestDocument[] };
  return data.documents ?? [];
}

/** A cross-UID read is denied with a clean denial, never an evaluation error. */
async function expectDeniedRead(request: APIRequestContext, token: string, path: string) {
  const response = await request.get(`http://127.0.0.1:${firestorePort}/v1/${root}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: { status?: string; message?: string } };
  expect(response.status()).toBe(403);
  expect(body.error?.status).toBe('PERMISSION_DENIED');
  expect(body.error?.message).toContain('false for');
  expect(body.error?.message).not.toContain('evaluation error');
  expect(body.error?.message).not.toContain('RESOURCE_EXHAUSTED');
}

/** A cross-UID write is denied the same way, leaving no partial state. */
async function expectDeniedWrite(request: APIRequestContext, token: string, write: unknown) {
  const response = await request.post(endpoint, { headers: { authorization: `Bearer ${token}` }, data: { writes: [write] } });
  const body = await response.json() as { error?: { status?: string; message?: string } };
  expect(response.status()).toBe(403);
  expect(body.error?.status).toBe('PERMISSION_DENIED');
  expect(body.error?.message).toContain('false for');
  expect(body.error?.message).not.toContain('evaluation error');
  expect(body.error?.message).not.toContain('RESOURCE_EXHAUSTED');
}

function stringField(document: RestDocument, field: string): string {
  const value = document.fields[field];
  expect(value, `field ${field} of ${document.name}`).toBeDefined();
  expect(value!.stringValue, `field ${field} of ${document.name}`).toEqual(expect.any(String));
  return value!.stringValue as string;
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

function associationCard(page: Page) {
  return page.getByRole('article').filter({ hasText: 'Possível associação' });
}

function trendCard(page: Page) {
  return page.getByRole('article').filter({ hasText: 'Tendência' });
}

test('curtir sobrevive à recarga, coincide na timeline e nos detalhes, e o dislike persiste isolado entre duas contas', async ({ page, browser, request }) => {
  test.setTimeout(240_000);
  // User B lives in its own context: no shared session or storage with user A.
  const contextB: BrowserContext = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const pageB = await contextB.newPage();
  try {
    const userA = await session(page);
    const userB = await session(pageB);
    expect(userA.uid).not.toBe(userB.uid);
    // Identical deterministic fixtures for both accounts.
    await seed(request, userA.uid, userA.today);
    await seed(request, userB.uid, userB.today);

    // --- User A: like, reload, same conclusion in timeline and details ---
    const associationA = associationCard(page);
    const likeA = associationA.getByRole('button', { name: /^Curtir:/ });
    await expect(associationA).toHaveCount(1);
    const headlineA = ((await associationA.locator('p').first().innerText()) ?? '').trim();
    expect(headlineA.length).toBeGreaterThan(0);
    await expect(likeA).toHaveAttribute('aria-pressed', 'false');
    await likeA.click();
    await expect(likeA).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
    await expect(associationCard(page).getByRole('button', { name: /^Curtir:/ })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('link', { name: /Conclusões salvas/i }).first().click();
    await expect(page).toHaveURL(/\/saved-insights$/);
    const itemA = page.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem');
    await expect(itemA).toHaveCount(1);
    await expect(itemA).toContainText('Possível associação');
    await expect(itemA).toContainText('EXE → ENE');
    // The timeline renders the exact conclusion that was liked, not a recompute.
    await expect(itemA).toContainText(headlineA);
    await expect(itemA).toContainText(/Janela: \d+ de \w+\.? a \d+ de \w+\.?/);
    await expect(itemA).toContainText('28 dias pareados');
    await expect(itemA).not.toContainText('Exercício');
    await expect(itemA).not.toContainText('Energia');

    // Historical details keep the real numbers used by the calculation.
    const detailsA = page.getByRole('button', { name: /^Detalhes:/ });
    await detailsA.click();
    await expect(detailsA).toHaveAttribute('aria-expanded', 'true');
    await expect(itemA).toContainText('Média com');
    await expect(itemA).toContainText(/8,571\/10 em 14 dias/);
    await expect(itemA).toContainText(/5,429\/10 em 14 dias/);
    await detailsA.click();
    await expect(detailsA).toHaveAttribute('aria-expanded', 'false');

    // The persisted snapshot keeps the identity and values of the conclusion.
    const snapshotsA = await readCollection(request, `users/${userA.uid}/savedInsights`);
    expect(snapshotsA).toHaveLength(1);
    const snapshotA = snapshotsA[0];
    expect(snapshotA.name).toContain(`users/${userA.uid}/savedInsights/`);
    expect(snapshotA.name).not.toContain(userB.uid);
    expect(stringField(snapshotA, 'type')).toBe('association');
    expect(stringField(snapshotA, 'hypothesisKey')).toBe('association:exe:ene');
    expect(stringField(snapshotA, 'headline')).toBe(headlineA);
    const indicatorIds = (snapshotA.fields.indicatorIds as { arrayValue: { values: Array<{ stringValue: string }> } }).arrayValue.values.map(item => item.stringValue);
    expect(indicatorIds).toEqual(['exe', 'ene']);
    expect((snapshotA.fields.sampleSize as { integerValue: string }).integerValue).toBe('28');
    const period = (snapshotA.fields.period as { mapValue: { fields: { from: { stringValue: string }; to: { stringValue: string } } } }).mapValue.fields;
    expect(period.to.stringValue).toBe(userA.today);
    expect(period.from.stringValue).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(period.from.stringValue).getTime()).toBeGreaterThanOrEqual(new Date(localDay(userA.today, 29)).getTime());
    const evidenceVersionA = stringField(snapshotA, 'evidenceVersion');
    expect(evidenceVersionA).toMatch(/^material1-[0-9a-f]{32}$/);

    // --- User A: dislike persists across a reload and creates no snapshot ---
    await page.goto('/dashboard');
    const trendA = trendCard(page);
    await expect(trendA).toHaveCount(1);
    const dismissA = trendA.getByRole('button', { name: /^Dispensar:/ });
    const dismissBox = await dismissA.boundingBox();
    expect(dismissBox!.width).toBeGreaterThanOrEqual(44);
    expect(dismissBox!.height).toBeGreaterThanOrEqual(44);
    await dismissA.click();
    await expect(trendA).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
    await expect(trendCard(page)).toHaveCount(0);
    // The association A liked is untouched by the dislike of another card.
    await expect(associationCard(page).getByRole('button', { name: /^Curtir:/ })).toHaveAttribute('aria-pressed', 'true');

    const feedbackA = await readCollection(request, `users/${userA.uid}/insightFeedback`);
    expect(feedbackA).toHaveLength(2);
    const actionsA = feedbackA.map(document => ({ action: stringField(document, 'action'), hypothesisKey: stringField(document, 'hypothesisKey') }));
    expect(actionsA).toContainEqual({ action: 'liked', hypothesisKey: 'association:exe:ene' });
    expect(actionsA).toContainEqual({ action: 'disliked', hypothesisKey: 'trend:ene' });
    expect(await readCollection(request, `users/${userA.uid}/savedInsights`)).toHaveLength(1);

    // --- Cross-UID access is denied by the Rules with a clean denial ---
    // Reads as B of everything A persisted: collections and the snapshot.
    await expectDeniedRead(request, userB.token, `users/${userA.uid}/savedInsights`);
    await expectDeniedRead(request, userB.token, `users/${userA.uid}/insightFeedback`);
    const snapshotIdA = snapshotA.name.split('/').pop()!;
    await expectDeniedRead(request, userB.token, `users/${userA.uid}/savedInsights/${encodeURIComponent(snapshotIdA)}`);
    // The owner's own authenticated session reads the same snapshot.
    const ownSnapshotsA = await readCollectionAs(request, userA.token, `users/${userA.uid}/savedInsights`);
    expect(ownSnapshotsA).toHaveLength(1);
    expect(ownSnapshotsA[0].name).toContain(`users/${userA.uid}/savedInsights/${snapshotIdA}`);
    // A write as B under A's tree is denied and leaves nothing behind.
    await expectDeniedWrite(request, userB.token, update(`${root}/users/${userA.uid}/savedInsights/sicross:write`, {
      type: 'trend',
      hypothesisKey: 'trend:ene',
      evidenceVersion: 'cross',
      indicatorIds: ['ene'],
      category: 'Tendência',
      sigil: null,
      headline: 'Escrita de outra conta.',
      metric: null,
      basis: '1 dia',
      filtro: null,
      limitation: null,
      ressalva: null,
      detail: [],
      period: { from: userA.today, to: userA.today },
      sampleSize: 1,
      evidenceJson: '{}',
      headlineTemplate: '{{0}}',
      likedAt: new Date()
    }));
    expect(await readCollection(request, `users/${userA.uid}/savedInsights`)).toHaveLength(1);
    expect(await readCollection(request, `users/${userA.uid}/insightFeedback`)).toHaveLength(2);

    // --- Isolation: user B is untouched by everything user A did ---
    const associationB = associationCard(pageB);
    await expect(associationB).toHaveCount(1);
    await expect(associationB.getByRole('button', { name: /^Curtir:/ })).toHaveAttribute('aria-pressed', 'false');
    await expect(trendCard(pageB)).toHaveCount(1);
    await pageB.goto('/saved-insights');
    await expect(pageB.getByRole('heading', { name: 'Nenhuma conclusão salva' })).toBeVisible();
    expect(await readCollection(request, `users/${userB.uid}/savedInsights`)).toHaveLength(0);
    expect(await readCollection(request, `users/${userB.uid}/insightFeedback`)).toHaveLength(0);

    // --- User B: own dislike persists, own like keeps the same conclusion ---
    await pageB.goto('/dashboard');
    const trendB = trendCard(pageB);
    await trendB.getByRole('button', { name: /^Dispensar:/ }).click();
    await expect(trendB).toHaveCount(0);
    await pageB.reload();
    await expect(pageB.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
    await expect(trendCard(pageB)).toHaveCount(0);
    // The dislike of B creates no snapshot: the timeline stays empty until the like.
    expect(await readCollection(request, `users/${userB.uid}/savedInsights`)).toHaveLength(0);
    const feedbackBeforeLikeB = await readCollection(request, `users/${userB.uid}/insightFeedback`);
    expect(feedbackBeforeLikeB).toHaveLength(1);
    expect(stringField(feedbackBeforeLikeB[0], 'action')).toBe('disliked');
    const likeB = associationCard(pageB).getByRole('button', { name: /^Curtir:/ });
    await likeB.click();
    await expect(likeB).toHaveAttribute('aria-pressed', 'true');

    const feedbackB = await readCollection(request, `users/${userB.uid}/insightFeedback`);
    expect(feedbackB).toHaveLength(2);
    const actionsB = feedbackB.map(document => ({ action: stringField(document, 'action'), hypothesisKey: stringField(document, 'hypothesisKey') }));
    expect(actionsB).toContainEqual({ action: 'liked', hypothesisKey: 'association:exe:ene' });
    expect(actionsB).toContainEqual({ action: 'disliked', hypothesisKey: 'trend:ene' });

    // Identical fixtures: B reaches the same deterministic conclusion as A.
    const snapshotsB = await readCollection(request, `users/${userB.uid}/savedInsights`);
    expect(snapshotsB).toHaveLength(1);
    const snapshotB = snapshotsB[0];
    expect(snapshotB.name).toContain(`users/${userB.uid}/savedInsights/`);
    expect(snapshotB.name).not.toContain(userA.uid);
    expect(stringField(snapshotB, 'hypothesisKey')).toBe('association:exe:ene');
    expect(stringField(snapshotB, 'headline')).toBe(headlineA);
    expect(stringField(snapshotB, 'evidenceVersion')).toBe(evidenceVersionA);

    await pageB.goto('/saved-insights');
    const itemB = pageB.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem');
    await expect(itemB).toHaveCount(1);
    await expect(itemB).toContainText(headlineA);
    await expect(itemB).toContainText('EXE → ENE');
    await expect(itemB).toContainText('28 dias pareados');

    // --- User A is unaffected by everything user B did ---
    await page.goto('/saved-insights');
    await expect(page.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem')).toContainText(headlineA);
    expect(await readCollection(request, `users/${userA.uid}/savedInsights`)).toHaveLength(1);
    expect(await readCollection(request, `users/${userA.uid}/insightFeedback`)).toHaveLength(2);

    await noOverflow(page);
    await noOverflow(pageB);
  } finally {
    await contextB.close();
  }
});

test('o snapshot estrutural máximo do repositório real é aceito pelas regras e 33 referências não criam órfãos', async ({ page, request }) => {
  test.setTimeout(180_000);
  const { uid, today } = await session(page);

  // 32 references: the largest indicatorIds list the client and Rules accept.
  await seedPortrait(request, uid, today, 32);
  const portrait = page.getByRole('article').filter({ hasText: 'Retrato do dia' });
  await expect(portrait).toHaveCount(1);
  const like = portrait.getByRole('button', { name: /^Curtir:/ });
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  const portraitReloaded = page.getByRole('article').filter({ hasText: 'Retrato do dia' });
  await expect(portraitReloaded.getByRole('button', { name: /^Curtir:/ })).toHaveAttribute('aria-pressed', 'true');

  // The persisted snapshot keeps the structural maximum the Rules accept.
  const snapshots = await readCollection(request, `users/${uid}/savedInsights`);
  expect(snapshots).toHaveLength(1);
  const snapshot = snapshots[0];
  expect(stringField(snapshot, 'type')).toBe('dayPortrait');
  expect(stringField(snapshot, 'hypothesisKey')).toBe('portrait:day');
  const ids = (snapshot.fields.indicatorIds as { arrayValue: { values: Array<{ stringValue: string }> } }).arrayValue.values.map(item => item.stringValue);
  expect(ids).toHaveLength(32);
  const evidenceJson = stringField(snapshot, 'evidenceJson');
  expect(evidenceJson.length).toBeGreaterThan(0);
  expect(evidenceJson.length).toBeLessThanOrEqual(32768);
  const evidence = JSON.parse(evidenceJson) as { items: Array<{ indicatorId: string }> };
  expect(evidence.items).toHaveLength(32);
  expect(stringField(snapshot, 'headline').length).toBeLessThanOrEqual(800);
  expect(stringField(snapshot, 'headlineTemplate').length).toBeLessThanOrEqual(800);
  expect((snapshot.fields.detail as { arrayValue: { values: unknown[] } }).arrayValue.values).toHaveLength(3);
  const feedback = await readCollection(request, `users/${uid}/insightFeedback`);
  expect(feedback).toHaveLength(1);
  expect(stringField(feedback[0], 'action')).toBe('liked');

  // The saved timeline shows the same conclusion that was liked.
  await page.goto('/saved-insights');
  const item = page.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Retrato do dia');
  await expect(item).toContainText('(e mais 29 indicadores)');

  // 33 references: the client guard rejects the write before any persistence.
  await page.goto('/dashboard');
  await seedPortrait(request, uid, today, 1, 32);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
  const portrait33 = page.getByRole('article').filter({ hasText: 'Retrato do dia' });
  const like33 = portrait33.getByRole('button', { name: /^Curtir:/ });
  await expect(like33).toHaveAttribute('aria-pressed', 'false');
  await like33.click();
  await expect(like33).toHaveAttribute('aria-pressed', 'false');
  // No orphan snapshot or feedback for the rejected version.
  expect(await readCollection(request, `users/${uid}/savedInsights`)).toHaveLength(1);
  expect(await readCollection(request, `users/${uid}/insightFeedback`)).toHaveLength(1);
  await page.goto('/saved-insights');
  await expect(page.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem')).toHaveCount(1);
  await noOverflow(page);
});