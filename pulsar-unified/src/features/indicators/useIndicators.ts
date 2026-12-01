import { useCallback, useEffect, useState } from 'react';
import { subscribeIndicators } from './repository';
import type { Indicator } from './types';

export interface IndicatorsState {
  indicators: Indicator[];
  loading: boolean;
  error: string;
  retry: () => void;
}

interface SessionState {
  uid: string | undefined;
  indicators: Indicator[];
  loading: boolean;
  error: string;
}

function initialState(uid: string | undefined): SessionState {
  return { uid, indicators: [], loading: Boolean(uid), error: '' };
}

export function useIndicators(uid?: string): IndicatorsState {
  const [state, setState] = useState(() => initialState(uid));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState(initialState(uid));
    if (!uid) return () => { active = false; };
    const unsubscribe = subscribeIndicators(uid, next => {
      if (active) setState({ uid, indicators: next, loading: false, error: '' });
    }, () => {
      if (active) setState(previous => previous.uid === uid
        ? { ...previous, loading: false, error: 'Não foi possível carregar seus indicadores. Verifique a conexão e tente novamente.' }
        : previous);
    });
    return () => { active = false; unsubscribe(); };
  }, [uid, attempt]);

  const retry = useCallback(() => setAttempt(current => current + 1), []);
  return { ...(state.uid === uid ? state : initialState(uid)), retry };
}
