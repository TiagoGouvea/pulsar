import { useCallback, useEffect, useState } from 'react';
import { subscribeEntries } from './repository';
import type { Entry } from './types';

export interface EntriesState {
  entries: Entry[];
  loading: boolean;
  error: string;
  retry: () => void;
}

interface SessionState {
  uid: string | undefined;
  entries: Entry[];
  loading: boolean;
  error: string;
}

function initialState(uid: string | undefined): SessionState {
  return { uid, entries: [], loading: Boolean(uid), error: '' };
}

export function useEntries(uid?: string): EntriesState {
  const [state, setState] = useState(() => initialState(uid));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState(initialState(uid));
    if (!uid) return () => { active = false; };
    const unsubscribe = subscribeEntries(uid, next => {
      if (active) setState({ uid, entries: next, loading: false, error: '' });
    }, () => {
      if (active) setState(previous => previous.uid === uid
        ? { ...previous, loading: false, error: 'Não foi possível carregar seus registros. Verifique a conexão e tente novamente.' }
        : previous);
    });
    return () => { active = false; unsubscribe(); };
  }, [uid, attempt]);

  const retry = useCallback(() => setAttempt(current => current + 1), []);
  return { ...(state.uid === uid ? state : initialState(uid)), retry };
}
