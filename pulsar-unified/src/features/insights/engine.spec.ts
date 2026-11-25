import { describe, expect, it } from 'vitest';
import type { Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import { addLocalDays } from './dates';
import { buildInsights, selectInsights } from './engine';
import {
  meetsBooleanAssociationSample,
  meetsBooleanBooleanAssociation,
  meetsBooleanFreeNumericAssociation,
  meetsBooleanScale010Association,
  meetsFreeNumericTrend,
  meetsNumericAssociationRho,
  meetsNumericAssociationSample,
  meetsScale010Trend,
  meetsTrendCoverage,
  spearmanRho,
  MAX_INSIGHT_CARDS
} from './statistics';
import type { Insight, SelectedInsights } from './types';
import { ANALYSIS_WINDOW_DAYS } from './types';
import {
  associationFor,
  boolDay,
  booleanScaleScenario,
  build,
  coffeeFactor,
  comparisonFor,
  day,
  distributionFor,
  energyResult,
  entry,
  exerciseFactor,
  factorDay,
  factorNumberDay,
  factorNumbersDay,
  iso,
  moodResult,
  numberDay,
  optionDay,
  portraitOf,
  presenceFor,
  range,
  scaleDay,
  scaleValuesDay,
  TODAY,
  trendFor,
  weightResult
} from './fixtures';

describe('threshold predicates', () => {
  it('trend coverage includes exactly four valid days per window', () => {
    expect(meetsTrendCoverage(3, 4)).toBe(false);
    expect(meetsTrendCoverage(4, 3)).toBe(false);
    expect(meetsTrendCoverage(4, 4)).toBe(true);
    expect(meetsTrendCoverage(7, 7)).toBe(true);
  });

  it('scale 0-10 trend threshold is exactly 1 point', () => {
    expect(meetsScale010Trend(0.99)).toBe(false);
    expect(meetsScale010Trend(1)).toBe(true);
    expect(meetsScale010Trend(1.01)).toBe(true);
  });

  it('free numeric trend threshold is 0.8 sample standard deviations', () => {
    expect(meetsFreeNumericTrend(0.79, 1)).toBe(false);
    expect(meetsFreeNumericTrend(0.8, 1)).toBe(true);
    expect(meetsFreeNumericTrend(0.81, 1)).toBe(true);
    expect(meetsFreeNumericTrend(5, 0)).toBe(false);
    expect(meetsFreeNumericTrend(5, null)).toBe(false);
  });

  it('boolean association sample requires 14 paired days with 5 per group', () => {
    expect(meetsBooleanAssociationSample(13, 5, 5)).toBe(false);
    expect(meetsBooleanAssociationSample(14, 4, 5)).toBe(false);
    expect(meetsBooleanAssociationSample(14, 5, 4)).toBe(false);
    expect(meetsBooleanAssociationSample(14, 5, 5)).toBe(true);
    expect(meetsBooleanAssociationSample(20, 10, 10)).toBe(true);
  });

  it('boolean factor x scale 0-10 difference threshold is exactly 1.5 points', () => {
    expect(meetsBooleanScale010Association(1.49)).toBe(false);
    expect(meetsBooleanScale010Association(1.5)).toBe(true);
    expect(meetsBooleanScale010Association(1.51)).toBe(true);
  });

  it('boolean factor x free numeric difference threshold is 0.8 standard deviations', () => {
    expect(meetsBooleanFreeNumericAssociation(0.79, 1)).toBe(false);
    expect(meetsBooleanFreeNumericAssociation(0.8, 1)).toBe(true);
    expect(meetsBooleanFreeNumericAssociation(0.81, 1)).toBe(true);
    expect(meetsBooleanFreeNumericAssociation(9, 0)).toBe(false);
    expect(meetsBooleanFreeNumericAssociation(9, null)).toBe(false);
  });

  it('numeric association sample requires 16 paired days and 4 distinct values', () => {
    expect(meetsNumericAssociationSample(15, 4, 4)).toBe(false);
    expect(meetsNumericAssociationSample(16, 3, 4)).toBe(false);
    expect(meetsNumericAssociationSample(16, 4, 3)).toBe(false);
    expect(meetsNumericAssociationSample(16, 4, 4)).toBe(true);
    expect(meetsNumericAssociationSample(20, 5, 5)).toBe(true);
  });

  it('numeric association rho threshold is exactly 0.55 in absolute value', () => {
    expect(meetsNumericAssociationRho(0.549)).toBe(false);
    expect(meetsNumericAssociationRho(0.55)).toBe(true);
    expect(meetsNumericAssociationRho(0.56)).toBe(true);
    expect(meetsNumericAssociationRho(-0.549)).toBe(false);
    expect(meetsNumericAssociationRho(-0.55)).toBe(true);
    expect(meetsNumericAssociationRho(-0.56)).toBe(true);
  });

  it('boolean x boolean threshold is exactly 25 percentage points', () => {
    expect(meetsBooleanBooleanAssociation(24.9)).toBe(false);
    expect(meetsBooleanBooleanAssociation(25)).toBe(true);
    expect(meetsBooleanBooleanAssociation(25.1)).toBe(true);
  });
});

describe('spearman with ties', () => {
  it('uses average ranks for ties instead of sequential positions', () => {
    // Average ranks give 4/sqrt(20) ~ 0.894; sequential tie positions would give 0.6.
    const rho = spearmanRho([1, 1, 2, 2], [2, 1, 4, 3]);
    expect(rho).not.toBeNull();
    expect(rho as number).toBeCloseTo(4 / Math.sqrt(20), 12);
  });

  it('reaches 1 when both series share the same tie structure', () => {
    expect(spearmanRho([1, 1, 2, 2], [7, 7, 9, 9])).toBeCloseTo(1, 12);
    expect(spearmanRho([1, 1, 2, 2, 3, 3], [5, 5, 8, 8, 9, 9])).toBeCloseTo(1, 12);
  });

  it('rejects constant series without dividing by zero', () => {
    expect(spearmanRho([5, 5, 5, 5], [1, 2, 3, 4])).toBeNull();
    expect(spearmanRho([1, 2, 3, 4], [5, 5, 5, 5])).toBeNull();
    expect(spearmanRho([1], [1])).toBeNull();
  });
});

describe('rolling window and aggregation integration', () => {
  it('keeps a window-edge association today and drops it on the next day', () => {
    const trueValues = [8, 8, 8, 8, 8];
    const falseValues = [6, 6, 6, 6, 6, 6, 6, 6, 6];
    // 14 paired days sitting on the oldest edge: day(29)..day(16).
    const edgeScenario = booleanScaleScenario(trueValues, falseValues, [], { startOffset: 16 });
    const today = build(edgeScenario.indicators, edgeScenario.entries);
    expect(today.windowDays).toHaveLength(ANALYSIS_WINDOW_DAYS);
    expect(today.windowDays[0]).toBe(day(29));
    expect(associationFor(today, 'exe', 'ene')).toBeDefined();

    const advanced = build(
      edgeScenario.indicators,
      edgeScenario.entries,
      addLocalDays(TODAY, 1)
    );
    // The opening of the new day drops day(29) from the window: 13 paired days left.
    expect(associationFor(advanced, 'exe', 'ene')).toBeUndefined();
  });

  it('pairs days by the aggregated value, not by individual events', () => {
    // Coffee sums two events per day (i + 10 would be constant with `last`).
    const entries: Entry[] = [];
    const offsets = range(15, 0);
    for (const offset of offsets) {
      const value = 16 - offset; // 1..16, strictly increasing towards today
      // The daily sum is `value`; with `last` alone the factor would be constant 0.
      entries.push(...factorNumbersDay('caf', offset, [value, 0]));
      entries.push(numberDay('peso', offset, value));
    }
    const selected = build([coffeeFactor(), weightResult()], entries);
    const association = associationFor(selected, 'caf', 'peso');
    expect(association).toBeDefined();
    expect(association?.rule).toBe('numericFactorNumericResult');
    expect(association?.rho).toBe(1);
  });

  it('uses the mean aggregation for multiple scale events per day', () => {
    const entries: Entry[] = [];
    for (const offset of range(13, 0)) {
      const isTrueGroup = offset > 4;
      entries.push(factorDay('exe', offset, isTrueGroup));
      // Mean 7 on true days, 5 on false days; `last` alone would give 6 on both.
      entries.push(...scaleValuesDay('ene', offset, isTrueGroup ? [8, 6] : [4, 6]));
    }
    const selected = build([exerciseFactor(), energyResult()], entries);
    const association = associationFor(selected, 'exe', 'ene');
    expect(association).toBeDefined();
    expect(association?.trueResultMean).toBe(7);
    expect(association?.falseResultMean).toBe(5);
  });

  it('uses the last aggregation with timestamp order for multiple numeric events', () => {
    const entries: Entry[] = [];
    for (const offset of range(15, 0)) {
      const value = 16 - offset; // 1..16
      // Last event of the day is `value`; the first one would invert the order.
      entries.push(...factorNumbersDay('caf', offset, [11 - value, value]));
      entries.push(numberDay('peso', offset, value));
    }
    const selected = build(
      [coffeeFactor({ dailyAggregation: 'last' }), weightResult()],
      entries
    );
    const association = associationFor(selected, 'caf', 'peso');
    expect(association).toBeDefined();
    expect(association?.rho).toBe(1);
  });

  it('uses presence (any) for multiple boolean events per day', () => {
    const entries: Entry[] = [];
    for (const offset of range(13, 0)) {
      const isTrueGroup = offset > 4;
      // Any `true` on true-group days even though the last event is `false`;
      // with `last` every day would aggregate to false and no group would exist.
      entries.push(
        entry({
          indicatorId: 'exe',
          localDate: day(offset),
          recordedAt: iso(day(offset), 9),
          valueType: 'boolean',
          value: { boolean: isTrueGroup }
        }),
        entry({
          indicatorId: 'exe',
          localDate: day(offset),
          recordedAt: iso(day(offset), 10),
          valueType: 'boolean',
          value: { boolean: false }
        }),
        boolDay('dor', offset, isTrueGroup)
      );
    }
    const headache = energyResult({
      id: 'dor',
      name: 'Dor de cabeça',
      abbreviation: 'DOR',
      valueType: 'boolean',
      scale: undefined,
      frequency: 'single_per_day',
      dailyAggregation: undefined
    });
    const selected = build([exerciseFactor({ frequency: 'multiple_per_day', dailyAggregation: 'any' }), headache], entries);
    const association = associationFor(selected, 'exe', 'dor');
    expect(association).toBeDefined();
    expect(association?.rule).toBe('booleanFactorBooleanResult');
  });
});

describe('absence, zero and explicit false stay distinct', () => {
  it('counts explicit false answers in the false group', () => {
    const { indicators, entries } = booleanScaleScenario([8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const selected = build(indicators, entries);
    const association = associationFor(selected, 'exe', 'ene');
    expect(association).toBeDefined();
    expect(association?.trueDays).toBe(5);
    expect(association?.falseDays).toBe(9);
  });

  it('never treats a missing factor answer as false', () => {
    // Result on 14 days, factor answer only on the 5 true days.
    const entries: Entry[] = [];
    const offsets = range(13, 0);
    for (let index = 0; index < offsets.length; index += 1) {
      const offset = offsets[index];
      entries.push(scaleDay('ene', offset, index < 5 ? 8 : 6));
      if (index < 5) entries.push(factorDay('exe', offset, true));
    }
    const selected = build([exerciseFactor(), energyResult()], entries);
    const association = associationFor(selected, 'exe', 'ene');
    expect(association).toBeUndefined();
  });

  it('pairs only days where both series have a value', () => {
    const { indicators, entries } = booleanScaleScenario(
      [8, 8, 8, 8, 8],
      [6, 6, 6, 6, 6, 6, 6, 6, 6],
      [7, 7, 7, 7, 7, 7]
    );
    const selected = build(indicators, entries);
    const association = associationFor(selected, 'exe', 'ene');
    expect(association).toBeDefined();
    expect(association?.pairedDays).toBe(14);
  });

  it('uses explicit zero as a valid value inside the mean', () => {
    const { indicators, entries } = booleanScaleScenario(
      [10, 10, 10, 10, 0],
      [6, 6, 6, 6, 6, 6, 6, 6, 6]
    );
    const selected = build(indicators, entries);
    const association = associationFor(selected, 'exe', 'ene');
    expect(association).toBeDefined();
    expect(association?.trueResultMean).toBe(8);
  });
});

describe('day portrait', () => {
  it('requires at least one record on the day', () => {
    const entries = [scaleDay('ene', 1, 7)];
    const selected = build([energyResult()], entries);
    expect(portraitOf(selected)).toBeUndefined();

    const withToday = [...entries, scaleDay('ene', 0, 8)];
    const portrait = portraitOf(build([energyResult()], withToday));
    expect(portrait).toBeDefined();
    expect(portrait?.items.map((item) => item.indicatorId)).toEqual(['ene']);
  });

  it('aggregates multiple events of the day into a single portrait item', () => {
    const entries = [
      ...scaleValuesDay('ene', 0, [6, 8]),
      factorDay('exe', 0, true)
    ];
    const portrait = portraitOf(build([exerciseFactor(), energyResult()], entries));
    expect(portrait).toBeDefined();
    expect(portrait?.entryCount).toBe(3);
    expect(portrait?.items).toHaveLength(2);
    const energyItem = portrait?.items.find((item) => item.indicatorId === 'ene');
    expect(energyItem?.aggregate.value).toEqual({ number: 7 });
    expect(energyItem?.aggregate.count).toBe(2);
  });
});

describe('comparison between days', () => {
  it('requires two days with comparable measures', () => {
    const oneDay = build([energyResult()], [scaleDay('ene', 0, 7)]);
    expect(comparisonFor(oneDay, 'ene')).toBeUndefined();

    const twoDays = build([energyResult()], [scaleDay('ene', 1, 5), scaleDay('ene', 0, 7)]);
    const comparison = comparisonFor(twoDays, 'ene');
    expect(comparison).toBeDefined();
    expect(comparison?.previous.day).toBe(day(1));
    expect(comparison?.current.day).toBe(day(0));
    expect(comparison?.numericDelta).toBe(2);
  });

  it('compares the two most recent valid days', () => {
    const entries = [
      scaleDay('ene', 5, 1),
      scaleDay('ene', 2, 3),
      scaleDay('ene', 0, 9)
    ];
    const comparison = comparisonFor(build([energyResult()], entries), 'ene');
    expect(comparison?.previous.day).toBe(day(2));
    expect(comparison?.current.day).toBe(day(0));
  });

  it('drops the comparison when the same indicator has an eligible trend', () => {
    const entries: Entry[] = [];
    for (const offset of range(10, 7)) entries.push(scaleDay('ene', offset, 4));
    for (const offset of range(3, 0)) entries.push(scaleDay('ene', offset, 8));
    const selected = build([energyResult()], entries);
    expect(trendFor(selected, 'ene')).toBeDefined();
    expect(comparisonFor(selected, 'ene')).toBeUndefined();
  });

  it('compares boolean and ordinal values without inventing numbers', () => {
    const booleanComparison = comparisonFor(
      build([exerciseFactor()], [factorDay('exe', 1, false), factorDay('exe', 0, true)]),
      'exe'
    );
    expect(booleanComparison?.numericDelta).toBeNull();

    const ordinalComparison = comparisonFor(
      build(
        [moodResult()],
        [optionDay('humor', 1, 'regular'), optionDay('humor', 0, 'bom')]
      ),
      'humor'
    );
    expect(ordinalComparison?.numericDelta).toBeNull();
  });
});

describe('boolean presence and ordinal distribution', () => {
  it('summarizes explicit answers of a boolean indicator', () => {
    const entries = [
      factorDay('exe', 3, true),
      factorDay('exe', 2, false),
      factorDay('exe', 1, true),
      factorDay('exe', 0, false)
    ];
    const presence = presenceFor(build([exerciseFactor()], entries), 'exe');
    expect(presence).toBeDefined();
    expect(presence?.daysWithAnswer).toBe(4);
    expect(presence?.daysTrue).toBe(2);
  });

  it('skips the presence summary for a single answered day', () => {
    const entries = [factorDay('exe', 0, true)];
    expect(presenceFor(build([exerciseFactor()], entries), 'exe')).toBeUndefined();
  });

  it('builds the ordinal distribution in declared option order', () => {
    const entries = [
      optionDay('humor', 2, 'bom'),
      optionDay('humor', 1, 'bom'),
      optionDay('humor', 0, 'regular')
    ];
    const distribution = distributionFor(build([moodResult()], entries), 'humor');
    expect(distribution).toBeDefined();
    expect(distribution?.daysWithAnswer).toBe(3);
    expect(distribution?.counts).toEqual([
      { optionId: 'regular', count: 1 },
      { optionId: 'bom', count: 2 }
    ]);
  });
});

describe('trend of a result', () => {
  function trendScenario(previous: number[], current: number[], result: Indicator): Entry[] {
    const entries: Entry[] = [];
    previous.forEach((value, index) => {
      entries.push(scaleDay(result.id, 10 - index, value));
    });
    current.forEach((value, index) => {
      entries.push(scaleDay(result.id, 3 - index, value));
    });
    return entries;
  }

  it('uses the two consecutive 7-day windows ending today', () => {
    const entries = trendScenario([6, 6, 6, 6], [7, 7, 7, 7], energyResult());
    const trend = trendFor(build([energyResult()], entries), 'ene');
    expect(trend).toBeDefined();
    expect(trend?.previous.from).toBe(day(13));
    expect(trend?.previous.to).toBe(day(7));
    expect(trend?.current.from).toBe(day(6));
    expect(trend?.current.to).toBe(day(0));
  });

  it('requires at least four valid days in each window', () => {
    const sparse = trendFor(
      build([energyResult()], trendScenario([6, 6, 6, 6], [10, 10, 10], energyResult())),
      'ene'
    );
    expect(sparse).toBeUndefined();

    const enough = trendFor(
      build([energyResult()], trendScenario([6, 6, 6, 6], [10, 10, 10, 10], energyResult())),
      'ene'
    );
    expect(enough).toBeDefined();
  });

  it('applies the 1-point rule around the threshold', () => {
    const below = trendFor(
      build([energyResult()], trendScenario([6, 6, 6, 6], [6.9, 6.9, 6.9, 6.9], energyResult())),
      'ene'
    );
    expect(below).toBeUndefined();

    const equal = trendFor(
      build([energyResult()], trendScenario([6, 6, 6, 6], [7, 7, 7, 7], energyResult())),
      'ene'
    );
    expect(equal).toBeDefined();
    expect(equal?.rule).toBe('scale010');
    expect(equal?.difference).toBe(1);

    const above = trendFor(
      build([energyResult()], trendScenario([6, 6, 6, 6], [7.1, 7.1, 7.1, 7.1], energyResult())),
      'ene'
    );
    expect(above).toBeDefined();
  });

  it('applies the 0.8 stdev rule to free numeric results', () => {
    // Noisy data: pooled stdev ~5.37, threshold ~4.3, and the difference of 1 stays below.
    const below = trendFor(
      build([weightResult()], trendScenario([0, 10, 0, 10], [1, 11, 1, 11], weightResult())),
      'peso'
    );
    expect(below).toBeUndefined();

    // Clustered data: pooled stdev ~2.67, threshold ~2.14 and the difference of 5 is above.
    const above = trendFor(
      build([weightResult()], trendScenario([4, 4, 4, 4], [9, 9, 9, 9], weightResult())),
      'peso'
    );
    expect(above).toBeDefined();
    expect(above?.rule).toBe('freeNumeric');
    expect(above?.standardDeviation).toBeGreaterThan(0);
  });

  it('never displays a free numeric trend with zero deviation', () => {
    const trend = trendFor(
      build([weightResult()], trendScenario([5, 5, 5, 5], [5, 5, 5, 5], weightResult())),
      'peso'
    );
    expect(trend).toBeUndefined();
  });

  it('treats scales other than 0-10 as free numeric', () => {
    const wide = energyResult({
      scale: { min: 0, max: 100, step: 5 },
      dailyAggregation: 'mean'
    });
    const entries = trendScenario([50, 50, 50, 50], [80, 80, 80, 80], wide);
    const trend = trendFor(build([wide], entries), 'ene');
    expect(trend).toBeDefined();
    expect(trend?.rule).toBe('freeNumeric');
  });

  it('does not create trends for factors', () => {
    const factorScale = energyResult({ id: 'int', group: 'factor', name: 'Intensidade', abbreviation: 'INT' });
    const entries = trendScenario([6, 6, 6, 6], [9, 9, 9, 9], factorScale);
    expect(trendFor(build([factorScale], entries), 'int')).toBeUndefined();
  });
});

describe('boolean factor x result associations', () => {
  it('applies the 1.5-point rule around the threshold', () => {
    const below = booleanScaleScenario([7.4, 7.4, 7.4, 7.4, 7.4], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    expect(associationFor(build(below.indicators, below.entries), 'exe', 'ene')).toBeUndefined();

    const equal = booleanScaleScenario([7.5, 7.5, 7.5, 7.5, 7.5], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const equalAssociation = associationFor(build(equal.indicators, equal.entries), 'exe', 'ene');
    expect(equalAssociation).toBeDefined();
    expect(equalAssociation?.difference).toBe(1.5);
    expect(equalAssociation?.threshold).toBe(1.5);

    const above = booleanScaleScenario([7.6, 7.6, 7.6, 7.6, 7.6], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    expect(associationFor(build(above.indicators, above.entries), 'exe', 'ene')).toBeDefined();
  });

  it('requires 14 paired days with 5 days per explicit group', () => {
    const paired13 = booleanScaleScenario([8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6, 6]);
    expect(associationFor(build(paired13.indicators, paired13.entries), 'exe', 'ene'))
      .toBeUndefined();

    const true4 = booleanScaleScenario([8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6]);
    expect(associationFor(build(true4.indicators, true4.entries), 'exe', 'ene')).toBeUndefined();

    const false4 = booleanScaleScenario([8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6, 6]);
    expect(associationFor(build(false4.indicators, false4.entries), 'exe', 'ene')).toBeUndefined();

    const valid = booleanScaleScenario([8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const association = associationFor(build(valid.indicators, valid.entries), 'exe', 'ene');
    expect(association).toBeDefined();
    expect(association?.pairedDays).toBe(14);
    expect(association?.trueDays).toBe(5);
    expect(association?.falseDays).toBe(9);

    // The false group may also sit exactly at the limit of 5 explicit days.
    const falseFive = booleanScaleScenario([8, 8, 8, 8, 8, 8, 8, 8, 8], [6, 6, 6, 6, 6]);
    const falseFiveAssociation = associationFor(
      build(falseFive.indicators, falseFive.entries),
      'exe',
      'ene'
    );
    expect(falseFiveAssociation).toBeDefined();
    expect(falseFiveAssociation?.falseDays).toBe(5);
  });

  it('never generates an association from only two days', () => {
    const entries = [factorDay('exe', 1, true), scaleDay('ene', 1, 10), factorDay('exe', 0, false), scaleDay('ene', 0, 0)];
    expect(associationFor(build([exerciseFactor(), energyResult()], entries), 'exe', 'ene'))
      .toBeUndefined();
  });

  it('uses the stdev rule for free numeric results', () => {
    function weightScenario(trueValues: number[], falseValues: number[]): { indicators: Indicator[]; entries: Entry[] } {
      const entries: Entry[] = [];
      const offsets = range(trueValues.length + falseValues.length - 1, 0);
      trueValues.forEach((value, index) => {
        entries.push(factorDay('exe', offsets[index], true));
        entries.push(numberDay('peso', offsets[index], value));
      });
      falseValues.forEach((value, index) => {
        const offset = offsets[trueValues.length + index];
        entries.push(factorDay('exe', offset, false));
        entries.push(numberDay('peso', offset, value));
      });
      return { indicators: [exerciseFactor(), weightResult()], entries };
    }

    // 14 paired days with 7 per group. Noisy data: difference of 1 stays
    // below 0.8 stdev (~2.08).
    const below = weightScenario(
      [70, 72, 68, 74, 66, 71, 69],
      [69, 71, 67, 73, 65, 70, 68]
    );
    expect(associationFor(build(below.indicators, below.entries), 'exe', 'peso')).toBeUndefined();

    // Clustered data: difference of 20 is far above 0.8 stdev (~3.14).
    const above = weightScenario(
      [80, 80, 80, 80, 80, 80, 80],
      [60, 60, 60, 60, 60, 60, 60]
    );
    const association = associationFor(build(above.indicators, above.entries), 'exe', 'peso');
    expect(association).toBeDefined();
    expect(association?.rule).toBe('booleanFactorFreeNumericResult');
    expect(association?.standardDeviation).toBeGreaterThan(0);

    // Constant result series has zero deviation and never displays.
    const constant = weightScenario(
      [70, 70, 70, 70, 70, 70, 70],
      [70, 70, 70, 70, 70, 70, 70]
    );
    expect(associationFor(build(constant.indicators, constant.entries), 'exe', 'peso'))
      .toBeUndefined();
  });

  it('crosses boolean factor with boolean result using percentage points', () => {
    function headacheScenario(
      trueResultValues: boolean[],
      falseResultValues: boolean[]
    ): { indicators: Indicator[]; entries: Entry[] } {
      const headache = energyResult({
        id: 'dor',
        name: 'Dor de cabeça',
        abbreviation: 'DOR',
        valueType: 'boolean',
        scale: undefined,
        frequency: 'single_per_day',
        dailyAggregation: undefined
      });
      const entries: Entry[] = [];
      const offsets = range(trueResultValues.length + falseResultValues.length - 1, 0);
      trueResultValues.forEach((value, index) => {
        entries.push(factorDay('exe', offsets[index], true));
        entries.push(boolDay('dor', offsets[index], value));
      });
      falseResultValues.forEach((value, index) => {
        const offset = offsets[trueResultValues.length + index];
        entries.push(factorDay('exe', offset, false));
        entries.push(boolDay('dor', offset, value));
      });
      return { indicators: [exerciseFactor(), headache], entries };
    }

    const equal = headacheScenario(
      [true, true, true, true, true, true, false, false],
      [true, true, true, true, false, false, false, false]
    );
    // 6/8 (75%) vs 4/8 (50%) -> exactly 25 percentage points.
    const equalAssociation = associationFor(build(equal.indicators, equal.entries), 'exe', 'dor');
    expect(equalAssociation).toBeDefined();
    expect(equalAssociation?.rule).toBe('booleanFactorBooleanResult');
    expect(equalAssociation?.differencePP).toBe(25);

    const below = headacheScenario(
      [true, true, true, true, true, true, false, false],
      [true, true, true, true, true, false, false, false]
    );
    // 6/8 vs 5/8 -> 12.5 percentage points.
    expect(associationFor(build(below.indicators, below.entries), 'exe', 'dor')).toBeUndefined();

    const above = headacheScenario(
      [true, true, true, true, true, true, true, true],
      [false, false, false, false, false, false, false, false]
    );
    // 100% vs 0% -> 100 percentage points.
    expect(associationFor(build(above.indicators, above.entries), 'exe', 'dor')).toBeDefined();

    const paired13 = headacheScenario(
      [true, true, true, true, true, false],
      [false, false, false, false, false, false, false]
    );
    expect(associationFor(build(paired13.indicators, paired13.entries), 'exe', 'dor'))
      .toBeUndefined();
  });
});

describe('numeric factor x numeric result association', () => {
  function numericScenario(
    factorValues: number[],
    resultValues: number[]
  ): { indicators: Indicator[]; entries: Entry[] } {
    const entries: Entry[] = [];
    const offsets = range(factorValues.length - 1, 0);
    factorValues.forEach((value, index) => {
      entries.push(factorNumberDay('caf', offsets[index], value));
      entries.push(numberDay('peso', offsets[index], resultValues[index]));
    });
    return { indicators: [coffeeFactor({ frequency: 'single_per_day', dailyAggregation: undefined }), weightResult({ frequency: 'single_per_day', dailyAggregation: undefined })], entries };
  }

  it('requires 16 paired days', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    const paired15 = numericScenario(values, values);
    expect(associationFor(build(paired15.indicators, paired15.entries), 'caf', 'peso'))
      .toBeUndefined();

    const paired16 = numericScenario([...values, 16], [...values, 16]);
    const association = associationFor(build(paired16.indicators, paired16.entries), 'caf', 'peso');
    expect(association).toBeDefined();
    expect(association?.rho).toBe(1);
  });

  it('requires four distinct values per variable', () => {
    const factor = [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1];
    const result = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
    const scenario = numericScenario(factor, result);
    expect(associationFor(build(scenario.indicators, scenario.entries), 'caf', 'peso'))
      .toBeUndefined();

    // Exactly four distinct values on each variable is enough at the limit.
    const atLimit = [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4];
    const limitScenario = numericScenario(atLimit, atLimit);
    const limitAssociation = associationFor(
      build(limitScenario.indicators, limitScenario.entries),
      'caf',
      'peso'
    );
    expect(limitAssociation).toBeDefined();
    expect(limitAssociation?.distinctFactorValues).toBe(4);
    expect(limitAssociation?.distinctResultValues).toBe(4);
    expect(limitAssociation?.rho).toBeCloseTo(1, 12);
  });

  it('detects negative relations using the absolute rho', () => {
    const factor = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
    const scenario = numericScenario(factor, factor.map((value) => -value));
    const association = associationFor(build(scenario.indicators, scenario.entries), 'caf', 'peso');
    expect(association).toBeDefined();
    expect(association?.rho).toBe(-1);
  });

  it('rejects unrelated series', () => {
    const factor = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
    const scrambled = [8, 3, 12, 1, 15, 6, 9, 2, 14, 5, 11, 4, 16, 7, 10, 13];
    expect(Math.abs(spearmanRho(factor, scrambled) as number)).toBeLessThan(0.55);
    const scenario = numericScenario(factor, scrambled);
    expect(associationFor(build(scenario.indicators, scenario.entries), 'caf', 'peso'))
      .toBeUndefined();
  });

  it('handles heavy ties with average ranks', () => {
    const factor: number[] = [];
    const result: number[] = [];
    for (let value = 1; value <= 10; value += 1) {
      factor.push(value, value);
      result.push(value, value);
    }
    const scenario = numericScenario(factor, result);
    const association = associationFor(build(scenario.indicators, scenario.entries), 'caf', 'peso');
    expect(association).toBeDefined();
    expect(association?.rho).toBeCloseTo(1, 12);
    expect(association?.distinctFactorValues).toBe(10);
    expect(association?.distinctResultValues).toBe(10);
  });

  it('never correlates two factors or two results', () => {
    const entries: Entry[] = [];
    for (const offset of range(15, 0)) {
      const value = 16 - offset;
      entries.push(factorNumberDay('caf', offset, value));
      entries.push(factorNumberDay('q10', offset, value));
      entries.push(numberDay('peso', offset, value));
      entries.push(numberDay('sono', offset, value));
    }
    const indicators = [
      coffeeFactor({ frequency: 'single_per_day', dailyAggregation: undefined }),
      coffeeFactor({ id: 'q10', name: 'Q10', abbreviation: 'Q10', sortOrder: 15, frequency: 'single_per_day', dailyAggregation: undefined }),
      weightResult({ frequency: 'single_per_day', dailyAggregation: undefined }),
      weightResult({ id: 'sono', name: 'Sono', abbreviation: 'SON', sortOrder: 35, frequency: 'single_per_day', dailyAggregation: undefined })
    ];
    const selected = build(indicators, entries);
    expect(associationFor(selected, 'caf', 'q10')).toBeUndefined();
    expect(associationFor(selected, 'peso', 'sono')).toBeUndefined();
    expect(associationFor(selected, 'caf', 'peso')).toBeDefined();
  });
});

describe('ordinal variables and unsupported crossings', () => {
  it('creates no association for ordinal factors or results', () => {
    const entries: Entry[] = [];
    for (const offset of range(15, 0)) {
      const mood = offset % 3 === 0 ? 'bom' : offset % 3 === 1 ? 'regular' : 'ruim';
      entries.push(optionDay('humor', offset, mood));
      entries.push(factorNumberDay('caf', offset, 16 - offset));
      entries.push(scaleDay('ene', offset, 16 - offset > 8 ? 8 : 2));
      entries.push(factorDay('exe', offset, offset % 2 === 0));
    }
    const ordinalFactor = moodResult({ id: 'est', group: 'factor', name: 'Estresse', abbreviation: 'EST' });
    for (const offset of range(15, 0)) {
      entries.push(optionDay('est', offset, offset % 3 === 0 ? 'alto' : offset % 3 === 1 ? 'medio' : 'baixo'));
    }
    const selected = build(
      [moodResult(), ordinalFactor, coffeeFactor({ frequency: 'single_per_day', dailyAggregation: undefined }), energyResult(), exerciseFactor()],
      entries
    );
    expect(associationFor(selected, 'humor', 'ene')).toBeUndefined();
    expect(associationFor(selected, 'exe', 'humor')).toBeUndefined();
    expect(associationFor(selected, 'caf', 'humor')).toBeUndefined();
    expect(associationFor(selected, 'est', 'ene')).toBeUndefined();
  });

  it('creates no association between a numeric factor and a boolean result', () => {
    const entries: Entry[] = [];
    for (const offset of range(15, 0)) {
      entries.push(factorNumberDay('caf', offset, 16 - offset));
      entries.push(boolDay('dor', offset, 16 - offset > 8));
    }
    const headache = energyResult({
      id: 'dor',
      name: 'Dor de cabeça',
      abbreviation: 'DOR',
      valueType: 'boolean',
      scale: undefined,
      frequency: 'single_per_day',
      dailyAggregation: undefined
    });
    const selected = build([coffeeFactor({ frequency: 'single_per_day', dailyAggregation: undefined }), headache], entries);
    expect(associationFor(selected, 'caf', 'dor')).toBeUndefined();
  });

  it('keeps analyzing the history of archived indicators', () => {
    const { indicators, entries } = booleanScaleScenario([8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const archived = indicators.map((item) =>
      item.id === 'exe' ? { ...item, archivedAt: '2026-11-01T00:00:00.000Z' } : item
    );
    const selected = build(archived, entries);
    expect(associationFor(selected, 'exe', 'ene')).toBeDefined();
  });
});

describe('selection and ordering', () => {
  function counts(selected: SelectedInsights): Record<string, number> {
    const tally: Record<string, number> = { factual: 0, trend: 0, association: 0 };
    for (const insight of selected.insights) tally[insight.insightClass] += 1;
    return tally;
  }

  it('selects two associations, two trends and one factual summary', () => {
    const indicators: Indicator[] = [
      exerciseFactor(),
      coffeeFactor({ frequency: 'single_per_day', dailyAggregation: undefined }),
      energyResult(),
      weightResult({ frequency: 'single_per_day', dailyAggregation: undefined }),
      energyResult({ id: 'foc', name: 'Concentração', abbreviation: 'FOC', sortOrder: 60 }),
      weightResult({ id: 'sono', name: 'Sono', abbreviation: 'SON', sortOrder: 70, frequency: 'single_per_day', dailyAggregation: undefined })
    ];
    const entries: Entry[] = [];
    // Association 1: exercise x energy (14 paired days, difference 2).
    for (const offset of range(13, 0)) {
      const isTrue = offset % 2 === 1;
      entries.push(factorDay('exe', offset, isTrue));
      entries.push(scaleDay('ene', offset, isTrue ? 8 : 6));
    }
    // Association 2: coffee x weight (16 paired days, rho 1).
    for (const offset of range(15, 0)) {
      entries.push(factorNumberDay('caf', offset, 16 - offset));
      entries.push(numberDay('peso', offset, 16 - offset));
    }
    // Trends on dedicated results: focus (scale rule) and sleep (stdev rule).
    for (const offset of range(10, 7)) {
      entries.push(scaleDay('foc', offset, 5));
      entries.push(numberDay('sono', offset, 4));
    }
    for (const offset of range(3, 0)) {
      entries.push(scaleDay('foc', offset, 7));
      entries.push(numberDay('sono', offset, 9));
    }

    const selected = build(indicators, entries);
    expect(selected.insights).toHaveLength(MAX_INSIGHT_CARDS);
    const tally = counts(selected);
    expect(tally.association).toBe(2);
    expect(tally.trend).toBe(2);
    expect(tally.factual).toBe(1);
  });

  it('redistributes free slots when a class has no candidates', () => {
    const indicators = [
      exerciseFactor(),
      energyResult(),
      energyResult({ id: 'foc', name: 'Concentração', abbreviation: 'FOC', sortOrder: 60 })
    ];
    const entries: Entry[] = [];
    // Alternating answers keep the 7-day window means equal, so no trend exists.
    for (const offset of range(13, 0)) {
      const isTrue = offset % 2 === 1;
      entries.push(factorDay('exe', offset, isTrue));
      entries.push(scaleDay('ene', offset, isTrue ? 8 : 6));
      entries.push(scaleDay('foc', offset, isTrue ? 9 : 5));
    }
    const selected = build(indicators, entries);
    expect(selected.insights).toHaveLength(MAX_INSIGHT_CARDS);
    const tally = counts(selected);
    expect(tally.association).toBe(2);
    expect(tally.factual).toBe(3);
    expect(tally.trend).toBe(0);
  });

  it('orders associations by the strength of the difference', () => {
    const indicators = [
      exerciseFactor(),
      energyResult({ id: 'forca', name: 'Força', abbreviation: 'FOR', sortOrder: 20 }),
      energyResult({ id: 'vigor', name: 'Vigor', abbreviation: 'VIG', sortOrder: 21 })
    ];
    const entries: Entry[] = [];
    for (const offset of range(13, 0)) {
      const isTrue = offset > 4;
      entries.push(factorDay('exe', offset, isTrue));
      entries.push(scaleDay('forca', offset, isTrue ? 9 : 6));
      entries.push(scaleDay('vigor', offset, isTrue ? 7.5 : 6));
    }
    const selected = build(indicators, entries);
    const associations = selected.insights.filter(
      (candidate) => candidate.kind === 'association'
    );
    expect(associations.map((candidate) => candidate.key)).toEqual([
      'association:exe:forca',
      'association:exe:vigor'
    ]);
  });

  it('prefers the most recent comparison when strength and sample tie', () => {
    const recent = build(
      [energyResult({ id: 'a' }), energyResult({ id: 'b', sortOrder: 21 })],
      [
        scaleDay('a', 1, 5),
        scaleDay('a', 0, 7),
        scaleDay('b', 2, 5),
        scaleDay('b', 1, 7)
      ]
    );
    const comparisons = recent.insights.filter(
      (candidate) => candidate.kind === 'dayComparison'
    );
    expect(comparisons.map((candidate) => candidate.key)).toEqual(['comparison:a', 'comparison:b']);
  });

  it('never exceeds five cards even with many candidates', () => {
    const indicators: Indicator[] = [];
    const entries: Entry[] = [];
    for (let index = 0; index < 7; index += 1) {
      const factorId = `f${index}`;
      const resultId = `r${index}`;
      indicators.push(exerciseFactor({ id: factorId, name: `Fator ${index}`, abbreviation: `F${index}`, sortOrder: 10 + index }));
      indicators.push(energyResult({ id: resultId, name: `Resultado ${index}`, abbreviation: `R${index}`, sortOrder: 100 + index }));
      for (const offset of range(13, 0)) {
        const isTrue = offset > 4 + (index % 3);
        entries.push(factorDay(factorId, offset, isTrue));
        entries.push(scaleDay(resultId, offset, isTrue ? 9 : 6));
      }
    }
    const selected = build(indicators, entries);
    expect(selected.insights.length).toBeLessThanOrEqual(MAX_INSIGHT_CARDS);
    const keys = new Set(selected.insights.map((candidate) => candidate.key));
    expect(keys.size).toBe(selected.insights.length);
  });

  it('keeps desired direction out of the statistical decision', () => {
    const { indicators, entries } = booleanScaleScenario([9, 9, 9, 9, 9], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const neutral = build(indicators, entries);
    const directed = build(
      indicators.map((item) =>
        item.id === 'ene' ? { ...item, desiredDirection: 'higher' as const } : item
      ),
      entries
    );
    expect(directed.insights).toEqual(neutral.insights);
  });

  it('is deterministic for the same input', () => {
    const { indicators, entries } = booleanScaleScenario([9, 9, 9, 9, 9], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const first = build(indicators, entries);
    const second = build(indicators, entries);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('returns no insights for an invalid reference day', () => {
    const selected = buildInsights({ indicators: [energyResult()], entries: [], today: 'não-é-data' });
    expect(selected.insights).toEqual([]);
    expect(selected.windowDays).toEqual([]);
  });
});

describe('selectInsights unit behavior', () => {
  function fakeInsight(
    key: string,
    insightClass: Insight['insightClass'],
    overrides: Partial<Insight> = {}
  ): Insight {
    const base = {
      key,
      kind: 'trend' as const,
      insightClass,
      quality: 'exploratory' as const,
      noveltyDate: day(0),
      strength: 1,
      orderSample: 10,
      evidenceVersion: `${key}#x`
    };
    return { ...base, ...overrides } as Insight;
  }

  it('fills the five slots from the strongest remaining candidates', () => {
    const candidates: Insight[] = [
      fakeInsight('a1', 'association', { strength: 2 }),
      fakeInsight('a2', 'association', { strength: 1.5 }),
      fakeInsight('a3', 'association', { strength: 1.2 }),
      fakeInsight('t1', 'trend', { strength: 3 }),
      fakeInsight('t2', 'trend', { strength: 2.5 }),
      fakeInsight('f1', 'factual', { kind: 'dayPortrait', strength: 0, orderSample: 3 }),
      fakeInsight('f2', 'factual', { kind: 'booleanPresence', strength: 0, orderSample: 14 })
    ];
    const selected = selectInsights(candidates);
    expect(selected).toHaveLength(5);
    // Two associations, two trends and one factual; display ordered by strength.
    expect(selected.map((candidate) => candidate.key)).toEqual(['t1', 't2', 'a1', 'a2', 'f2']);
  });

  it('keeps at least one factual summary when one exists', () => {
    const candidates: Insight[] = [
      fakeInsight('a1', 'association', { strength: 2 }),
      fakeInsight('a2', 'association', { strength: 1.9 }),
      fakeInsight('a3', 'association', { strength: 1.8 }),
      fakeInsight('a4', 'association', { strength: 1.7 }),
      fakeInsight('a5', 'association', { strength: 1.6 }),
      fakeInsight('f1', 'factual', { kind: 'dayPortrait', strength: 0 })
    ];
    const selected = selectInsights(candidates);
    expect(selected).toHaveLength(5);
    expect(selected.some((candidate) => candidate.insightClass === 'factual')).toBe(true);
    expect(selected.filter((candidate) => candidate.insightClass === 'association')).toHaveLength(4);
  });
});
