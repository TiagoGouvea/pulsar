import { expect, test, type Page, type APIRequestContext } from '@playwright/test';

// Synthetic history belongs only to the anonymous user created by this test.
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
    update(`${root}/users/${uid}/indicators/ene`, { ...common, id: 'ene', group: 'result', name: 'Energia', abbreviation: 'ENE', valueType: 'scale', scale: { min: 0, max: 10, step: 1 }, sortOrder: 20 }),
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

test('day one shows a factual portrait, and registration replaces/deletes confirmed data', async ({ page, request }) => {
  const { uid, today } = await session(page);
  await expect(page.getByRole('article')).toHaveCount(0);
  await seed(request, uid, today, 1);
  await expect(page.getByRole('article').filter({ hasText: 'Retrato do dia' })).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: 'Possível associação' })).toHaveCount(0);
  await page.getByRole('link', { name: /Registrar agora/i }).click();
  await expect(page).toHaveURL(/\/registrar$/);
  await page.getByRole('group', { name: 'Resposta de ENE' }).getByRole('button', { name: '7', exact: true }).click();
  await page.getByRole('button', { name: 'Salvar registro', exact: true }).click();
  await expect(page.getByLabel('Valor de hoje de ENE')).toHaveText('7/10');
  await expect(page.getByRole('button', { name: /Excluir registro de ENE de Hoje/i })).toHaveCount(1);
  await page.getByRole('button', { name: /Excluir registro de ENE de Hoje/i }).click();
  await expect(page.getByLabel('Valor de hoje de ENE')).toHaveText('Sem registro');
  await page.goto('/dashboard');
  await expect(page.getByRole('article').filter({ hasText: 'Retrato do dia' })).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: 'Possível associação' })).toHaveCount(0);
  await noOverflow(page);
});

for (const width of [390, 430]) {
  test(`historical insights, details, chart gaps and privacy at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    const { uid, today } = await session(page);
    await seed(request, uid, today, 28);
    const association = page.getByRole('article').filter({ hasText: 'Possível associação' });
    await expect(association).toHaveCount(1);
    await expect(association.getByText('EXE → ENE')).toBeVisible();
    await expect(association).not.toContainText('Exercício');
    const detail = association.getByRole('button', { name: /Entender a análise/i });
    await expect(detail).toHaveAttribute('aria-expanded', 'false');
    expect((await detail.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await detail.click();
    await expect(detail).toHaveAttribute('aria-expanded', 'true');
    await expect(association).toContainText('28 dias pareados');
    await expect(association).toContainText('8,571/10 em 14 dias');
    await expect(association).toContainText('5,429/10 em 14 dias');
    await expect(association.getByRole('img')).toBeVisible();
    await expect(association).not.toContainText('Exercício');
    await expect(association).not.toContainText('Energia');
    await page.getByRole('button', { name: /Alternar modo discrição e siglas/i }).click();
    await expect(association).toContainText('Exercício');
    await expect(association).toContainText('Energia');
    await noOverflow(page);

    const trend = page.getByRole('article').filter({ hasText: 'Tendência' });
    await expect(trend).toHaveCount(1);
    await trend.getByRole('button', { name: /Entender a análise/i }).click();
    await expect(trend.locator('svg circle')).toHaveCount(14);
    await expect(trend.locator('svg path')).toHaveCount(1);
    // Removing one historical pair leaves a visible chart gap, never a synthetic zero.
    const missing = localDay(today, 5);
    await commit(request, ['exe', 'ene'].map(id => ({ delete: `${root}/users/${uid}/entries/${id}_${missing}` })));
    await expect(association).toContainText('27 dias pareados');
    await expect(trend.locator('svg circle')).toHaveCount(13);
    await expect(trend.locator('svg path')).toHaveCount(2);
    await expect(association.getByRole('img')).toBeVisible();
    await noOverflow(page);

    // Same mounted dashboard reacts to loss of coverage; no reload or remount.
    const deletes = [];
    for (let offset = 2; offset < 28; offset += 1) for (const id of ['exe', 'ene']) deletes.push({ delete: `${root}/users/${uid}/entries/${id}_${localDay(today, offset)}` });
    await commit(request, deletes);
    await expect(page.getByRole('article').filter({ hasText: 'Possível associação' })).toHaveCount(0);
    await expect(page.getByRole('article').filter({ hasText: 'Comparação entre dias' })).toHaveCount(2);
    await expect(page.getByRole('article').filter({ hasText: 'Retrato do dia' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('region', { name: /Seus indicadores/i }).getByRole('heading', { name: 'EXE', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Exercício', exact: true })).toHaveCount(0);
  });
}
