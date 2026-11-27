import { useCallback, useEffect, useState } from 'react';
import { subscribeIndicators } from './repository';
import type { Indicator } from './types';

export interface IndicatorsState {
  indicators: Indicator[];
  /** True until the first snapshot (or the cached copy) arrives. */
  loading: boolean;
  /** Non-empty when the listener failed; cached indicators stay visible. */
  error: string;
  /** Forces a new subscription cycle after a listener failure. */
  retry: () => void;
}

const INDICATOR_ERROR_MESSAGE =
  'Não foi possível carregar seus indicadores. Verifique a conexão e tente novamente.';

/**
 * Subscribes to the owner indicators. The first emission is synchronous
 * (local cache first), so `loading` only stays true while there is neither a
 * snapshot nor a cached copy. A listener failure never fabricates indicators:
 * the cached copy stays visible and the failure becomes an explicit `error`
 * that the caller can retry.
 */
export function useIndicators(uid?: string): IndicatorsState {
  const [indicators, setIndicators] = useState<Indicator[]>([]);
  const [loading, setLoading] = useState(Boolean(uid));
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!uid) {
      setIndicators([]);
      setLoading(false);
      setError('');
      return;
    }

    setError('');
    return subscribeIndicators(
      uid,
      (next) => {
        setIndicators(next);
        setLoading(false);
      },
      () => {
        setLoading(false);
        setError(INDICATOR_ERROR_MESSAGE);
      }
    );
  }, [uid, attempt]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  return { indicators, loading, error, retry };
}