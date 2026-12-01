import { privacyLabel } from '@features/entries/model';
import { insightChart, type InsightChart } from '@features/insights/charts';
import type { Indicator } from '@features/indicators/types';
import { parseSnapshotEvidence } from './model';
import type { SavedInsight } from './types';

/**
 * Historical detail view of one saved conclusion (REQ-4-001, curation-history).
 *
 * Every value rendered here comes from the immutable snapshot the user liked:
 * the structured sentence is rebuilt from the stored template so it follows
 * the current privacy mode, while the period, sample, metric and detail lines
 * are shown exactly as stored. Nothing is recomputed from the current
 * entries, so editing or deleting records, renaming or archiving indicators
 * and changing the current desired direction can never rewrite what was
 * saved. Indicator references resolve through the current indicators when they
 * exist — the privacy preference decides between name and abbreviation — and
 * fall back to the stored reference when the indicator is gone, so reading the
 * evidence never depends on it. Charts use only series that were preserved in
 * the snapshot: days without a preserved value stay absent, never zero.
 */

const TEMPLATE_REFERENCE = /\{\{(-?\d+)\}\}/g;

/**
 * Privacy-aware labels of the snapshot's indicator references. A missing or
 * archived indicator keeps its stored reference instead of blocking the read.
 */
export function snapshotIndicatorLabels(
  insight: SavedInsight,
  indicators: Map<string, Indicator>,
  isNameRevealed: boolean
): string[] {
  const storedSigils = insight.sigil?.split(' → ') ?? [];
  return insight.indicatorIds.map((id, position) => {
    const indicator = indicators.get(id);
    // A removed indicator falls back to the abbreviation stored with the snapshot, never to a raw id or a name.
    return indicator ? privacyLabel(indicator, isNameRevealed) : storedSigils[position] ?? id;
  });
}

/**
 * The structured sentence of the snapshot, rebuilt from the stored template
 * with the current labels. A legacy snapshot without a template keeps the
 * stored sentence as it was read.
 */
export function snapshotHeadline(insight: SavedInsight, labels: readonly string[]): string {
  if (insight.headlineTemplate == null) return insight.headline;
  return insight.headlineTemplate.replace(TEMPLATE_REFERENCE, (_, index: string) => {
    const position = Number(index);
    return labels[position] ?? insight.indicatorIds[position] ?? '';
  });
}

/** Privacy-aware indicator chip of the snapshot; null for the day portrait. */
export function snapshotSigil(insight: SavedInsight, labels: readonly string[]): string | null {
  if (insight.type === 'dayPortrait') return null;
  if (insight.type === 'association') return `${labels[0]} → ${labels[1]}`;
  return labels[0] ?? null;
}

/**
 * Chart of the historical evidence, built only from what the snapshot
 * preserved. The daily series of a trend and the paired points of a numeric x
 * numeric association were never stored, so those conclusions get no chart at
 * all — their numbers stay in the saved detail lines — and no current entry is
 * ever consulted to invent the missing history.
 */
export function snapshotChart(
  insight: SavedInsight,
  indicators: Map<string, Indicator>,
  isNameRevealed: boolean
): InsightChart | null {
  const evidence = parseSnapshotEvidence(insight);
  if (!evidence) return null;
  if (evidence.kind === 'trend') return null;
  if (evidence.kind === 'association' && evidence.rule === 'numericFactorNumericResult') {
    return null;
  }
  const resolveLabel = (indicatorId: string): string => {
    const indicator = indicators.get(indicatorId);
    return indicator ? privacyLabel(indicator, isNameRevealed) : indicatorId;
  };
  // The preserved chart kinds never consult entries; the empty list documents
  // that no current record can leak into the historical chart.
  return insightChart(evidence, indicators, [], resolveLabel);
}