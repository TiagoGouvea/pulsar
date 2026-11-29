import { useEffect, useRef, useState } from 'react';
import type { InsightCard } from '@features/insights/useInsights';
import { insightFeedbackDocumentId } from './model';
import { likeInsight, subscribeInsightFeedback } from './repository';

interface State {
  uid: string | undefined;
  loading: boolean;
  error: boolean;
  liked: Set<string>;
  pending: Set<string>;
  failed: Set<string>;
}

function empty(uid: string | undefined): State {
  return { uid, loading: Boolean(uid), error: false, liked: new Set(), pending: new Set(), failed: new Set() };
}

export function useLikes(uid: string | undefined) {
  const [state, setState] = useState<State>(() => empty(uid));
  const [attempt, setAttempt] = useState(0);
  const session = useRef(0);
  const locks = useRef(new Set<string>());

  useEffect(() => {
    const current = ++session.current;
    locks.current = new Set();
    setState(empty(uid));
    if (!uid) return;
    const unsubscribe = subscribeInsightFeedback(uid, (feedback) => {
      if (session.current !== current) return;
      const liked = new Set(feedback.filter(item => item.action === 'liked').map(item => item.id));
      setState(previous => previous.uid === uid ? { ...previous, loading: false, error: false, liked } : previous);
    }, () => {
      if (session.current === current) setState(previous => previous.uid === uid ? { ...previous, loading: false, error: true } : previous);
    });
    return () => { ++session.current; unsubscribe(); };
  }, [uid, attempt]);

  async function like(card: InsightCard) {
    const id = insightFeedbackDocumentId(card.insight.key, card.insight.evidenceVersion);
    if (!uid || state.uid !== uid || state.loading || state.error || state.liked.has(id) || locks.current.has(id)) return;
    const current = session.current;
    locks.current.add(id);
    setState(previous => ({ ...previous, pending: new Set(previous.pending).add(id), failed: new Set([...previous.failed].filter(key => key !== id)) }));
    try {
      // Never create a new snapshot from display text alone.
      if (!card.headlineTemplate) throw new Error('curation/missing-template');
      await likeInsight(uid, card.insight, card.description, card.headlineTemplate);
      if (session.current !== current) return;
      setState(previous => ({ ...previous, liked: new Set(previous.liked).add(id) }));
    } catch {
      if (session.current === current) setState(previous => ({ ...previous, failed: new Set(previous.failed).add(id) }));
    } finally {
      if (session.current === current) {
        locks.current.delete(id);
        setState(previous => ({ ...previous, pending: new Set([...previous.pending].filter(key => key !== id)) }));
      }
    }
  }

  return { ...(state.uid === uid ? state : empty(uid)), like, retry: () => setAttempt(value => value + 1) };
}
