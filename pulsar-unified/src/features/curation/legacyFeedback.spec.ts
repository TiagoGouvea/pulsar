import { describe, expect, it } from 'vitest';
import { addLocalDays } from '@features/insights/dates';
import { associationFor, build, energyResult, exerciseFactor, factorDay, scaleDay, TODAY } from '@features/insights/fixtures';
import { curationEvidenceVersion, insightFeedbackDocumentId } from './model';
import { resolveLegacyFeedback } from './legacyFeedback';
import type { InsightFeedback } from './types';

describe('legacy decisions', () => {
  it('reconstructs a previous day, preserves superficial changes, and releases a new sample', () => {
    const factor = exerciseFactor();
    const result = energyResult();
    const indicators = [factor, result];
    const entries = Array.from({ length: 16 }, (_, i) => [
      factorDay(factor.id, i + 1, i % 2 === 0), scaleDay(result.id, i + 1, i % 2 === 0 ? 8 : 4)
    ]).flat();
    const initial = associationFor(build(indicators, entries), factor.id, result.id)!;
    const feedback: InsightFeedback = {
      id: insightFeedbackDocumentId(initial.key, initial.legacyEvidenceVersion!),
      hypothesisKey: initial.key, evidenceVersion: initial.legacyEvidenceVersion!, action: 'disliked',
      createdAt: new Date(2026, 10, 20, 12).toISOString()
    };
    const next = addLocalDays(TODAY, 1);
    const renamed = [{ ...result, name: 'Outro', sortOrder: -1 }, factor];
    const unchanged = associationFor(build(renamed, entries, next), factor.id, result.id)!;
    const id = insightFeedbackDocumentId(unchanged.key, curationEvidenceVersion(unchanged));
    expect(unchanged.legacyEvidenceVersion).not.toBe(initial.legacyEvidenceVersion);
    expect(resolveLegacyFeedback([unchanged], renamed, entries, [feedback]).disliked.has(id)).toBe(true);
    const newEntries = [...entries, factorDay(factor.id, -1, true), scaleDay(result.id, -1, 9)];
    const changed = associationFor(build(renamed, newEntries, next), factor.id, result.id)!;
    const changedId = insightFeedbackDocumentId(changed.key, curationEvidenceVersion(changed));
    expect(changedId).not.toBe(id);
    expect(resolveLegacyFeedback([changed], renamed, newEntries, [feedback]).disliked.has(changedId)).toBe(false);
    const liked = { ...feedback, action: 'liked' as const };
    expect(resolveLegacyFeedback([unchanged], renamed, entries, [liked]).liked.has(id)).toBe(true);
    expect(resolveLegacyFeedback([changed], renamed, newEntries, [liked]).liked.has(changedId)).toBe(false);
    expect(resolveLegacyFeedback([unchanged], renamed, entries, []).disliked.size).toBe(0);
  });

  it('releases a changed eligible sample when a persisted legacy dislike cannot be reconstructed', () => {
    const indicators = [exerciseFactor(), energyResult()];
    const initialEntries = Array.from({ length: 16 }, (_, i) => [
      factorDay('exe', i + 1, i % 2 === 0), scaleDay('ene', i + 1, i % 2 === 0 ? 8 : 0)
    ]).flat();
    const initial = associationFor(build(indicators, initialEntries), 'exe', 'ene')!;
    const feedback: InsightFeedback = {
      id: insightFeedbackDocumentId(initial.key, initial.legacyEvidenceVersion!),
      hypothesisKey: initial.key, evidenceVersion: initial.legacyEvidenceVersion!, action: 'disliked',
      createdAt: new Date(2026, 10, 20, 12).toISOString()
    };
    const removed = initialEntries.find(entry => entry.indicatorId === 'exe' && entry.localDate === addLocalDays(TODAY, -2))!;
    const changedEntries = [
      ...initialEntries.filter(entry => entry.id !== removed.id),
      factorDay('exe', 0, false), scaleDay('ene', 0, 0)
    ];
    const reconstructed = associationFor(build(indicators, changedEntries), 'exe', 'ene')!;
    expect(reconstructed.legacyEvidenceVersion).not.toBe(feedback.evidenceVersion);
    expect(curationEvidenceVersion(reconstructed)).not.toBe(curationEvidenceVersion(initial));
    expect(reconstructed.rule).toBe('booleanFactorScale010Result');
    if (reconstructed.rule !== 'booleanFactorScale010Result') throw new Error('Unexpected association rule');
    expect(reconstructed.pairedDays).toBe(16);
    expect(reconstructed.trueDays).toBe(8);
    expect(reconstructed.falseDays).toBe(8);
    expect(reconstructed.trueResultMean).toBe(8);
    expect(reconstructed.falseResultMean).toBe(0);
    const id = insightFeedbackDocumentId(reconstructed.key, curationEvidenceVersion(reconstructed));
    expect(resolveLegacyFeedback([reconstructed], indicators, changedEntries, [feedback]).disliked.has(id)).toBe(false);
    expect(resolveLegacyFeedback([reconstructed], indicators, changedEntries, []).disliked.has(id)).toBe(false);

    const sparse = changedEntries.filter(entry => entry.indicatorId !== 'exe' || entry.localDate > addLocalDays(TODAY, -13));
    expect(associationFor(build(indicators, sparse), 'exe', 'ene')).toBeUndefined();
  });

  it('does not permanently suppress an unresolved legacy dislike without treating an unknown like as equivalent', () => {
    const indicators = [exerciseFactor(), energyResult()];
    const entries = Array.from({ length: 16 }, (_, i) => [factorDay('exe', i + 1, i % 2 === 0), scaleDay('ene', i + 1, i % 2 === 0 ? 8 : 4)]).flat();
    const insight = associationFor(build(indicators, entries), 'exe', 'ene')!;
    const id = insightFeedbackDocumentId(insight.key, curationEvidenceVersion(insight));
    const feedback: InsightFeedback = { id: 'old', hypothesisKey: insight.key, evidenceVersion: 'unknown', action: 'disliked', createdAt: 'invalid' };
    expect(resolveLegacyFeedback([insight], indicators, entries, [feedback]).disliked.has(id)).toBe(false);
    expect(resolveLegacyFeedback([insight], indicators, entries, [{ ...feedback, action: 'liked' }]).liked.has(id)).toBe(false);
  });
});
