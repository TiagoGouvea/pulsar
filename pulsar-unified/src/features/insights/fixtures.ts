import type { Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import { addLocalDays } from './dates';
import { buildInsights } from './engine';
import type {
  AssociationInsight,
  BooleanPresenceInsight,
  DayComparisonInsight,
  DayPortraitInsight,
  OrdinalDistributionInsight,
  SelectedInsights,
  TrendInsight
} from './types';

/**
 * Shared deterministic fixtures for the insight specs: fixed calendar,
 * indicator builders, entry builders and scenario helpers. Nothing here
 * depends on the wall clock.
 */

export const TODAY = '2026-11-20';

/** `day(0)` is today, `day(1)` yesterday, and so on. */
export function day(offset: number): string {
  return addLocalDays(TODAY, -offset);
}

export function iso(dayKey: string, hour: number): string {
  return `${dayKey}T${String(hour).padStart(2, '0')}:00:00.000Z`;
}

/** Descending inclusive integer range: `range(3, 1)` -> [3, 2, 1]. */
export function range(from: number, to: number): number[] {
  const offsets: number[] = [];
  for (let value = from; value >= to; value -= 1) offsets.push(value);
  return offsets;
}

export function indicator(overrides: Partial<Indicator> = {}): Indicator {
  return {
    id: 'exe',
    group: 'factor',
    name: 'Exercício',
    abbreviation: 'EXE',
    emoji: '',
    valueType: 'boolean',
    frequency: 'single_per_day',
    sortOrder: 10,
    firstEntryAt: null,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  };
}

export function exerciseFactor(overrides: Partial<Indicator> = {}): Indicator {
  return indicator({ id: 'exe', group: 'factor', valueType: 'boolean', ...overrides });
}

export function energyResult(overrides: Partial<Indicator> = {}): Indicator {
  return indicator({
    id: 'ene',
    group: 'result',
    name: 'Energia',
    abbreviation: 'ENE',
    valueType: 'scale',
    scale: { min: 0, max: 10, step: 1 },
    frequency: 'multiple_per_day',
    dailyAggregation: 'mean',
    sortOrder: 20,
    ...overrides
  });
}

export function weightResult(overrides: Partial<Indicator> = {}): Indicator {
  return indicator({
    id: 'peso',
    group: 'result',
    name: 'Peso',
    abbreviation: 'PES',
    valueType: 'numeric',
    numeric: { unit: 'kg', min: null, max: null, step: 0.1 },
    frequency: 'multiple_per_day',
    dailyAggregation: 'last',
    sortOrder: 30,
    ...overrides
  });
}

export function coffeeFactor(overrides: Partial<Indicator> = {}): Indicator {
  return indicator({
    id: 'caf',
    group: 'factor',
    name: 'Café',
    abbreviation: 'CAF',
    valueType: 'numeric',
    numeric: { unit: 'xícaras', min: 0, max: null, step: 0.5 },
    frequency: 'multiple_per_day',
    dailyAggregation: 'sum',
    sortOrder: 40,
    ...overrides
  });
}

export function moodResult(overrides: Partial<Indicator> = {}): Indicator {
  return indicator({
    id: 'humor',
    group: 'result',
    name: 'Humor',
    abbreviation: 'HUM',
    valueType: 'ordinal',
    options: [
      { id: 'ruim', label: 'Ruim', order: 0 },
      { id: 'regular', label: 'Regular', order: 1 },
      { id: 'bom', label: 'Bom', order: 2 }
    ],
    frequency: 'multiple_per_day',
    dailyAggregation: 'last',
    sortOrder: 50,
    ...overrides
  });
}

let entryCounter = 0;

export function entry(overrides: Partial<Entry> = {}): Entry {
  entryCounter += 1;
  return {
    id: `entry-${entryCounter}`,
    indicatorId: 'exe',
    localDate: day(0),
    recordedAt: iso(day(0), 12),
    valueType: 'boolean',
    value: { boolean: true },
    note: '',
    ...overrides
  };
}

export function factorDay(factorId: string, offset: number, value: boolean): Entry {
  return entry({
    indicatorId: factorId,
    localDate: day(offset),
    recordedAt: iso(day(offset), 8),
    valueType: 'boolean',
    value: { boolean: value }
  });
}

export function factorNumberDay(factorId: string, offset: number, value: number): Entry {
  return entry({
    indicatorId: factorId,
    localDate: day(offset),
    recordedAt: iso(day(offset), 8),
    valueType: 'numeric',
    value: { number: value }
  });
}

export function factorNumbersDay(factorId: string, offset: number, values: number[]): Entry[] {
  return values.map((value, index) =>
    entry({
      indicatorId: factorId,
      localDate: day(offset),
      recordedAt: iso(day(offset), 8 + index),
      valueType: 'numeric',
      value: { number: value }
    })
  );
}

export function scaleDay(resultId: string, offset: number, value: number): Entry {
  return entry({
    indicatorId: resultId,
    localDate: day(offset),
    recordedAt: iso(day(offset), 18),
    valueType: 'scale',
    value: { number: value }
  });
}

export function scaleValuesDay(resultId: string, offset: number, values: number[]): Entry[] {
  return values.map((value, index) =>
    entry({
      indicatorId: resultId,
      localDate: day(offset),
      recordedAt: iso(day(offset), 18 + index),
      valueType: 'scale',
      value: { number: value }
    })
  );
}

export function numberDay(resultId: string, offset: number, value: number): Entry {
  return entry({
    indicatorId: resultId,
    localDate: day(offset),
    recordedAt: iso(day(offset), 19),
    valueType: 'numeric',
    value: { number: value }
  });
}

export function numberValuesDay(resultId: string, offset: number, values: number[]): Entry[] {
  return values.map((value, index) =>
    entry({
      indicatorId: resultId,
      localDate: day(offset),
      recordedAt: iso(day(offset), 19 + index),
      valueType: 'numeric',
      value: { number: value }
    })
  );
}

export function boolDay(resultId: string, offset: number, value: boolean): Entry {
  return entry({
    indicatorId: resultId,
    localDate: day(offset),
    recordedAt: iso(day(offset), 20),
    valueType: 'boolean',
    value: { boolean: value }
  });
}

export function optionDay(resultId: string, offset: number, optionId: string): Entry {
  return entry({
    indicatorId: resultId,
    localDate: day(offset),
    recordedAt: iso(day(offset), 21),
    valueType: 'ordinal',
    value: { optionId }
  });
}

export function build(
  indicators: Indicator[],
  entries: Entry[],
  today: string = TODAY
): SelectedInsights {
  return buildInsights({ indicators, entries, today });
}

export function associationFor(
  selected: SelectedInsights,
  factorId: string,
  resultId: string
): AssociationInsight | undefined {
  return selected.insights.find(
    (candidate): candidate is AssociationInsight =>
      candidate.kind === 'association' &&
      candidate.factorId === factorId &&
      candidate.resultId === resultId
  );
}

export function trendFor(selected: SelectedInsights, indicatorId: string): TrendInsight | undefined {
  return selected.insights.find(
    (candidate): candidate is TrendInsight =>
      candidate.kind === 'trend' && candidate.indicatorId === indicatorId
  );
}

export function comparisonFor(
  selected: SelectedInsights,
  indicatorId: string
): DayComparisonInsight | undefined {
  return selected.insights.find(
    (candidate): candidate is DayComparisonInsight =>
      candidate.kind === 'dayComparison' && candidate.indicatorId === indicatorId
  );
}

export function presenceFor(
  selected: SelectedInsights,
  indicatorId: string
): BooleanPresenceInsight | undefined {
  return selected.insights.find(
    (candidate): candidate is BooleanPresenceInsight =>
      candidate.kind === 'booleanPresence' && candidate.indicatorId === indicatorId
  );
}

export function distributionFor(
  selected: SelectedInsights,
  indicatorId: string
): OrdinalDistributionInsight | undefined {
  return selected.insights.find(
    (candidate): candidate is OrdinalDistributionInsight =>
      candidate.kind === 'ordinalDistribution' && candidate.indicatorId === indicatorId
  );
}

export function portraitOf(selected: SelectedInsights): DayPortraitInsight | undefined {
  return selected.insights.find(
    (candidate): candidate is DayPortraitInsight => candidate.kind === 'dayPortrait'
  );
}

interface ScenarioOptions {
  factorId?: string;
  resultId?: string;
  /** Oldest analyzed offset; use 16 to push the block against the window edge. */
  startOffset?: number;
}

/** Paired days: `trueValues` on the oldest days, `falseValues` next. */
export function booleanScaleScenario(
  trueValues: number[],
  falseValues: number[],
  extraResultOnlyValues: number[] = [],
  options: ScenarioOptions = {}
): { indicators: Indicator[]; entries: Entry[] } {
  const factorId = options.factorId ?? 'exe';
  const resultId = options.resultId ?? 'ene';
  const start = options.startOffset ?? 0;
  const factors = [exerciseFactor({ id: factorId })];
  const results = [energyResult({ id: resultId })];
  const entries: Entry[] = [];
  const pairedCount = trueValues.length + falseValues.length;
  const offsets = range(
    start + pairedCount + extraResultOnlyValues.length - 1,
    start
  );
  const trueOffsets = offsets.slice(0, trueValues.length);
  const falseOffsets = offsets.slice(trueValues.length, pairedCount);
  const onlyOffsets = offsets.slice(pairedCount);
  for (let index = 0; index < trueOffsets.length; index += 1) {
    entries.push(factorDay(factorId, trueOffsets[index], true));
    entries.push(scaleDay(resultId, trueOffsets[index], trueValues[index]));
  }
  for (let index = 0; index < falseOffsets.length; index += 1) {
    entries.push(factorDay(factorId, falseOffsets[index], false));
    entries.push(scaleDay(resultId, falseOffsets[index], falseValues[index]));
  }
  for (let index = 0; index < onlyOffsets.length; index += 1) {
    entries.push(scaleDay(resultId, onlyOffsets[index], extraResultOnlyValues[index]));
  }
  return { indicators: [...factors, ...results], entries };
}
