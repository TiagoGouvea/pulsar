import { shortDayLabel } from '@features/insights/dates';
import type { SavedInsight } from './types';

/**
 * Deterministic timeline helpers for the saved conclusions (REQ-4-001).
 *
 * The timeline renders exactly what was stored when the user liked the
 * insight: no helper here reads the current indicators or entries, so
 * renaming, archiving or deleting an indicator afterwards can never rewrite a
 * saved conclusion. All functions are pure and never depend on the wall
 * clock: the saved date is formatted from the stored server commit time.
 */

const SAVED_AT_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric'
});

/**
 * Keeps one snapshot per hypothesis/evidence identity. The deterministic
 * document IDs already prevent duplicates server-side; this guard keeps the
 * timeline single even if a listener ever replays a document twice.
 */
export function uniqueSavedInsights(insights: readonly SavedInsight[]): SavedInsight[] {
  const seen = new Set<string>();
  const unique: SavedInsight[] = [];
  for (const insight of insights) {
    const identity = `${insight.hypothesisKey}#${insight.evidenceVersion}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    unique.push(insight);
  }
  return unique;
}

/**
 * Deterministic timeline order: newest like first. Ties on the server commit
 * time are broken by the snapshot identity (hypothesis key and evidence
 * version), so the order never depends on the listener delivery order.
 */
export function orderSavedInsights(insights: readonly SavedInsight[]): SavedInsight[] {
  return [...insights].sort((left, right) => {
    const byTime = right.likedAt.localeCompare(left.likedAt);
    if (byTime !== 0) return byTime;
    return left.id.localeCompare(right.id);
  });
}

/** Deduplicated and deterministically ordered timeline entries. */
export function timelineSavedInsights(insights: readonly SavedInsight[]): SavedInsight[] {
  return orderSavedInsights(uniqueSavedInsights(insights));
}

/** Long pt-BR label of the stored save time, e.g. `20 de novembro de 2026`. */
export function savedAtLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : SAVED_AT_FORMAT.format(date);
}

/** Short pt-BR label of the stored analyzed window, e.g. `22 de out. a 20 de nov.`. */
export function timelineWindowLabel(period: { readonly from: string; readonly to: string }): string {
  return `${shortDayLabel(period.from)} a ${shortDayLabel(period.to)}`;
}