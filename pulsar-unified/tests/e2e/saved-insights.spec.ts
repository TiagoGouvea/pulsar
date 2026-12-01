import { expect, test, type Page, type APIRequestContext } from '@playwright/test';

// Saved conclusions timeline (REQ-4-001): the likes performed by the anonymous
// user of each test persist immutable snapshots; this suite checks the
// timeline against the real emulator Firestore.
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
  const user = await (await signup).json() as { localId: string };
  expect(user.localId).toBeTruthy();
  await expect(page.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  return { uid: user.localId, today };
}

function localDay(today: string, offset: number) {
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

async function seed(request: APIRequestContext, uid: string, today: string, days: number) {
  const stamp = new Date(`${localDay(today, 27)}T12:00:00Z`);
  const common = { frequency: 'single_per_day', desiredDirection: 'neutral', archivedAt: null, firstEntryAt: stamp, createdAt: stamp, updatedAt: stamp, emoji: '' };
  const writes: unknown[] = [
    update(`${root}/users/${uid}/indicators/exe`, { ...common, id: 'exe', group: 'factor', name: 'Exercício', abbreviation: 'EXE', valueType: 'boolean', sortOrder: 10 }),
    update(`${root}/users/${uid}/indicators/ene`, { ...common, id: 'ene', group: 'result', name: 'Energia', abbreviation: 'ENE', valueType: 'scale', scale: { min: 0, max: 10, step: 1 }, sortOrder: 20 })
  ];
  for (let offset = 0; offset < days; offset += 1) {
    const date = localDay(today, offset);
    const exercise = offset % 2 === 0;
    for (const [id, valueType, value] of [['exe', 'boolean', { boolean: exercise }], ['ene', 'scale', { number: (exercise ? 8 : 5) + (offset < 7 ? 2 : 0) }]] as const) {
      writes.push(update(`${root}/users/${uid}/entries/${id}_${date}`, { indicatorId: id, localDate: date, valueType, value, recordedAt: new Date(`${date}T12:00:00Z`) }));
    }
  }
  await commit(request, writes);
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

async function snapshotFields(request: APIRequestContext, uid: string) {
  const response = await request.get(`http://127.0.0.1:${firestorePort}/v1/${root}/users/${uid}/savedInsights`, { headers: { authorization: 'Bearer owner' } });
  expect(response.ok()).toBeTruthy();
  const data = await response.json() as { documents: Array<{ fields: Record<string, { stringValue: string }> }> };
  return data.documents;
}

for (const width of [390, 430]) {
  test(`timeline lists the liked conclusion with its stored window and opens by keyboard at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    const { uid, today } = await session(page);
    await seed(request, uid, today, 28);

    const association = page.getByRole('article').filter({ hasText: 'Possível associação' });
    const like = association.getByRole('button', { name: /^Curtir:/ });
    await like.click();
    await expect(like).toHaveAttribute('aria-pressed', 'true');

    // Existing dashboard shortcut to the timeline.
    await page.getByRole('link', { name: /Conclusões salvas/i }).click();
    await expect(page).toHaveURL(/\/saved-insights$/);
    await expect(page.getByRole('heading', { name: 'Conclusões salvas', level: 1 })).toBeVisible();

    // The timeline renders the stored snapshot: privacy-aware labels, save
    // date and analyzed window, never the current indicator names.
    const timeline = page.getByRole('list', { name: /Conclusões salvas por data/i });
    const item = timeline.getByRole('listitem');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText('Possível associação');
    await expect(item).toContainText('EXE → ENE');
    await expect(item).toContainText(/Salvo em \d+ de \w+ de \d+/);
    await expect(item).toContainText(/Janela: \d+ de \w+\.? a \d+ de \w+\.?/);
    await expect(item).toContainText('28 dias pareados');
    await expect(item).not.toContainText('Exercício');
    await expect(item).not.toContainText('Energia');

    // Opening the saved item is a 44px keyboard-operable control.
    const details = page.getByRole('button', { name: /^Detalhes:/ });
    const box = await details.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await details.focus();
    await page.keyboard.press('Enter');
    await expect(details).toHaveAttribute('aria-expanded', 'true');
    await expect(item).toContainText('Média com');
    await expect(item).toContainText(/8,571\/10 em 14 dias/);
    await expect(item).toContainText(/5,429\/10 em 14 dias/);
    await page.keyboard.press('Enter');
    await expect(details).toHaveAttribute('aria-expanded', 'false');

    // The stored snapshot survives a reload without recomputation.
    await page.reload();
    await expect(page.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('list', { name: /Conclusões salvas por data/i }).getByRole('listitem')).toContainText('EXE → ENE');
    const documents = await snapshotFields(request, uid);
    expect(documents).toHaveLength(1);
    expect(documents[0].fields.evidenceVersion.stringValue).toMatch(/^material1-[0-9a-f]{32}$/);
    await noOverflow(page);
  });

  test(`fresh account starts with an empty timeline and the dashboard shortcut at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await session(page);
    await page.goto('/saved-insights');
    await expect(page.getByRole('heading', { name: 'Conclusões salvas', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Nenhuma conclusão salva' })).toBeVisible();
    const shortcut = page.getByRole('link', { name: /Ver descobertas/i });
    expect(await shortcut.getAttribute('href')).toBe('/dashboard');
    const box = await shortcut.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await noOverflow(page);
  });
}