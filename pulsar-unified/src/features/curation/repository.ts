import {
  collection,
  doc,
  runTransaction,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  waitForPendingWrites,
  type DocumentData,
  type DocumentReference
} from 'firebase/firestore';
import { db } from '@lib/firebase/config';
import type { InsightDescription } from '@features/insights/describe';
import type { Insight } from '@features/insights/types';
import {
  buildSavedInsightDraft,
  curationEvidenceVersion,
  insightFeedbackDocumentId,
  isInsightFeedbackDocument,
  isSavedInsightDocument,
  savedInsightDocumentId,
  validateInsightFeedbackInput,
  validateSavedInsightDraft
} from './model';
import type { InsightFeedback, InsightFeedbackInput, SavedInsight } from './types';

/**
 * Firestore persistence for the curation storage (REQ-4-001).
 *
 * Every document lives under `users/{uid}`, so the Security Rules keep one
 * user away from another user's content, including listeners: a subscription
 * created before a session switch keeps reading the path of the UID it was
 * opened with, and the rules reject that path for any other UID.
 *
 * Writes are idempotent per hypothesis and per evidence version: the
 * deterministic document IDs make a repeated like or dislike converge on the
 * same document, never a duplicate. All timestamps come from the server clock
 * (`serverTimestamp`), never from the engine or the client, and the promises
 * only resolve after Firestore confirms the server commit.
 */

function timestampToIso(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date(0).toISOString();
}

function feedbackReference(uid: string, feedbackId: string): DocumentReference {
  return doc(db, 'users', uid, 'insightFeedback', feedbackId);
}

function savedInsightReference(uid: string, savedInsightId: string): DocumentReference {
  return doc(db, 'users', uid, 'savedInsights', savedInsightId);
}

/** Converts a stored document into domain data; invalid docs are dropped. */
function toInsightFeedback(id: string, data: DocumentData): InsightFeedback | null {
  if (!isInsightFeedbackDocument(data)) return null;
  return {
    id,
    hypothesisKey: data.hypothesisKey,
    evidenceVersion: data.evidenceVersion,
    action: data.action,
    createdAt: timestampToIso(data.createdAt)
  };
}

/** Converts a stored snapshot into domain data; invalid docs are dropped. */
function toSavedInsight(id: string, data: DocumentData): SavedInsight | null {
  if (!isSavedInsightDocument(data)) return null;
  return {
    id,
    type: data.type,
    hypothesisKey: data.hypothesisKey,
    evidenceVersion: data.evidenceVersion,
    indicatorIds: [...data.indicatorIds],
    category: data.category,
    sigil: data.sigil,
    headline: data.headline,
    metric: data.metric,
    basis: data.basis,
    filtro: data.filtro,
    limitation: data.limitation,
    ressalva: data.ressalva,
    detail: data.detail.map(line => ({ label: line.label, value: line.value })),
    period: { from: data.period.from, to: data.period.to },
    sampleSize: data.sampleSize,
    ...(data.evidenceJson == null ? {} : { evidenceJson: data.evidenceJson, headlineTemplate: data.headlineTemplate }),
    likedAt: timestampToIso(data.likedAt)
  };
}

/**
 * Persists one curation decision. The document ID is derived from the
 * hypothesis key and the evidence version, so re-evaluating the same version
 * is a no-op (or a plain `action` flip) and never rewrites `createdAt`.
 */
export async function saveInsightFeedback(uid: string, input: InsightFeedbackInput): Promise<void> {
  if (!uid) throw new Error('curation/no-session');
  const validationError = validateInsightFeedbackInput(input);
  if (validationError) throw new Error(validationError);

  const reference = feedbackReference(
    uid,
    insightFeedbackDocumentId(input.hypothesisKey, input.evidenceVersion)
  );
  await runTransaction(db, async transaction => {
    const existing = await transaction.get(reference);
    if (existing.exists()) {
      const data = existing.data();
      if (!isInsightFeedbackDocument(data)) throw new Error('curation/invalid-feedback');
      if (data.action !== input.action) transaction.update(reference, { action: input.action });
    } else {
      transaction.set(reference, {
        hypothesisKey: input.hypothesisKey,
        evidenceVersion: input.evidenceVersion,
        action: input.action,
        createdAt: serverTimestamp()
      });
    }
  });
  await waitForPendingWrites(db);
}

/**
 * Likes an insight atomically: snapshot and feedback commit together.
 * Transactions retry concurrent edits without duplicating snapshots. The snapshot is never mutated: a
 * second like of the same version is a no-op, even after the underlying
 * records are edited or deleted.
 */
export async function likeInsight(
  uid: string,
  insight: Insight,
  description: InsightDescription,
  headlineTemplate?: string
): Promise<void> {
  if (!uid) throw new Error('curation/no-session');
  const draft = buildSavedInsightDraft(insight, description, headlineTemplate);
  const draftError = validateSavedInsightDraft(draft);
  if (draftError) throw new Error(draftError);
  if (!draft.evidenceJson || !draft.headlineTemplate) throw new Error('curation/missing-evidence');

  const reference = savedInsightReference(
    uid,
    savedInsightDocumentId(draft.hypothesisKey, draft.evidenceVersion)
  );
  const feedbackRef = feedbackReference(
    uid,
    insightFeedbackDocumentId(draft.hypothesisKey, draft.evidenceVersion)
  );
  const legacyReference = insight.legacyEvidenceVersion && insight.legacyEvidenceVersion !== draft.evidenceVersion
    ? savedInsightReference(uid, savedInsightDocumentId(draft.hypothesisKey, insight.legacyEvidenceVersion))
    : null;
  await runTransaction(db, async transaction => {
    const [saved, feedback, legacySaved] = await Promise.all([
      transaction.get(reference),
      transaction.get(feedbackRef),
      legacyReference ? transaction.get(legacyReference) : Promise.resolve(null)
    ]);
    if (feedback.exists() && !isInsightFeedbackDocument(feedback.data()))
      throw new Error('curation/invalid-feedback');
    if (legacySaved?.exists() && !isSavedInsightDocument(legacySaved.data()))
      throw new Error('curation/invalid-snapshot');
    if (!saved.exists() && !legacySaved?.exists())
      transaction.set(reference, {
        ...draft,
        indicatorIds: [...draft.indicatorIds],
        detail: draft.detail.map(line => ({ ...line })),
        period: { ...draft.period },
        likedAt: serverTimestamp()
      });
    if (!feedback.exists())
      transaction.set(feedbackRef, {
        hypothesisKey: draft.hypothesisKey,
        evidenceVersion: draft.evidenceVersion,
        action: 'liked',
        createdAt: serverTimestamp()
      });
    else if (feedback.data().action !== 'liked')
      transaction.update(feedbackRef, { action: 'liked' });
  });
  await waitForPendingWrites(db);
}

/**
 * Dislikes an insight: hides exactly that evidence version. The hypothesis
 * can reappear when the engine produces a new version. The promise only resolves after
 * the server confirms the write, so the caller can only hide the card after
 * the decision is durably persisted.
 */
export async function dislikeInsight(uid: string, insight: Insight): Promise<void> {
  await saveInsightFeedback(uid, {
    hypothesisKey: insight.key,
    evidenceVersion: curationEvidenceVersion(insight),
    action: 'disliked'
  });
}

/** Reads the saved conclusions timeline (snapshots), newest like first. */
export function subscribeSavedInsights(
  uid: string,
  onChange: (insights: SavedInsight[]) => void,
  onError?: (error: unknown) => void
): () => void {
  let active = true;
  const unsubscribe = onSnapshot(
    query(collection(db, 'users', uid, 'savedInsights'), orderBy('likedAt', 'desc')),
    snapshot => {
      const insights = snapshot.docs
        .map(document => toSavedInsight(document.id, document.data()))
        .filter((insight): insight is SavedInsight => insight != null);
      if (active) onChange(insights);
    },
    error => {
      if (active) onError?.(error);
    }
  );
  return () => {
    active = false;
    unsubscribe();
  };
}

/** Reads the curation decisions, newest first. */
export function subscribeInsightFeedback(
  uid: string,
  onChange: (feedback: InsightFeedback[]) => void,
  onError?: (error: unknown) => void
): () => void {
  let active = true;
  const unsubscribe = onSnapshot(
    query(collection(db, 'users', uid, 'insightFeedback'), orderBy('createdAt', 'desc')),
    { includeMetadataChanges: true },
    snapshot => {
      // Ignore unconfirmed local writes; only server-acknowledged feedback can change the UI.
      if (snapshot.metadata?.hasPendingWrites) return;
      const feedback = snapshot.docs
        .map(document => toInsightFeedback(document.id, document.data()))
        .filter((item): item is InsightFeedback => item != null);
      if (active) onChange(feedback);
    },
    error => {
      if (active) onError?.(error);
    }
  );
  return () => {
    active = false;
    unsubscribe();
  };
}
