import type { InsightDetailLine } from '@features/insights/describe';
import type { InsightKind } from '@features/insights/types';

/**
 * Curation storage for REQ-4-001.
 *
 * Two user-scoped collections persist the curation decisions of the insights
 * stage:
 *
 * - `users/{uid}/insightFeedback/{feedbackId}`: one like/dislike per
 *   hypothesis and per evidence version. A dislike hides exactly that
 *   version; the hypothesis only reappears when the engine produces
 *   materially new evidence (a new `evidenceVersion`).
 * - `users/{uid}/savedInsights/{savedInsightId}`: immutable snapshot of a
 *   liked insight (structured phrase, metrics, sample and period), kept in a
 *   private timeline. Snapshots never change, not even after the underlying
 *   records are edited or deleted.
 *
 * Both documents are idempotent per hypothesis/version: the deterministic
 * document IDs make a repeated write converge on the same document instead of
 * creating duplicates. Absence of a document means "no decision" or "not
 * saved"; explicit zero and false values are legitimate stored values.
 */

/** The only two curation actions the product knows (spec 6.4). */
export type CurationAction = 'liked' | 'disliked';

/** Server commit time as reported by Firestore (`toDate()` available). */
export interface FirestoreTimestamp {
  toDate(): Date;
}

/** Stored shape of `users/{uid}/insightFeedback/{feedbackId}`. */
export interface InsightFeedbackDocument {
  /** Stable hypothesis key, e.g. `association:factorId:resultId`. */
  hypothesisKey: string;
  /** Evidence fingerprint the decision refers to. */
  evidenceVersion: string;
  action: CurationAction;
  createdAt: FirestoreTimestamp;
}

/** Stored shape of `users/{uid}/savedInsights/{savedInsightId}`. */
export interface SavedInsightDocument {
  type: InsightKind;
  hypothesisKey: string;
  evidenceVersion: string;
  indicatorIds: string[];
  /** Card category at save time, e.g. "Possível associação". */
  category: string;
  /** Privacy-aware indicator label at save time; null for the day portrait. */
  sigil: string | null;
  /** The structured sentence the user read when they liked the insight. */
  headline: string;
  /** Compact metric chip at save time; null when not applicable. */
  metric: string | null;
  /** Sample and analyzed period line at save time. */
  basis: string;
  /** Which days entered the calculation at save time; null when not shown. */
  filtro: string | null;
  /** Fixed data/health limitation caution at save time; null for factuals. */
  limitation: string | null;
  /** Fixed interpretation caution at save time; null for factuals. */
  ressalva: string | null;
  /** The real numbers used by the calculation at save time. */
  detail: InsightDetailLine[];
  /** Analyzed period in local dates (YYYY-MM-DD). */
  period: { from: string; to: string };
  /** Primary sample size in days (or records of the day); zero is valid. */
  sampleSize: number;
  /** Optional structured evidence for snapshots created by the like action. */
  evidenceJson?: string;
  headlineTemplate?: string;
  likedAt: FirestoreTimestamp;
}

/** Domain feedback after the server commit time is materialized. */
export interface InsightFeedback {
  readonly id: string;
  readonly hypothesisKey: string;
  readonly evidenceVersion: string;
  readonly action: CurationAction;
  /** ISO string of the server commit time. */
  readonly createdAt: string;
}

/** Domain snapshot after the server commit time is materialized. */
export interface SavedInsight {
  readonly id: string;
  readonly type: InsightKind;
  readonly hypothesisKey: string;
  readonly evidenceVersion: string;
  readonly indicatorIds: readonly string[];
  readonly category: string;
  readonly sigil: string | null;
  readonly headline: string;
  readonly metric: string | null;
  readonly basis: string;
  readonly filtro: string | null;
  readonly limitation: string | null;
  readonly ressalva: string | null;
  readonly detail: readonly InsightDetailLine[];
  readonly period: { readonly from: string; readonly to: string };
  readonly sampleSize: number;
  readonly evidenceJson?: string;
  readonly headlineTemplate?: string;
  /** ISO string of the server commit time. */
  readonly likedAt: string;
}

/** Input of a curation decision, derived from an `Insight`. */
export interface InsightFeedbackInput {
  readonly hypothesisKey: string;
  readonly evidenceVersion: string;
  readonly action: CurationAction;
}

/**
 * Snapshot data derived deterministically from the insight and its rendered
 * description. The repository adds the server `likedAt` and the deterministic
 * document ID; nothing here depends on the wall clock.
 */
export interface SavedInsightDraft {
  readonly type: InsightKind;
  readonly hypothesisKey: string;
  readonly evidenceVersion: string;
  readonly indicatorIds: readonly string[];
  readonly category: string;
  readonly sigil: string | null;
  readonly headline: string;
  readonly metric: string | null;
  readonly basis: string;
  readonly filtro: string | null;
  readonly limitation: string | null;
  readonly ressalva: string | null;
  readonly detail: readonly InsightDetailLine[];
  readonly period: { readonly from: string; readonly to: string };
  readonly sampleSize: number;
  readonly evidenceJson?: string;
  readonly headlineTemplate?: string;
}
