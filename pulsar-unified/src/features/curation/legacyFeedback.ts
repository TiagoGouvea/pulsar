import type { Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import { buildInsights } from '@features/insights/engine';
import type { Insight } from '@features/insights/types';
import { curationEvidenceVersion, insightFeedbackDocumentId } from './model';
import type { InsightFeedback } from './types';

function localDay(iso: string): string | null {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Resolve legacy decisions only against a reconstructed engine version, never by hypothesis alone as proof of equivalence. */
export function resolveLegacyFeedback(
  current: Insight[], indicators: Indicator[], entries: Entry[], feedback: InsightFeedback[]
): { liked: Set<string>; disliked: Set<string> } {
  const liked = new Set<string>();
  const disliked = new Set<string>();
  const currentByKey = new Map(current.map(insight => [insight.key, insight]));
  const projections = new Map<string, Insight[]>();
  for (const item of feedback) {
    if (/^material1-[0-9a-f]{32}$/.test(item.evidenceVersion)) continue;
    const insight = currentByKey.get(item.hypothesisKey);
    if (!insight) continue;
    const id = insightFeedbackDocumentId(insight.key, curationEvidenceVersion(insight));
    let matches = insight.legacyEvidenceVersion === item.evidenceVersion;
    if (!matches) {
      const day = localDay(item.createdAt);
      if (day) {
        let projected = projections.get(day);
        if (!projected) {
          projected = buildInsights({ indicators, entries, today: day }).insights;
          projections.set(day, projected);
        }
        const historical = projected.find(candidate => candidate.key === item.hypothesisKey && candidate.legacyEvidenceVersion === item.evidenceVersion);
        if (historical) {
          matches = curationEvidenceVersion(historical) === curationEvidenceVersion(insight);
        }
      }
    }
    if (item.action === 'disliked' && matches) disliked.add(id);
    if (item.action === 'liked' && matches) liked.add(id);
  }
  return { liked, disliked };
}
