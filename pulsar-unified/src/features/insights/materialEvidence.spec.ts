import { describe, expect, it } from 'vitest';
import { curationEvidenceVersion, insightFeedbackDocumentId } from '@features/curation/model';
import { addLocalDays } from './dates';
import {
  associationFor, build, comparisonFor, day, distributionFor, energyResult, exerciseFactor,
  factorDay, moodResult, optionDay, portraitOf, presenceFor, scaleDay, TODAY, trendFor
} from './fixtures';
import type { Entry } from '@features/entries/types';

const factor = exerciseFactor();
const result = energyResult();
const sample = () => Array.from({ length: 16 }, (_, i) => [
  factorDay(factor.id, i + 1, i % 2 === 0),
  scaleDay(result.id, i + 1, i % 2 === 0 ? 8 : 4)
]).flat();
const association = (entries: Entry[], today = TODAY, indicators = [factor, result]) => {
  const found = associationFor(build(indicators, entries, today), factor.id, result.id);
  expect(found).toBeDefined();
  return found!;
};

describe('material curation identity', () => {
  it('ignores labels, ordering, presentation version, unpaired data and a clock advance', () => {
    const entries = sample();
    const first = association(entries);
    const superficial = association([...entries, factorDay(factor.id, 0, true)], addLocalDays(TODAY, 1), [
      { ...result, name: 'Outro nome', sortOrder: -10 }, { ...factor, name: 'Outro fator', sortOrder: 90 }
    ]);
    expect(first.pairedDays).toBe(16);
    expect(first.rule).toBe('booleanFactorScale010Result');
    if (first.rule === 'booleanFactorScale010Result') expect(first.difference).toBe(4);
    expect(curationEvidenceVersion(superficial)).toBe(curationEvidenceVersion(first));
    expect(curationEvidenceVersion({ ...first, evidenceVersion: 'frase nova' })).toBe(curationEvidenceVersion(first));
    expect(insightFeedbackDocumentId(first.key, curationEvidenceVersion(first))).toBe(
      insightFeedbackDocumentId(superficial.key, curationEvidenceVersion(superficial))
    );
  });

  it('changes for a new paired day or changed value, including equal means and counts', () => {
    const entries = sample();
    const first = association(entries);
    const extra = association([...entries, factorDay(factor.id, 0, true), scaleDay(result.id, 0, 8)]);
    expect(curationEvidenceVersion(extra)).not.toBe(curationEvidenceVersion(first));
    const changed = entries.map(item => item.indicatorId === result.id && item.localDate === day(1)
      ? { ...item, value: { number: 9 } } : item.indicatorId === result.id && item.localDate === day(3)
        ? { ...item, value: { number: 7 } } : item);
    const second = association(changed);
    expect(second.pairedDays).toBe(first.pairedDays);
    expect(curationEvidenceVersion(second)).not.toBe(curationEvidenceVersion(first));
  });

  it('tracks explicit boolean answers by day even when presence counts stay equal', () => {
    const entries = [factorDay(factor.id, 1, true), factorDay(factor.id, 2, false), factorDay(factor.id, 3, true)];
    const first = presenceFor(build([factor], entries), factor.id)!;
    const renamed = presenceFor(build([{ ...factor, name: 'Outro', sortOrder: 1 }], entries.slice().reverse(), addLocalDays(TODAY, 1)), factor.id)!;
    const swapped = [factorDay(factor.id, 1, false), factorDay(factor.id, 2, true), entries[2]];
    const second = presenceFor(build([factor], swapped), factor.id)!;
    expect([first.daysWithAnswer, first.daysTrue]).toEqual([3, 2]);
    expect([second.daysWithAnswer, second.daysTrue]).toEqual([3, 2]);
    expect(curationEvidenceVersion(renamed)).toBe(curationEvidenceVersion(first));
    expect(curationEvidenceVersion(second)).not.toBe(curationEvidenceVersion(first));
    const moved = [entries[0], entries[1], factorDay(factor.id, 4, true)];
    expect(curationEvidenceVersion(presenceFor(build([factor], moved), factor.id)!)).not.toBe(curationEvidenceVersion(first));
    expect(presenceFor(build([factor], []), factor.id)).toBeUndefined();
  });

  it('tracks ordinal values and days independently of equal distributions and presentation order', () => {
    const mood = moodResult();
    const entries = [optionDay(mood.id, 1, 'bom'), optionDay(mood.id, 2, 'ruim'), optionDay(mood.id, 3, 'bom')];
    const first = distributionFor(build([mood], entries), mood.id)!;
    const reordered = { ...mood, name: 'Mudou', options: mood.options!.map(o => ({ ...o, order: -o.order })) };
    const superficial = distributionFor(build([reordered], entries.slice().reverse(), addLocalDays(TODAY, 1)), mood.id)!;
    const changed = distributionFor(build([mood], [optionDay(mood.id, 1, 'ruim'), optionDay(mood.id, 2, 'bom'), entries[2]]), mood.id)!;
    expect(first.daysWithAnswer).toBe(3);
    expect(changed.counts).toEqual(first.counts);
    expect(curationEvidenceVersion(superficial)).toBe(curationEvidenceVersion(first));
    expect(curationEvidenceVersion(changed)).not.toBe(curationEvidenceVersion(first));
    const moved = [entries[0], entries[1], optionDay(mood.id, 4, 'bom')];
    expect(curationEvidenceVersion(distributionFor(build([mood], moved), mood.id)!)).not.toBe(curationEvidenceVersion(first));
  });

  it('tracks trend values, dates and window groups without changing the numeric results', () => {
    const offsets = [2, 3, 4, 5, 9, 10, 11, 12];
    const entries = offsets.map(offset => scaleDay(result.id, offset, offset < 7 ? 8 : 4));
    const first = trendFor(build([result], entries), result.id)!;
    const superficial = trendFor(build([{ ...result, name: 'Outro' }], [...entries.slice().reverse(), scaleDay(result.id, 20, 0)], addLocalDays(TODAY, 1)), result.id)!;
    const changed = entries.map(e => e.localDate === day(2) ? { ...e, value: { number: 9 } }
      : e.localDate === day(3) ? { ...e, value: { number: 7 } } : e);
    const second = trendFor(build([result], changed), result.id)!;
    expect([first.previous.days, first.previous.mean, first.current.days, first.current.mean, first.difference, first.threshold])
      .toEqual([4, 4, 4, 8, 4, 1]);
    expect([second.previous.mean, second.current.mean, second.difference]).toEqual([4, 8, 4]);
    expect(curationEvidenceVersion(superficial)).toBe(curationEvidenceVersion(first));
    expect(curationEvidenceVersion(second)).not.toBe(curationEvidenceVersion(first));
    const moved = entries.map(e => e.localDate === day(2) ? scaleDay(result.id, 1, 8) : e);
    expect(curationEvidenceVersion(trendFor(build([result], moved), result.id)!)).not.toBe(curationEvidenceVersion(first));
    const groupEntries = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12].map(offset => scaleDay(result.id, offset, offset < 7 ? 8 : 4));
    const before = trendFor(build([result], groupEntries), result.id)!;
    const after = trendFor(build([result], groupEntries, addLocalDays(TODAY, 1)), result.id)!;
    expect(curationEvidenceVersion(after)).not.toBe(curationEvidenceVersion(before));
    expect(trendFor(build([result], entries.slice(0, 6)), result.id)).toBeUndefined();
  });

  it('tracks portrait values and sample independently of indicator order and names', () => {
    const entries = [factorDay(factor.id, 0, false), scaleDay(result.id, 0, 0)];
    const first = portraitOf(build([factor, result], entries))!;
    const reordered = portraitOf(build([{ ...result, name: 'Outra', sortOrder: 1 }, { ...factor, sortOrder: 50 }], entries.slice().reverse()))!;
    const changed = portraitOf(build([factor, result], [factorDay(factor.id, 0, true), entries[1]]))!;
    expect(first.entryCount).toBe(2);
    expect(curationEvidenceVersion(reordered)).toBe(curationEvidenceVersion(first));
    expect(curationEvidenceVersion(changed)).not.toBe(curationEvidenceVersion(first));
  });

  it('tracks the two comparison values while ignoring older unused data', () => {
    const entries = [scaleDay(result.id, 1, 0), scaleDay(result.id, 2, 4)];
    const first = comparisonFor(build([result], entries), result.id)!;
    const older = comparisonFor(build([result], [...entries, scaleDay(result.id, 3, 7)]), result.id)!;
    const changed = comparisonFor(build([result], [scaleDay(result.id, 1, 1), entries[1]]), result.id)!;
    expect(first.numericDelta).toBe(-4);
    expect(curationEvidenceVersion(older)).toBe(curationEvidenceVersion(first));
    expect(curationEvidenceVersion(changed)).not.toBe(curationEvidenceVersion(first));
  });

  it('does not create an association from sparse or unpaired answers and keeps selection stateless', () => {
    const entries = sample();
    expect(associationFor(build([factor, result], entries.slice(0, 20)), factor.id, result.id)).toBeUndefined();
    expect(associationFor(build([factor, result], entries.filter(item => item.indicatorId === factor.id)), factor.id, result.id)).toBeUndefined();
    expect(build([factor, result], entries)).toEqual(build([factor, result], entries));
    const selected = build([factor, result], entries).insights;
    expect(new Set(selected.map(item => item.key)).size).toBe(selected.length);
  });
});
