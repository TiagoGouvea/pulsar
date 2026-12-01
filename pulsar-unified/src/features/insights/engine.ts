import { aggregateDay, isLocalDate } from '@features/entries/model';
import type { DailyAggregate, Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import { addLocalDays, localDatesInRange, rollingWindowDays } from './dates';
import { materialEvidenceVersion } from './materialEvidence';
import {
  arithmeticMean,
  distinctCount,
  meetsBooleanAssociationSample,
  meetsBooleanBooleanAssociation,
  meetsBooleanFreeNumericAssociation,
  meetsBooleanScale010Association,
  meetsFreeNumericTrend,
  meetsNumericAssociationRho,
  meetsNumericAssociationSample,
  meetsScale010Trend,
  meetsTrendCoverage,
  sampleStandardDeviation,
  spearmanRho,
  BOOLEAN_SCALE010_ASSOCIATION_MIN_ABS_DIFF,
  BOOLEAN_BOOLEAN_ASSOCIATION_MIN_DIFF_PP,
  FACTUAL_MIN_DAYS_WITH_ANSWER,
  FREE_NUMERIC_ASSOCIATION_STDEV_FACTOR,
  MAX_INSIGHT_CARDS,
  NUMERIC_ASSOCIATION_MIN_ABS_RHO,
  TARGET_ASSOCIATION_CARDS,
  TARGET_FACTUAL_CARDS,
  TARGET_TREND_CARDS,
  TREND_FREE_NUMERIC_STDEV_FACTOR,
  TREND_SCALE010_MIN_ABS_DIFF,
  TREND_WINDOW_DAYS
} from './statistics';
import type {
  AssociationInsight,
  BooleanAssociationInsight,
  BooleanNumericAssociationInsight,
  BooleanPresenceInsight,
  DayComparisonInsight,
  DayPortraitInsight,
  Insight,
  InsightClass,
  InsightEngineInput,
  InsightPeriod,
  NumericAssociationInsight,
  OrdinalDistributionInsight,
  SelectedInsights,
  TrendInsight
} from './types';
import { ANALYSIS_WINDOW_DAYS } from './types';

/**
 * Deterministic insight engine (REQ-3-001).
 *
 * The engine is a set of pure functions: given the same indicators, entries
 * and reference day it always produces the same candidates, ordering and
 * selection. It never imputes missing days as zero or `false` — a day only
 * counts for an indicator when the daily aggregation produced a valid value —
 * and it never rewrites saved snapshots; consumers subscribe to the current
 * data and recompute after every create/replace/delete and on day change.
 */

/* ------------------------------------------------------------------ */
/* Small shared helpers                                                */
/* ------------------------------------------------------------------ */

/** Stable hash (djb2, base 36) used only to fingerprint evidence versions. */
function stableHash(value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

function stampEvidenceVersion<T extends Insight>(insight: Omit<T, 'evidenceVersion'>): T {
  return {
    ...insight,
    evidenceVersion: `${insight.key}#${stableHash(JSON.stringify(insight))}`
  } as T;
}

function periodOf(from: string, to: string): InsightPeriod {
  return { from, to };
}

function numericValue(aggregate: DailyAggregate): number | null {
  return 'number' in aggregate.value ? aggregate.value.number : null;
}

function booleanValue(aggregate: DailyAggregate): boolean | null {
  return 'boolean' in aggregate.value ? aggregate.value.boolean : null;
}

function optionValue(aggregate: DailyAggregate): string | null {
  return 'optionId' in aggregate.value ? aggregate.value.optionId : null;
}

/** A scale configured exactly as the V1 standard 0-10 scale. */
export function isStandardScale(indicator: Indicator): boolean {
  if (indicator.valueType !== 'scale') return false;
  const scale = indicator.scale ?? { min: 0, max: 10, step: 1 };
  return scale.min === 0 && scale.max === 10;
}

/** Numeric-like variables: `numeric` and any `scale` (spec 6.5.1). */
function isNumericVariable(indicator: Indicator): boolean {
  return indicator.valueType === 'numeric' || indicator.valueType === 'scale';
}

type EntriesByIndicator = Map<string, Map<string, Entry[]>>;

function groupEntriesByIndicator(entries: Entry[]): EntriesByIndicator {
  const grouped: EntriesByIndicator = new Map();
  for (const entry of entries) {
    let byDay = grouped.get(entry.indicatorId);
    if (!byDay) {
      byDay = new Map();
      grouped.set(entry.indicatorId, byDay);
    }
    const list = byDay.get(entry.localDate);
    if (list) {
      list.push(entry);
    } else {
      byDay.set(entry.localDate, [entry]);
    }
  }
  return grouped;
}

/**
 * Valid daily aggregates of one indicator inside the window, keyed by local
 * date. Uses the same pure aggregation as the daily log (sum, mean, last with
 * timestamp + ID tiebreak, any) and keeps absence, zero and explicit `false`
 * as distinct states.
 */
function dailyAggregatesByDay(
  indicator: Indicator,
  entriesByDay: Map<string, Entry[]> | undefined,
  windowDays: string[]
): Map<string, DailyAggregate> {
  const aggregates = new Map<string, DailyAggregate>();
  if (!entriesByDay) return aggregates;
  for (const day of windowDays) {
    const dayEntries = entriesByDay.get(day);
    if (!dayEntries || dayEntries.length === 0) continue;
    const aggregate = aggregateDay(indicator, dayEntries, day);
    if (aggregate) aggregates.set(day, aggregate);
  }
  return aggregates;
}

/* ------------------------------------------------------------------ */
/* Factual candidates                                                  */
/* ------------------------------------------------------------------ */

/** Day portrait: at least one record on the day (spec 6.5.1). */
function buildDayPortrait(
  indicators: Indicator[],
  entries: Entry[],
  today: string
): DayPortraitInsight | null {
  const dayEntries = entries.filter((entry) => entry.localDate === today);
  if (dayEntries.length === 0) return null;

  const ordered = [...indicators].sort(
    (left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id)
  );
  const items: DayPortraitInsight['items'] = [];
  for (const indicator of ordered) {
    const aggregate = aggregateDay(indicator, dayEntries, today);
    if (aggregate) items.push({ indicatorId: indicator.id, aggregate });
  }

  return stampEvidenceVersion<DayPortraitInsight>({
    key: 'portrait:day',
    kind: 'dayPortrait',
    insightClass: 'factual',
    quality: 'descriptive',
    noveltyDate: today,
    strength: 0,
    orderSample: dayEntries.length,
    day: today,
    entryCount: dayEntries.length,
    items,
    period: periodOf(today, today)
  });
}

/**
 * Simple comparison between the two most recent days with comparable daily
 * measures of the same indicator. Requires two days with valid values.
 */
function buildDayComparison(
  indicator: Indicator,
  aggregates: Map<string, DailyAggregate>
): DayComparisonInsight | null {
  const validDays = [...aggregates.keys()].sort();
  if (validDays.length < 2) return null;
  const previousDay = validDays[validDays.length - 2];
  const currentDay = validDays[validDays.length - 1];
  const previous = aggregates.get(previousDay);
  const current = aggregates.get(currentDay);
  if (!previous || !current) return null;

  const previousNumber = numericValue(previous);
  const currentNumber = numericValue(current);
  const numericDelta =
    previousNumber != null && currentNumber != null ? currentNumber - previousNumber : null;

  return stampEvidenceVersion<DayComparisonInsight>({
    key: `comparison:${indicator.id}`,
    kind: 'dayComparison',
    insightClass: 'factual',
    quality: 'descriptive',
    noveltyDate: currentDay,
    strength: 0,
    orderSample: 2,
    indicatorId: indicator.id,
    previous: { day: previousDay, aggregate: previous },
    current: { day: currentDay, aggregate: current },
    numericDelta,
    period: periodOf(previousDay, currentDay)
  });
}

/** Explicit-answer frequency for a boolean indicator over the window. */
function buildBooleanPresence(
  indicator: Indicator,
  aggregates: Map<string, DailyAggregate>,
  period: InsightPeriod
): BooleanPresenceInsight | null {
  const validDays = [...aggregates.keys()].sort();
  if (validDays.length < FACTUAL_MIN_DAYS_WITH_ANSWER) return null;
  let daysTrue = 0;
  for (const day of validDays) {
    const aggregate = aggregates.get(day);
    if (aggregate && booleanValue(aggregate) === true) daysTrue += 1;
  }
  return stampEvidenceVersion<BooleanPresenceInsight>({
    key: `presence:${indicator.id}`,
    kind: 'booleanPresence',
    insightClass: 'factual',
    quality: 'descriptive',
    noveltyDate: validDays[validDays.length - 1],
    strength: 0,
    orderSample: validDays.length,
    indicatorId: indicator.id,
    daysWithAnswer: validDays.length,
    daysTrue,
    period
  });
}

/** Distribution of an ordinal indicator over the window (spec 6.5.1). */
function buildOrdinalDistribution(
  indicator: Indicator,
  aggregates: Map<string, DailyAggregate>,
  period: InsightPeriod
): OrdinalDistributionInsight | null {
  const validDays = [...aggregates.keys()].sort();
  if (validDays.length < FACTUAL_MIN_DAYS_WITH_ANSWER) return null;

  const counts = new Map<string, number>();
  for (const day of validDays) {
    const aggregate = aggregates.get(day);
    const optionId = aggregate ? optionValue(aggregate) : null;
    if (optionId == null) continue;
    counts.set(optionId, (counts.get(optionId) ?? 0) + 1);
  }

  const options = [...(indicator.options ?? [])].sort((left, right) => left.order - right.order);
  const orderedCounts = options
    .filter((option) => (counts.get(option.id) ?? 0) > 0)
    .map((option) => ({ optionId: option.id, count: counts.get(option.id) ?? 0 }));

  return stampEvidenceVersion<OrdinalDistributionInsight>({
    key: `distribution:${indicator.id}`,
    kind: 'ordinalDistribution',
    insightClass: 'factual',
    quality: 'descriptive',
    noveltyDate: validDays[validDays.length - 1],
    strength: 0,
    orderSample: validDays.length,
    indicatorId: indicator.id,
    daysWithAnswer: validDays.length,
    counts: orderedCounts,
    period
  });
}

/* ------------------------------------------------------------------ */
/* Trend candidates                                                    */
/* ------------------------------------------------------------------ */

/**
 * Trend of a numeric-like result over the last two consecutive 7-day
 * calendar windows. Scale 0-10 uses the fixed 1-point rule; other numerics use
 * 0.8 sample standard deviations of the pooled valid series.
 */
function buildTrend(
  indicator: Indicator,
  aggregates: Map<string, DailyAggregate>,
  today: string
): TrendInsight | null {
  const valuesByDay = new Map<string, number>();
  for (const [day, aggregate] of aggregates) {
    const value = numericValue(aggregate);
    if (value != null) valuesByDay.set(day, value);
  }

  const previousFrom = addLocalDays(today, -(2 * TREND_WINDOW_DAYS - 1));
  const previousTo = addLocalDays(today, -TREND_WINDOW_DAYS);
  const currentFrom = addLocalDays(today, -(TREND_WINDOW_DAYS - 1));
  const previousDays = localDatesInRange(previousFrom, previousTo);
  const currentDays = localDatesInRange(currentFrom, today);

  const previousValues = previousDays
    .map((day) => valuesByDay.get(day))
    .filter((value): value is number => value != null);
  const currentValues = currentDays
    .map((day) => valuesByDay.get(day))
    .filter((value): value is number => value != null);

  if (!meetsTrendCoverage(previousValues.length, currentValues.length)) return null;

  const previousMean = arithmeticMean(previousValues);
  const currentMean = arithmeticMean(currentValues);
  if (previousMean == null || currentMean == null) return null;

  const difference = currentMean - previousMean;
  const absoluteDifference = Math.abs(difference);
  const rule = isStandardScale(indicator) ? 'scale010' : 'freeNumeric';

  let standardDeviation: number | null = null;
  let threshold: number;
  if (rule === 'scale010') {
    threshold = TREND_SCALE010_MIN_ABS_DIFF;
    if (!meetsScale010Trend(absoluteDifference)) return null;
  } else {
    standardDeviation = sampleStandardDeviation([...previousValues, ...currentValues]);
    if (!meetsFreeNumericTrend(absoluteDifference, standardDeviation)) return null;
    threshold = TREND_FREE_NUMERIC_STDEV_FACTOR * (standardDeviation ?? 0);
  }

  const currentWindowDays = currentDays.filter((day) => valuesByDay.has(day));

  return stampEvidenceVersion<TrendInsight>({
    key: `trend:${indicator.id}`,
    kind: 'trend',
    insightClass: 'trend',
    quality: 'exploratory',
    noveltyDate: currentWindowDays[currentWindowDays.length - 1] ?? today,
    strength: threshold > 0 ? absoluteDifference / threshold : 0,
    orderSample: previousValues.length + currentValues.length,
    indicatorId: indicator.id,
    rule,
    previous: {
      from: previousFrom,
      to: previousTo,
      days: previousValues.length,
      mean: previousMean
    },
    current: {
      from: currentFrom,
      to: today,
      days: currentValues.length,
      mean: currentMean
    },
    difference,
    threshold,
    standardDeviation,
    period: periodOf(previousFrom, today)
  });
}

/* ------------------------------------------------------------------ */
/* Association candidates                                              */
/* ------------------------------------------------------------------ */

interface PairedDay {
  day: string;
  factor: DailyAggregate;
  result: DailyAggregate;
}

function pairedDays(
  factorAggregates: Map<string, DailyAggregate>,
  resultAggregates: Map<string, DailyAggregate>
): PairedDay[] {
  const pairs: PairedDay[] = [];
  for (const [day, factor] of factorAggregates) {
    const result = resultAggregates.get(day);
    if (result) pairs.push({ day, factor, result });
  }
  return pairs.sort((left, right) => left.day.localeCompare(right.day));
}

function buildBooleanNumericAssociation(
  factorId: string,
  resultId: string,
  pairs: PairedDay[],
  period: InsightPeriod,
  rule: 'booleanFactorScale010Result' | 'booleanFactorFreeNumericResult'
): AssociationInsight | null {
  const trueValues: number[] = [];
  const falseValues: number[] = [];
  const allResultValues: number[] = [];
  for (const pair of pairs) {
    const factor = booleanValue(pair.factor);
    const result = numericValue(pair.result);
    if (factor == null || result == null) continue;
    allResultValues.push(result);
    if (factor === true) trueValues.push(result);
    else falseValues.push(result);
  }

  if (!meetsBooleanAssociationSample(pairs.length, trueValues.length, falseValues.length)) {
    return null;
  }

  const trueMean = arithmeticMean(trueValues);
  const falseMean = arithmeticMean(falseValues);
  if (trueMean == null || falseMean == null) return null;

  const difference = trueMean - falseMean;
  const absoluteDifference = Math.abs(difference);
  let standardDeviation: number | null = null;
  let threshold: number;
  if (rule === 'booleanFactorScale010Result') {
    threshold = BOOLEAN_SCALE010_ASSOCIATION_MIN_ABS_DIFF;
    if (!meetsBooleanScale010Association(absoluteDifference)) return null;
  } else {
    standardDeviation = sampleStandardDeviation(allResultValues);
    if (!meetsBooleanFreeNumericAssociation(absoluteDifference, standardDeviation)) return null;
    threshold = FREE_NUMERIC_ASSOCIATION_STDEV_FACTOR * (standardDeviation ?? 0);
  }

  return stampEvidenceVersion<BooleanNumericAssociationInsight>({
    key: `association:${factorId}:${resultId}`,
    kind: 'association',
    insightClass: 'association',
    quality: 'exploratory',
    noveltyDate: pairs[pairs.length - 1].day,
    strength: threshold > 0 ? absoluteDifference / threshold : 0,
    orderSample: pairs.length,
    factorId,
    resultId,
    rule,
    pairedDays: pairs.length,
    trueDays: trueValues.length,
    falseDays: falseValues.length,
    trueResultMean: trueMean,
    falseResultMean: falseMean,
    difference,
    threshold,
    standardDeviation,
    period
  });
}

function buildNumericAssociation(
  factorId: string,
  resultId: string,
  pairs: PairedDay[],
  period: InsightPeriod
): AssociationInsight | null {
  const factorValues: number[] = [];
  const resultValues: number[] = [];
  for (const pair of pairs) {
    const factor = numericValue(pair.factor);
    const result = numericValue(pair.result);
    if (factor == null || result == null) continue;
    factorValues.push(factor);
    resultValues.push(result);
  }

  if (
    !meetsNumericAssociationSample(
      pairs.length,
      distinctCount(factorValues),
      distinctCount(resultValues)
    )
  ) {
    return null;
  }

  const rho = spearmanRho(factorValues, resultValues);
  if (rho == null) return null;
  if (!meetsNumericAssociationRho(rho)) return null;

  return stampEvidenceVersion<NumericAssociationInsight>({
    key: `association:${factorId}:${resultId}`,
    kind: 'association',
    insightClass: 'association',
    quality: 'exploratory',
    noveltyDate: pairs[pairs.length - 1].day,
    strength: Math.abs(rho) / NUMERIC_ASSOCIATION_MIN_ABS_RHO,
    orderSample: pairs.length,
    factorId,
    resultId,
    rule: 'numericFactorNumericResult',
    pairedDays: pairs.length,
    rho,
    distinctFactorValues: distinctCount(factorValues),
    distinctResultValues: distinctCount(resultValues),
    period
  });
}

function buildBooleanAssociation(
  factorId: string,
  resultId: string,
  pairs: PairedDay[],
  period: InsightPeriod
): AssociationInsight | null {
  let trueDays = 0;
  let falseDays = 0;
  let trueGroupResultTrue = 0;
  let falseGroupResultTrue = 0;
  for (const pair of pairs) {
    const factor = booleanValue(pair.factor);
    const result = booleanValue(pair.result);
    if (factor == null || result == null) continue;
    if (factor === true) {
      trueDays += 1;
      if (result === true) trueGroupResultTrue += 1;
    } else {
      falseDays += 1;
      if (result === true) falseGroupResultTrue += 1;
    }
  }

  if (!meetsBooleanAssociationSample(pairs.length, trueDays, falseDays)) return null;
  if (trueDays === 0 || falseDays === 0) return null;

  const trueResultRate = trueGroupResultTrue / trueDays;
  const falseResultRate = falseGroupResultTrue / falseDays;
  const differencePP = (trueResultRate - falseResultRate) * 100;
  if (!meetsBooleanBooleanAssociation(Math.abs(differencePP))) return null;

  return stampEvidenceVersion<BooleanAssociationInsight>({
    key: `association:${factorId}:${resultId}`,
    kind: 'association',
    insightClass: 'association',
    quality: 'exploratory',
    noveltyDate: pairs[pairs.length - 1].day,
    strength: Math.abs(differencePP) / BOOLEAN_BOOLEAN_ASSOCIATION_MIN_DIFF_PP,
    orderSample: pairs.length,
    factorId,
    resultId,
    rule: 'booleanFactorBooleanResult',
    pairedDays: pairs.length,
    trueDays,
    falseDays,
    trueResultRate,
    falseResultRate,
    differencePP,
    period
  });
}

/**
 * Builds the association candidate for one factor x result pair. Ordinal
 * variables never cross into associations (no approved threshold), and V1
 * only crosses one factor with one result — no lagged or multivariate
 * effects.
 */
function buildAssociation(
  factor: Indicator,
  result: Indicator,
  factorAggregates: Map<string, DailyAggregate>,
  resultAggregates: Map<string, DailyAggregate>,
  period: InsightPeriod
): AssociationInsight | null {
  const pairs = pairedDays(factorAggregates, resultAggregates);
  if (pairs.length === 0) return null;

  if (factor.valueType === 'boolean' && result.valueType === 'boolean') {
    return buildBooleanAssociation(factor.id, result.id, pairs, period);
  }
  if (factor.valueType === 'boolean' && isNumericVariable(result)) {
    const rule = isStandardScale(result)
      ? ('booleanFactorScale010Result' as const)
      : ('booleanFactorFreeNumericResult' as const);
    return buildBooleanNumericAssociation(factor.id, result.id, pairs, period, rule);
  }
  if (isNumericVariable(factor) && isNumericVariable(result)) {
    return buildNumericAssociation(factor.id, result.id, pairs, period);
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Ordering and selection                                              */
/* ------------------------------------------------------------------ */

/** Effect strength first, then sample, then novelty; key keeps it stable. */
function compareInsights(left: Insight, right: Insight): number {
  if (left.strength !== right.strength) return right.strength - left.strength;
  if (left.orderSample !== right.orderSample) return right.orderSample - left.orderSample;
  if (left.noveltyDate !== right.noveltyDate) {
    return right.noveltyDate.localeCompare(left.noveltyDate);
  }
  return left.key.localeCompare(right.key);
}

function takeTop(list: Insight[], limit: number): Insight[] {
  return list.slice(0, limit);
}

/**
 * Picks the dashboard insights: at most five cards, aiming at two
 * associations, two trends and one factual summary, redistributing free slots
 * to the remaining candidates ordered by strength, sample and novelty.
 * Comparisons for an indicator that already has an eligible trend are dropped
 * as redundant (the trend covers the same hypothesis with stronger evidence).
 */
export function selectInsights(candidates: Insight[]): Insight[] {
  const factuals: Insight[] = [];
  const trends: Insight[] = [];
  const associations: Insight[] = [];
  const trendIndicatorIds = new Set<string>();

  for (const candidate of candidates) {
    if (candidate.kind === 'trend') {
      trendIndicatorIds.add(candidate.indicatorId);
      trends.push(candidate);
    } else if (candidate.insightClass === 'association') {
      associations.push(candidate);
    } else {
      factuals.push(candidate);
    }
  }

  const factualCandidates = factuals.filter(
    (candidate) =>
      !(candidate.kind === 'dayComparison' && trendIndicatorIds.has(candidate.indicatorId))
  );

  associations.sort(compareInsights);
  trends.sort(compareInsights);
  factualCandidates.sort(compareInsights);

  const picked: Insight[] = [];
  const pickedKeys = new Set<string>();
  const pick = (candidate: Insight): boolean => {
    if (pickedKeys.has(candidate.key)) return false;
    if (picked.length >= MAX_INSIGHT_CARDS) return false;
    pickedKeys.add(candidate.key);
    picked.push(candidate);
    return true;
  };

  for (const candidate of takeTop(factualCandidates, TARGET_FACTUAL_CARDS)) pick(candidate);
  for (const candidate of takeTop(associations, TARGET_ASSOCIATION_CARDS)) pick(candidate);
  for (const candidate of takeTop(trends, TARGET_TREND_CARDS)) pick(candidate);

  const remaining = [...associations, ...trends, ...factualCandidates]
    .filter((candidate) => !pickedKeys.has(candidate.key))
    .sort(compareInsights);
  for (const candidate of remaining) {
    if (picked.length >= MAX_INSIGHT_CARDS) break;
    pick(candidate);
  }

  return picked.sort(compareInsights);
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

/**
 * Computes the current insights for the rolling 30-day window ending on
 * `today`. Pure: same input, same output, ready to be memoized or recomputed
 * after any data change.
 */
export function buildInsights(input: InsightEngineInput): SelectedInsights {
  const { indicators, entries, today } = input;
  if (!isLocalDate(today)) {
    return { today, windowDays: [], insights: [] };
  }

  const windowDays = rollingWindowDays(today, ANALYSIS_WINDOW_DAYS);
  const period = periodOf(windowDays[0], today);
  const entriesByIndicator = groupEntriesByIndicator(entries);

  const aggregatesByIndicator = new Map<string, Map<string, DailyAggregate>>();
  for (const indicator of indicators) {
    aggregatesByIndicator.set(
      indicator.id,
      dailyAggregatesByDay(indicator, entriesByIndicator.get(indicator.id), windowDays)
    );
  }

  const candidates: Insight[] = [];

  const portrait = buildDayPortrait(indicators, entries, today);
  if (portrait) candidates.push(portrait);

  for (const indicator of indicators) {
    const aggregates = aggregatesByIndicator.get(indicator.id);
    if (!aggregates) continue;

    const comparison = buildDayComparison(indicator, aggregates);
    if (comparison) candidates.push(comparison);

    if (indicator.valueType === 'boolean') {
      const presence = buildBooleanPresence(indicator, aggregates, period);
      if (presence) candidates.push(presence);
    }
    if (indicator.valueType === 'ordinal') {
      const distribution = buildOrdinalDistribution(indicator, aggregates, period);
      if (distribution) candidates.push(distribution);
    }
    if (indicator.group === 'result' && isNumericVariable(indicator)) {
      const trend = buildTrend(indicator, aggregates, today);
      if (trend) candidates.push(trend);
    }
  }

  const factors = indicators.filter((indicator) => indicator.group === 'factor');
  const results = indicators.filter((indicator) => indicator.group === 'result');
  for (const factor of factors) {
    const factorAggregates = aggregatesByIndicator.get(factor.id);
    if (!factorAggregates) continue;
    for (const result of results) {
      if (result.id === factor.id) continue;
      const resultAggregates = aggregatesByIndicator.get(result.id);
      if (!resultAggregates) continue;
      const association = buildAssociation(
        factor,
        result,
        factorAggregates,
        resultAggregates,
        period
      );
      if (association) candidates.push(association);
    }
  }

  return {
    today,
    windowDays,
    insights: selectInsights(candidates).map(insight => {
      const materialVersion = materialEvidenceVersion(insight, aggregatesByIndicator);
      return { ...insight, legacyEvidenceVersion: insight.evidenceVersion, evidenceVersion: materialVersion, materialVersion };
    })
  };
}

/** Indicator ids referenced by an insight, in display order. */
export function insightIndicatorIds(insight: Insight): string[] {
  if (insight.kind === 'association') return [insight.factorId, insight.resultId];
  if (
    insight.kind === 'dayComparison' ||
    insight.kind === 'booleanPresence' ||
    insight.kind === 'ordinalDistribution' ||
    insight.kind === 'trend'
  ) {
    return [insight.indicatorId];
  }
  return insight.items.map((item) => item.indicatorId);
}

/** Coarse class of an insight (used by the dashboard budget). */
export function insightClassOf(insight: Insight): InsightClass {
  return insight.insightClass;
}
