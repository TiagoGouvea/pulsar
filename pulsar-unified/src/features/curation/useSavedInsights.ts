import { useEffect, useRef, useState } from 'react';
import { timelineSavedInsights } from './timeline';
import { subscribeSavedInsights } from './repository';
import type { SavedInsight } from './types';

interface SavedInsightsState {
  uid: string | undefined;
  loading: boolean;
  error: boolean;
  insights: SavedInsight[];
}

function initialState(uid: string | undefined): SavedInsightsState {
  return { uid, loading: Boolean(uid), error: false, insights: [] };
}

/**
 * Subscribes to the saved conclusions timeline of the authenticated user.
 *
 * The snapshots arrive exactly as they were stored when the user liked the
 * insight; the hook only deduplicates the same hypothesis/version and orders
 * the timeline deterministically (newest first, ties broken by identity). It
 * never recomputes any text or metric from the current records.
 *
 * Like `useLikes`, the subscription belongs to the UID it was opened with: a
 * session switch (logout, login or account change) cancels the previous
 * subscription and discards its late callbacks, so data of one account is
 * never surfaced under another.
 */
export function useSavedInsights(uid: string | undefined) {
  const [state, setState] = useState<SavedInsightsState>(() => initialState(uid));
  const [attempt, setAttempt] = useState(0);
  const session = useRef(0);

  useEffect(() => {
    const current = ++session.current;
    setState(initialState(uid));
    if (!uid) return;
    const unsubscribe = subscribeSavedInsights(
      uid,
      insights => {
        if (session.current !== current) return;
        setState(previous =>
          previous.uid === uid
            ? { ...previous, loading: false, error: false, insights: timelineSavedInsights(insights) }
            : previous
        );
      },
      () => {
        if (session.current !== current) return;
        setState(previous =>
          previous.uid === uid ? { ...previous, loading: false, error: true } : previous
        );
      }
    );
    return () => {
      ++session.current;
      unsubscribe();
    };
  }, [uid, attempt]);

  return {
    ...(state.uid === uid ? state : initialState(uid)),
    retry: () => setAttempt(value => value + 1)
  };
}