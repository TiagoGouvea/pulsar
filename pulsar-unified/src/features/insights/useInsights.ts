import { useMemo } from 'react';
import { privacyLabel } from '@features/entries/model';
import { insightIndicatorIds } from '@features/curation/model';
import type { Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import { insightChart, type InsightChart } from './charts';
import { describeInsight, type InsightDescription } from './describe';
import { buildInsights } from './engine';
import type { Insight, SelectedInsights } from './types';

/**
 * Reactive bridge between the subscribed data and the pure engine.
 *
 * Any create/replace/delete flows through the entries subscription and any
 * day change through the today key, so the insights are recomputed exactly
 * when the specification requires (architecture doc 5.1 and 7): after
 * persisting a record and on the first opening of a new day. Saved historical
 * snapshots are never touched by this recomputation.
 */
export function useInsights(
  indicators: Indicator[],
  entries: Entry[],
  today: string
): SelectedInsights {
  return useMemo(() => buildInsights({ indicators, entries, today }), [indicators, entries, today]);
}

export interface InsightCard {
  insight: Insight;
  description: InsightDescription;
  /** Sentence with indexed indicator references, independent of displayed names. */
  headlineTemplate: string;
  /** Mini chart of the evidence behind the card, shown inside the details. */
  chart: InsightChart | null;
}

/**
 * Deterministic card data for the selected insights. The engine output is
 * reused as-is; only the display labels and the chart series are rebuilt, so
 * toggling the privacy eye swaps names and abbreviations without recomputing
 * statistics. Chart series use the same daily aggregation as the engine, so
 * the mini charts can only ever agree with the card numbers.
 */
export function useInsightCards(
  selected: SelectedInsights,
  indicators: Indicator[],
  entries: Entry[],
  isNameRevealed: boolean
): InsightCard[] {
  const indicatorsById = useMemo(
    () => new Map(indicators.map((indicator) => [indicator.id, indicator])),
    [indicators]
  );

  return useMemo(
    () =>
      selected.insights.map((insight) => {
        const resolveLabel = (indicatorId: string): string => {
          const indicator = indicatorsById.get(indicatorId);
          return indicator ? privacyLabel(indicator, isNameRevealed) : indicatorId;
        };
        return {
          insight,
          description: describeInsight(insight, indicatorsById, resolveLabel, selected.today),
          headlineTemplate: describeInsight(insight, indicatorsById, (id) =>
            `{{${insightIndicatorIds(insight).indexOf(id)}}}`, selected.today).headline,
          chart: insightChart(insight, indicatorsById, entries, resolveLabel)
        };
      }),
    [selected, indicatorsById, entries, isNameRevealed]
  );
}