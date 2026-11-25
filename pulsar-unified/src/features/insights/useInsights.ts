import { useMemo } from 'react';
import { privacyLabel } from '@features/entries/model';
import type { Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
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
}

/**
 * Deterministic card texts for the selected insights. The engine output is
 * reused as-is; only the display labels are rebuilt, so toggling the privacy
 * eye swaps names and abbreviations without recomputing statistics.
 */
export function useInsightCards(
  selected: SelectedInsights,
  indicators: Indicator[],
  isNameRevealed: boolean
): InsightCard[] {
  const indicatorsById = useMemo(
    () => new Map(indicators.map((indicator) => [indicator.id, indicator])),
    [indicators]
  );

  return useMemo(
    () =>
      selected.insights.map((insight) => ({
        insight,
        description: describeInsight(
          insight,
          indicatorsById,
          (indicatorId) => {
            const indicator = indicatorsById.get(indicatorId);
            return indicator ? privacyLabel(indicator, isNameRevealed) : indicatorId;
          },
          selected.today
        )
      })),
    [selected, indicatorsById, isNameRevealed]
  );
}
