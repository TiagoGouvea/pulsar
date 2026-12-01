import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs, type Firestore } from 'firebase/firestore';
import { associationFor, build, distributionFor, energyResult, exerciseFactor, factorDay, moodResult, optionDay, portraitOf, presenceFor, scaleDay, TODAY, trendFor } from '@features/insights/fixtures';
import { addLocalDays } from '@features/insights/dates';
import { describeInsight } from '@features/insights/describe';
import { curationEvidenceVersion, insightFeedbackDocumentId } from '@features/curation/model';
import { resolveLegacyFeedback } from '@features/curation/legacyFeedback';
import { formatLocalDate } from '@features/entries/model';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('@lib/firebase/config', () => ({ get db() { return state.db; } }));
import { dislikeInsight, likeInsight, subscribeInsightFeedback } from '@features/curation/repository';

let environment: RulesTestEnvironment;
const uid = 'material-owner';
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':');
beforeAll(async () => {
  if (!host || !port) throw new Error('Run with the local Firestore emulator');
  environment = await initializeTestEnvironment({ projectId: 'demo-pulsar-codex', firestore: {
    host, port: Number(port), rules: readFileSync(fileURLToPath(new URL('../../firestore.rules', import.meta.url)), 'utf8')
  } });
});
beforeEach(async () => { await environment.clearFirestore(); state.db = environment.authenticatedContext(uid).firestore(); });
afterAll(async () => { await environment?.cleanup(); });

describe('material identity through the real repository and rules', () => {
  it('keeps an exactly matching legacy snapshot instead of saving it again', async () => {
    const factor = exerciseFactor();
    const result = energyResult();
    const indicators = [factor, result];
    const entries = Array.from({ length: 16 }, (_, i) => [factorDay(factor.id, i + 1, i % 2 === 0), scaleDay(result.id, i + 1, i % 2 === 0 ? 8 : 4)]).flat();
    const current = associationFor(build(indicators, entries), factor.id, result.id)!;
    const legacy = { ...current, evidenceVersion: current.legacyEvidenceVersion!, materialVersion: undefined, legacyEvidenceVersion: undefined };
    const description = describeInsight(current, new Map(indicators.map(i => [i.id, i])), id => id, TODAY);
    await likeInsight(uid, legacy, description, '{{0}} e {{1}}');
    const database = state.db as Firestore;
    const before = await getDocs(collection(database, 'users', uid, 'savedInsights'));
    expect(before.size).toBe(1);
    await likeInsight(uid, current, description, '{{0}} e {{1}}');
    const after = await getDocs(collection(database, 'users', uid, 'savedInsights'));
    expect(after.size).toBe(1);
    expect(after.docs[0].id).toBe(before.docs[0].id);
    expect(after.docs[0].data()).toEqual(before.docs[0].data());
  });

  it('recognizes an exactly matching legacy dislike but cannot infer it after the old hash changes', async () => {
    const entries = Array.from({ length: 16 }, (_, i) => [factorDay('exe', i + 1, i % 2 === 0), scaleDay('ene', i + 1, i % 2 === 0 ? 8 : 4)]).flat();
    const indicators = [exerciseFactor(), energyResult()];
    const current = associationFor(build(indicators, entries), 'exe', 'ene')!;
    const legacy = { ...current, evidenceVersion: current.legacyEvidenceVersion!, materialVersion: undefined, legacyEvidenceVersion: undefined };
    await dislikeInsight(uid, legacy);
    const feedback = await new Promise<import('@features/curation/types').InsightFeedback[]>((resolve, reject) => {
      const unsubscribe = subscribeInsightFeedback(uid, items => { unsubscribe(); resolve(items); }, reject);
    });
    expect(feedback.map(item => item.id)).toContain(insightFeedbackDocumentId(current.key, current.legacyEvidenceVersion!));
    const advanced = associationFor(build(indicators, entries, addLocalDays(TODAY, 1)), 'exe', 'ene')!;
    expect(advanced.materialVersion).toBe(current.materialVersion);
    expect(advanced.legacyEvidenceVersion).not.toBe(current.legacyEvidenceVersion);
    expect(feedback.map(item => item.id)).not.toContain(insightFeedbackDocumentId(advanced.key, advanced.legacyEvidenceVersion!));
  });

  it.each(['disliked', 'liked'] as const)('reconciles persisted legacy %s after advancing the day', async action => {
    const factor = exerciseFactor();
    const result = energyResult();
    const indicators = [factor, result];
    const today = formatLocalDate(new Date());
    const entries = Array.from({ length: 16 }, (_, i) => [
      { ...factorDay(factor.id, i + 1, i % 2 === 0), localDate: addLocalDays(today, -i - 1) },
      { ...scaleDay(result.id, i + 1, i % 2 === 0 ? 8 : 4), localDate: addLocalDays(today, -i - 1) }
    ]).flat();
    const original = associationFor(build(indicators, entries, today), factor.id, result.id)!;
    const legacy = { ...original, evidenceVersion: original.legacyEvidenceVersion!, materialVersion: undefined, legacyEvidenceVersion: undefined };
    if (action === 'disliked') await dislikeInsight(uid, legacy);
    else await likeInsight(uid, legacy, describeInsight(legacy, new Map(indicators.map(i => [i.id, i])), id => id, today), '{{0}} e {{1}}');
    const feedback = await new Promise<import('@features/curation/types').InsightFeedback[]>((resolve, reject) => {
      const unsubscribe = subscribeInsightFeedback(uid, items => { unsubscribe(); resolve(items); }, reject);
    });
    expect(feedback).toHaveLength(1);
    const next = addLocalDays(today, 1);
    const renamed = [{ ...result, name: 'Renomeado', sortOrder: -1 }, factor];
    const current = associationFor(build(renamed, entries, next), factor.id, result.id)!;
    const currentId = insightFeedbackDocumentId(current.key, curationEvidenceVersion(current));
    expect(current.legacyEvidenceVersion).not.toBe(original.legacyEvidenceVersion);
    const decisions = resolveLegacyFeedback([current], renamed, entries, feedback);
    expect(decisions[action].has(currentId)).toBe(true);
    const changedEntries = [...entries,
      { ...factorDay(factor.id, -1, true), localDate: next },
      { ...scaleDay(result.id, -1, 9), localDate: next }];
    const changed = associationFor(build(renamed, changedEntries, next), factor.id, result.id)!;
    expect(resolveLegacyFeedback([changed], renamed, changedEntries, feedback)[action]
      .has(insightFeedbackDocumentId(changed.key, curationEvidenceVersion(changed)))).toBe(false);
    const database = state.db as Firestore;
    expect((await getDocs(collection(database, 'users', uid, 'savedInsights'))).size).toBe(action === 'liked' ? 1 : 0);
  });

  it('accepts a maximum-sized snapshot with a real material version in concurrent likes', async () => {
    const indicators = Array.from({ length: 32 }, (_, i) => exerciseFactor({ id: `factor-${i}` }));
    const entries = indicators.map((indicator, i) => factorDay(indicator.id, 0, i % 2 === 0));
    const insight = portraitOf(build(indicators, entries))!;
    expect(insight.items).toHaveLength(32);
    const description = {
      category: 'é'.repeat(120), sigil: 'é'.repeat(120), headline: 'é'.repeat(800),
      metric: 'é'.repeat(200), basis: 'é'.repeat(400), filtro: 'é'.repeat(400),
      limitation: 'é'.repeat(400), ressalva: 'é'.repeat(400),
      detail: Array.from({ length: 16 }, () => ({ label: 'é'.repeat(80), value: 'é'.repeat(120) }))
    };
    await Promise.all([likeInsight(uid, insight, description, '{{0}}'), likeInsight(uid, insight, description, '{{0}}')]);
    const database = state.db as Firestore;
    const snapshots = await getDocs(collection(database, 'users', uid, 'savedInsights'));
    const feedback = await getDocs(collection(database, 'users', uid, 'insightFeedback'));
    expect(snapshots.size).toBe(1);
    expect(feedback.size).toBe(1);
    expect(snapshots.docs[0].data().indicatorIds).toHaveLength(32);
    expect(snapshots.docs[0].data().detail).toHaveLength(16);
    expect(snapshots.docs[0].data().headline).toBe(description.headline);
    expect(snapshots.docs[0].data().evidenceVersion).toBe(curationEvidenceVersion(insight));
    expect(JSON.parse(snapshots.docs[0].data().evidenceJson).evidenceVersion).toBe(curationEvidenceVersion(insight));
  });

  it('persists material feedback and snapshots for presence, distribution and trend', async () => {
    const factor = exerciseFactor();
    const mood = moodResult();
    const result = energyResult();
    const cases = [
      { indicator: factor, entries: [factorDay(factor.id, 1, true), factorDay(factor.id, 2, false), factorDay(factor.id, 3, true)], find: presenceFor },
      { indicator: mood, entries: [optionDay(mood.id, 1, 'bom'), optionDay(mood.id, 2, 'ruim'), optionDay(mood.id, 3, 'bom')], find: distributionFor },
      { indicator: result, entries: [2, 3, 4, 5, 9, 10, 11, 12].map(i => scaleDay(result.id, i, i < 7 ? 8 : 4)), find: trendFor }
    ];
    const database = state.db as Firestore;
    expect((await getDocs(collection(database, 'users', uid, 'insightFeedback'))).size).toBe(0);
    expect((await getDocs(collection(database, 'users', uid, 'savedInsights'))).size).toBe(0);
    for (const { indicator, entries, find } of cases) {
      const insight = find(build([indicator], entries), indicator.id)!;
      expect(insight).toBeDefined();
      expect(curationEvidenceVersion(insight)).toMatch(/^material1-[0-9a-f]{32}$/);
      await dislikeInsight(uid, insight);
      const rejected = await getDocs(collection(database, 'users', uid, 'insightFeedback'));
      expect(rejected.docs.find(document => document.id === insightFeedbackDocumentId(insight.key, curationEvidenceVersion(insight)))?.data().action).toBe('disliked');
      const description = describeInsight(insight, new Map([[indicator.id, indicator]]), id => id, TODAY);
      await Promise.all([likeInsight(uid, insight, description, '{{0}}'), likeInsight(uid, insight, description, '{{0}}')]);
    }
    const saved = await getDocs(collection(database, 'users', uid, 'savedInsights'));
    const feedback = await getDocs(collection(database, 'users', uid, 'insightFeedback'));
    expect(saved.size).toBe(3);
    expect(feedback.size).toBe(3);
    for (const document of saved.docs) {
      expect(document.data().evidenceVersion).toMatch(/^material1-[0-9a-f]{32}$/);
      expect(JSON.parse(document.data().evidenceJson).evidenceVersion).toBe(document.data().evidenceVersion);
    }
    expect(feedback.docs.every(document => document.data().action === 'liked')).toBe(true);
    const reloaded = await new Promise<import('@features/curation/types').InsightFeedback[]>((resolve, reject) => {
      const unsubscribe = subscribeInsightFeedback(uid, items => { unsubscribe(); resolve(items); }, reject);
    });
    expect(reloaded).toHaveLength(3);
  });

  it('persists rejection across reload, changes only for new evidence, and saves one immutable snapshot', async () => {
    const factor = exerciseFactor();
    const result = energyResult();
    const indicators = [factor, result];
    const entries = Array.from({ length: 16 }, (_, i) => [factorDay(factor.id, i + 1, i % 2 === 0), scaleDay(result.id, i + 1, i % 2 === 0 ? 8 : 4)]).flat();
    const first = associationFor(build(indicators, entries), factor.id, result.id)!;
    const superficial = associationFor(build([{ ...result, name: 'Renomeado' }, factor], entries, addLocalDays(TODAY, 1)), factor.id, result.id)!;
    expect(curationEvidenceVersion(first)).toBe(curationEvidenceVersion(superficial));
    await dislikeInsight(uid, first);
    const feedback = await new Promise<import('@features/curation/types').InsightFeedback[]>((resolve, reject) => {
      const unsubscribe = subscribeInsightFeedback(uid, items => { unsubscribe(); resolve(items); }, reject);
    });
    expect(feedback.map(item => item.id)).toContain(insightFeedbackDocumentId(first.key, curationEvidenceVersion(superficial)));
    const changed = associationFor(build(indicators, [...entries, factorDay(factor.id, 0, true), scaleDay(result.id, 0, 8)]), factor.id, result.id)!;
    expect(curationEvidenceVersion(changed)).not.toBe(curationEvidenceVersion(first));
    const description = describeInsight(changed, new Map(indicators.map(i => [i.id, i])), id => id, TODAY);
    await Promise.all([likeInsight(uid, changed, description, '{{0}} e {{1}}'), likeInsight(uid, changed, description, '{{0}} e {{1}}')]);
    const database = state.db as Firestore;
    const saved = await getDocs(collection(database, 'users', uid, 'savedInsights'));
    expect(saved.size).toBe(1);
    expect(saved.docs[0].data().evidenceVersion).toBe(curationEvidenceVersion(changed));
    expect(JSON.parse(saved.docs[0].data().evidenceJson).evidenceVersion).toBe(curationEvidenceVersion(changed));
    expect((await getDocs(collection(database, 'users', uid, 'insightFeedback'))).size).toBe(2);
    state.db = environment.authenticatedContext('other').firestore();
    await expect(dislikeInsight(uid, changed)).rejects.toThrow();
  });
});
