import { aggregateDay, formatEntryValue } from '@features/entries/model';
import type { DailyAggregate, Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import { localDatesInRange, shortDayLabel } from './dates';
import { isStandardScale } from './engine';
import type { Insight } from './types';

/**
 * Deterministic chart data for the dashboard insight cards (REQ-3-002).
 *
 * Every series below is derived from the SAME daily aggregation the engine
 * used (`aggregateDay`), so the chart can only ever display numbers that are
 * consistent with the card evidence. Days without an explicit answer stay
 * gaps: they are never imputed as zero or `false`, they simply have no point
 * and no line. The module is pure — same insight, indicators, entries and
 * privacy resolver, same chart — and it contains no eligibility logic.
 */

/** One column of the mini bar chart. */
export interface InsightChartBar {
  /** Privacy-aware series label (name or abbreviation). */
  label: string;
  /** Raw value plotted by the bar height. */
  value: number;
  /** Formatted display value shown with the bar. */
  display: string;
  /** Optional secondary caption, e.g. the number of days behind the mean. */
  caption: string | null;
}

export type InsightChart =
  | {
      kind: 'bars';
      /** Privacy-aware chart title used by the accessible name. */
      label: string;
      /** Positive reference the bar heights are relative to. */
      scaleMax: number;
      /** Human description of what the bar heights mean. */
      scaleLabel: string;
      bars: InsightChartBar[];
    }
  | {
      kind: 'line';
      label: string;
      /** Daily values across both windows; `null` marks a day without answer. */
      points: Array<{ day: string; value: number | null }>;
      /** Index inside `points` where the current 7-day window starts. */
      currentWindowStart: number;
      firstDayLabel: string;
      lastDayLabel: string;
    }
  | {
      kind: 'scatter';
      label: string;
      xLabel: string;
      yLabel: string;
      points: Array<{ x: number; y: number }>;
    };

export type InsightLabelResolver = (indicatorId: string) => string;

const PERCENT = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 0
});

function numericValue(aggregate: DailyAggregate): number | null {
  return 'number' in aggregate.value ? aggregate.value.number : null;
}

function entriesByDay(entries: Entry[]): Map<string, Map<string, Entry[]>> {
  const grouped = new Map<string, Map<string, Entry[]>>();
  for (const entry of entries) {
    let byDay = grouped.get(entry.indicatorId);
    if (!byDay) {
      byDay = new Map();
      grouped.set(entry.indicatorId, byDay);
    }
    const list = byDay.get(entry.localDate);
    if (list) list.push(entry);
    else byDay.set(entry.localDate, [entry]);
  }
  return grouped;
}

function dailyAggregates(
  indicator: Indicator,
  entries: Entry[],
  days: string[]
): Map<string, DailyAggregate> {
  const byDay = entriesByDay(entries).get(indicator.id);
  const aggregates = new Map<string, DailyAggregate>();
  if (!byDay) return aggregates;
  for (const day of days) {
    const dayEntries = byDay.get(day);
    if (!dayEntries || dayEntries.length === 0) continue;
    const aggregate = aggregateDay(indicator, dayEntries, day);
    if (aggregate) aggregates.set(day, aggregate);
  }
  return aggregates;
}

function barScaleMax(values: number[], fallback: number): number {
  const max = values.reduce((current, value) => Math.max(current, value), 0);
  return max > 0 ? max : fallback;
}

/* ------------------------------------------------------------------ */
/* Factual charts                                                      */
/* ------------------------------------------------------------------ */

function comparisonChart(
  insight: Extract<Insight, { kind: 'dayComparison' }>,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver
): InsightChart | null {
  const indicator = indicators.get(insight.indicatorId);
  if (!indicator) return null;
  if (indicator.valueType !== 'scale' && indicator.valueType !== 'numeric') return null;

  const values = [numericValue(insight.previous.aggregate), numericValue(insight.current.aggregate)];
  if (values.some((value) => value == null)) return null;

  const standard = isStandardScale(indicator);
  return {
    kind: 'bars',
    label: `Comparação de ${resolveLabel(insight.indicatorId)}`,
    scaleMax: standard ? (indicator.scale?.max ?? 10) : barScaleMax(values as number[], 1),
    scaleLabel: standard ? 'Escala 0 a 10' : 'Valores registrados',
    bars: [
      insight.previous,
      insight.current
    ].map((side) => ({
      label: shortDayLabel(side.day),
      value: numericValue(side.aggregate) ?? 0,
      display: formatEntryValue(indicator, side.aggregate.value),
      caption: null
    }))
  };
}

function presenceChart(insight: Extract<Insight, { kind: 'booleanPresence' }>): InsightChart {
  const daysFalse = insight.daysWithAnswer - insight.daysTrue;
  return {
    kind: 'bars',
    label: 'Dias com resposta explícita',
    scaleMax: barScaleMax([insight.daysTrue, daysFalse], 1),
    scaleLabel: 'Dias com resposta explícita',
    bars: [
      {
        label: 'Dias com “Sim”',
        value: insight.daysTrue,
        display: String(insight.daysTrue),
        caption: null
      },
      {
        label: 'Dias com “Não”',
        value: daysFalse,
        display: String(daysFalse),
        caption: null
      }
    ]
  };
}

function distributionChart(
  insight: Extract<Insight, { kind: 'ordinalDistribution' }>,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver
): InsightChart {
  const indicator = indicators.get(insight.indicatorId);
  const counts = insight.counts.map((count) => ({
    label: indicator?.options?.find((option) => option.id === count.optionId)?.label ?? count.optionId,
    value: count.count,
    display: `${count.count} ${count.count === 1 ? 'dia' : 'dias'}`,
    caption: null
  }));
  return {
    kind: 'bars',
    label: `Distribuição de ${resolveLabel(insight.indicatorId)}`,
    scaleMax: barScaleMax(counts.map((count) => count.value), 1),
    scaleLabel: 'Dias com resposta por opção',
    bars: counts
  };
}

/* ------------------------------------------------------------------ */
/* Trend chart                                                         */
/* ------------------------------------------------------------------ */

function trendChart(
  insight: Extract<Insight, { kind: 'trend' }>,
  indicators: Map<string, Indicator>,
  entries: Entry[],
  resolveLabel: InsightLabelResolver
): InsightChart | null {
  const indicator = indicators.get(insight.indicatorId);
  if (!indicator) return null;

  const days = localDatesInRange(insight.previous.from, insight.current.to);
  if (days.length === 0) return null;
  const aggregates = dailyAggregates(indicator, entries, days);

  const points = days.map((day) => {
    const aggregate = aggregates.get(day);
    const value = aggregate ? numericValue(aggregate) : null;
    return { day, value };
  });

  return {
    kind: 'line',
    label: `Série diária de ${resolveLabel(insight.indicatorId)}`,
    points,
    currentWindowStart: days.findIndex((day) => day === insight.current.from),
    firstDayLabel: shortDayLabel(insight.previous.from),
    lastDayLabel: 'Hoje'
  };
}

/* ------------------------------------------------------------------ */
/* Association charts                                                  */
/* ------------------------------------------------------------------ */

function booleanNumericAssociationChart(
  insight: Extract<Insight, { kind: 'association' }> & {
    rule: 'booleanFactorScale010Result' | 'booleanFactorFreeNumericResult';
  },
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver
): InsightChart {
  const result = indicators.get(insight.resultId);
  const factorLabel = resolveLabel(insight.factorId);
  const resultLabel = resolveLabel(insight.resultId);
  const standard = result ? isStandardScale(result) : false;
  const means = [insight.trueResultMean, insight.falseResultMean];

  const bar = (label: string, mean: number, days: number): InsightChartBar => ({
    label,
    value: mean,
    display: result ? formatEntryValue(result, { number: mean }) : String(mean),
    caption: `${days} ${days === 1 ? 'dia' : 'dias'}`
  });

  return {
    kind: 'bars',
    label: `Média de ${resultLabel} por dia com ${factorLabel}`,
    scaleMax: standard ? (result?.scale?.max ?? 10) : barScaleMax(means, 1),
    scaleLabel: standard ? 'Escala 0 a 10' : 'Médias registradas',
    bars: [
      bar(`Com “${factorLabel}: Sim”`, insight.trueResultMean, insight.trueDays),
      bar(`Com “${factorLabel}: Não”`, insight.falseResultMean, insight.falseDays)
    ]
  };
}

function booleanBooleanAssociationChart(
  insight: Extract<Insight, { kind: 'association' }> & {
    rule: 'booleanFactorBooleanResult';
  },
  resolveLabel: InsightLabelResolver
): InsightChart {
  const factorLabel = resolveLabel(insight.factorId);
  const resultLabel = resolveLabel(insight.resultId);
  return {
    kind: 'bars',
    label: `Proporção de dias com “${resultLabel}: Sim” por dia com ${factorLabel}`,
    scaleMax: 100,
    scaleLabel: 'Proporção de dias com “Sim”',
    bars: [
      {
        label: `Com “${factorLabel}: Sim”`,
        value: insight.trueResultRate * 100,
        display: PERCENT.format(insight.trueResultRate),
        caption: `${insight.trueDays} ${insight.trueDays === 1 ? 'dia' : 'dias'}`
      },
      {
        label: `Com “${factorLabel}: Não”`,
        value: insight.falseResultRate * 100,
        display: PERCENT.format(insight.falseResultRate),
        caption: `${insight.falseDays} ${insight.falseDays === 1 ? 'dia' : 'dias'}`
      }
    ]
  };
}

function numericAssociationChart(
  insight: Extract<Insight, { kind: 'association' }> & {
    rule: 'numericFactorNumericResult';
  },
  indicators: Map<string, Indicator>,
  entries: Entry[],
  resolveLabel: InsightLabelResolver
): InsightChart | null {
  const factor = indicators.get(insight.factorId);
  const result = indicators.get(insight.resultId);
  if (!factor || !result) return null;

  const windowDays = localDatesInRange(insight.period.from, insight.period.to);
  const factorAggregates = dailyAggregates(factor, entries, windowDays);
  const resultAggregates = dailyAggregates(result, entries, windowDays);

  const points: Array<{ x: number; y: number }> = [];
  for (const [day, factorAggregate] of factorAggregates) {
    const resultAggregate = resultAggregates.get(day);
    if (!resultAggregate) continue;
    const x = numericValue(factorAggregate);
    const y = numericValue(resultAggregate);
    if (x == null || y == null) continue;
    points.push({ x, y });
  }

  if (points.length === 0) return null;
  return {
    kind: 'scatter',
    label: `Dias pareados de ${resolveLabel(insight.factorId)} e ${resolveLabel(insight.resultId)}`,
    xLabel: resolveLabel(insight.factorId),
    yLabel: resolveLabel(insight.resultId),
    points
  };
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

/**
 * Builds the mini chart of one insight, or `null` when the insight carries no
 * plottable series (day portraits list their values as text instead).
 */
export function insightChart(
  insight: Insight,
  indicators: Map<string, Indicator>,
  entries: Entry[],
  resolveLabel: InsightLabelResolver
): InsightChart | null {
  switch (insight.kind) {
    case 'dayPortrait':
      return null;
    case 'dayComparison':
      return comparisonChart(insight, indicators, resolveLabel);
    case 'booleanPresence':
      return presenceChart(insight);
    case 'ordinalDistribution':
      return distributionChart(insight, indicators, resolveLabel);
    case 'trend':
      return trendChart(insight, indicators, entries, resolveLabel);
    case 'association': {
      const association = insight;
      if (association.rule === 'booleanFactorBooleanResult') {
        return booleanBooleanAssociationChart(association, resolveLabel);
      }
      if (association.rule === 'numericFactorNumericResult') {
        return numericAssociationChart(association, indicators, entries, resolveLabel);
      }
      return booleanNumericAssociationChart(association, indicators, resolveLabel);
    }
  }
}