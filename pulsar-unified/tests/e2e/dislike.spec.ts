import { expect, test } from '@playwright/test';

const port = process.env.VITE_FIRESTORE_EMULATOR_PORT || '8123';
const root = 'projects/demo-pulsar-codex/databases/(default)/documents';

for (const width of [390, 430]) {
  test(`dispensar por teclado persiste após recarga em ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    const signup = page.waitForResponse(response => response.url().includes('accounts:signUp') && response.request().method() === 'POST');
    await page.goto('/dashboard');
    const { localId: uid } = await (await signup).json() as { localId: string };
    const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
    const stamp = new Date(`${today}T12:00:00Z`).toISOString();
    const str = (stringValue: string) => ({ stringValue });
    const time = { timestampValue: stamp };
    const response = await request.post(`http://127.0.0.1:${port}/v1/${root}:commit`, {
      headers: { authorization: 'Bearer owner' },
      data: { writes: [
        { update: { name: `${root}/users/${uid}/indicators/exe`, fields: {
          id: str('exe'), group: str('factor'), name: str('Exercício'), abbreviation: str('EXE'), emoji: str(''),
          valueType: str('boolean'), frequency: str('single_per_day'), sortOrder: { integerValue: '10' },
          archivedAt: { nullValue: null }, firstEntryAt: time, createdAt: time, updatedAt: time
        } } },
        { update: { name: `${root}/users/${uid}/entries/exe_${today}`, fields: {
          indicatorId: str('exe'), localDate: str(today), valueType: str('boolean'),
          value: { mapValue: { fields: { boolean: { booleanValue: false } } } }, recordedAt: time
        } } }
      ] }
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const portrait = page.getByRole('article').filter({ hasText: 'Retrato do dia' });
    const button = portrait.getByRole('button', { name: /^Dispensar:/ });
    await expect(button).toBeEnabled();
    const box = await button.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(portrait).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
    await expect(portrait).toHaveCount(0);
    const read = await request.get(`http://127.0.0.1:${port}/v1/${root}/users/${uid}/insightFeedback`, { headers: { authorization: 'Bearer owner' } });
    expect(read.ok()).toBeTruthy();
    const data = await read.json() as { documents: Array<{ fields: { action: { stringValue: string }, hypothesisKey: { stringValue: string } } }> };
    expect(data.documents).toHaveLength(1);
    expect(data.documents[0].fields.action.stringValue).toBe('disliked');
    expect(data.documents[0].fields.hypothesisKey.stringValue).toBe('portrait:day');
    const saved = await request.get(`http://127.0.0.1:${port}/v1/${root}/users/${uid}/savedInsights`, { headers: { authorization: 'Bearer owner' } });
    expect(saved.ok()).toBeTruthy();
    expect((await saved.json()).documents ?? []).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
