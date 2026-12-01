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
const EMOJI = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|\uFE0F|\u200D/gu;

function storedLabels(insight: SavedInsight): string[] {
  const labels = insight.sigil?.split(' → ') ?? [];
  if (!insight.headlineTemplate) return labels;
  const references = [...insight.headlineTemplate.matchAll(TEMPLATE_REFERENCE)];
  let cursor = 0;
  let pattern = '^';
  for (const reference of references) {
    pattern += escapeRegex(insight.headlineTemplate.slice(cursor, reference.index)) + '(.+?)';
    cursor = reference.index! + reference[0].length;
  }
  pattern += escapeRegex(insight.headlineTemplate.slice(cursor)) + '$';
  const match = new RegExp(pattern, 'su').exec(insight.headline);
  if (match) references.forEach((reference, index) => { labels[Number(reference[1])] = match[index + 1]; });
  return labels;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fallbackLabel(value: string): string {
  const clean = value.replace(EMOJI, '').trim();
  return Array.from(clean).length <= 3 || clean.endsWith('...') ? clean : `${Array.from(clean).slice(0, 3).join('')}...`;
}

/** Render stored free text with the references that were used at save time. */
export function snapshotText(insight: SavedInsight, indicators: Map<string, Indicator>, isNameRevealed: boolean, text: string): string {
  if (isNameRevealed) return text;
  // Legacy portraits have no stored references from which names can be recovered.
  // Keep their numbers rather than publishing unverifiable free text.
  if (!insight.headlineTemplate && !insight.sigil) {
    return (text.match(/\d+(?:[.,:/+-]\d+)*/g) ?? []).join(' ');
  }
  const sources = storedLabels(insight);
  const replacements = insight.indicatorIds.flatMap((id, index) => {
    const indicator = indicators.get(id);
    const label = indicator ? privacyLabel(indicator, false) : fallbackLabel(sources[index] ?? '');
    return [sources[index], indicator?.name].filter((value): value is string => Boolean(value) && value !== label)
      .map(source => ({ source, label }));
  }).sort((a, b) => b.source.length - a.source.length);
  if (!replacements.length) return text.replace(EMOJI, '');
  const bySource = new Map(replacements.map(item => [item.source, item.label]));
  const pattern = replacements.map(item => escapeRegex(item.source)).join('|');
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, 'gu'), value => bySource.get(value) ?? value).replace(EMOJI, '');
}

/**
 * Privacy-aware labels of the snapshot's indicator references. A missing or
 * archived indicator keeps its stored reference instead of blocking the read.
 */
export function snapshotIndicatorLabels(
  insight: SavedInsight,
  indicators: Map<string, Indicator>,
  isNameRevealed: boolean
): string[] {
  const stored = storedLabels(insight);
  return insight.indicatorIds.map((id, position) => {
    const indicator = indicators.get(id);
    const fallback = stored[position] ?? `#${position + 1}`;
    return indicator ? privacyLabel(indicator, isNameRevealed) : isNameRevealed ? fallback : fallbackLabel(fallback);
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
  const labels = snapshotIndicatorLabels(insight, indicators, isNameRevealed);
  const resolveLabel = (indicatorId: string): string => {
    const index = insight.indicatorIds.indexOf(indicatorId);
    return labels[index] ?? '#';
  };
  // The preserved chart kinds never consult entries; the empty list documents
  // that no current record can leak into the historical chart.
  return insightChart(evidence, indicators, [], resolveLabel);
}