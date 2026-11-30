import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InsightDescription } from '@features/insights/types';

const mocks = vi.hoisted(() => {
  return {
    collection: vi.fn((db: unknown, ...segments: string[]) => ({
      kind: 'collection',
      db,
      segments
    })),
    doc: vi.fn((db: unknown, ...args: unknown[]) => ({ path: args.join('/') })),
    getDoc: vi.fn(),
    runTransaction: vi.fn(),
    onSnapshot: vi.fn(),
    orderBy: vi.fn((field: string, direction: string) => ({ field, direction })),
    query: vi.fn((reference: unknown) => reference),
    serverTimestamp: vi.fn(() => ({ serverTimestamp: true })),
    setDoc: vi.fn(),
    updateDoc: vi.fn(),
    waitForPendingWrites: vi.fn()
  };
});

vi.mock('firebase/firestore', () => mocks);

vi.mock('@lib/firebase/config', () => ({
  db: { name: 'test-db' }
}));

import {
  dislikeInsight,
  likeInsight,
  subscribeInsightFeedback,
  subscribeSavedInsights
} from './repository';
import type { Insight } from '@features/insights/types';

/**
 * REQ-4-001: curation persistence. Writes are idempotent per hypothesis and
 * evidence version, snapshots are created exactly once, all timestamps come
 * from the server clock, and every promise only resolves after the server
 * confirms the commit. No write ever depends on the engine's implicit clock.
 */

const UID = 'uid-1';
const KEY = 'association:exe:ene';
const VERSION = `${KEY}#abc123`;

function insight(): Insight {
  return {
    kind: 'association',
    key: KEY,
    insightClass: 'association',
    quality: 'exploratory',
    noveltyDate: '2026-11-20',
    strength: 1.1,
    orderSample: 8,
    evidenceVersion: VERSION,
    factorId: 'exe',
    resultId: 'ene',
    pairedDays: 8,
    period: { from: '2026-10-22', to: '2026-11-20' },
    rule: 'booleanFactorScale010Result',
    trueDays: 4,
    falseDays: 4,
    trueResultMean: 7.75,
    falseResultMean: 5.5,
    difference: 2.25,
    threshold: 1,
    standardDeviation: null
  } as Insight;
}

function description(): InsightDescription {
  return {
    category: 'Possível associação',
    sigil: 'EXE',
    headline: 'Nos dias com Exercício: Sim, sua Energia foi maior.',
    metric: null,
    basis: 'Base: 8 dias pareados entre duas semanas',
    filtro: null,
    limitation: 'Dados de autorrelato, sem verificação externa.',
    ressalva: 'Associação não é causalidade.',
    detail: [{ label: 'Dias pareados', value: '8' }]
  };
}

function existingDoc(data: Record<string, unknown> | null) {
  return {
    exists: () => data != null,
    data: () => data ?? {}
  };
}

function existingFeedback(action: 'liked' | 'disliked') {
  return {
    hypothesisKey: KEY,
    evidenceVersion: VERSION,
    action,
    createdAt: { toDate: () => new Date(0) }
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getDoc.mockReset();
  mocks.getDoc.mockResolvedValue(existingDoc(null));
  mocks.runTransaction.mockImplementation(
    async (_db: unknown, update: (transaction: unknown) => Promise<void>) => {
      const writes: Promise<unknown>[] = [];
      const transaction = {
        get: mocks.getDoc,
        set: (...args: unknown[]) => {
          writes.push(Promise.resolve(mocks.setDoc(...args) as unknown));
          return transaction;
        },
        update: (...args: unknown[]) => {
          writes.push(Promise.resolve(mocks.updateDoc(...args) as unknown));
          return transaction;
        }
      };
      await update(transaction);
      await Promise.all(writes);
    }
  );
  mocks.waitForPendingWrites.mockResolvedValue(undefined);
  mocks.setDoc.mockResolvedValue(undefined);
  mocks.updateDoc.mockResolvedValue(undefined);
});

describe('likeInsight', () => {
  it('commits the immutable snapshot and feedback atomically', async () => {
    mocks.getDoc.mockResolvedValue(existingDoc(null));

    await likeInsight(UID, insight(), description(), '{{0}} e {{1}}');

    expect(mocks.setDoc).toHaveBeenCalledTimes(2);
    const [snapshotReference, snapshotData] = mocks.setDoc.mock.calls[0];
    expect(snapshotReference.path).toMatch(
      new RegExp(`^users/${UID}/savedInsights/si${KEY}#${VERSION}$`)
    );
    expect(snapshotData).toEqual({
      evidenceJson: JSON.stringify(insight()),
      headlineTemplate: '{{0}} e {{1}}',
      type: 'association',
      hypothesisKey: KEY,
      evidenceVersion: VERSION,
      indicatorIds: ['exe', 'ene'],
      category: 'Possível associação',
      sigil: 'EXE',
      headline: 'Nos dias com Exercício: Sim, sua Energia foi maior.',
      metric: null,
      basis: 'Base: 8 dias pareados entre duas semanas',
      filtro: null,
      limitation: 'Dados de autorrelato, sem verificação externa.',
      ressalva: 'Associação não é causalidade.',
      detail: [{ label: 'Dias pareados', value: '8' }],
      period: { from: '2026-10-22', to: '2026-11-20' },
      sampleSize: 8,
      likedAt: { serverTimestamp: true }
    });

    const [feedbackReference, feedbackData] = mocks.setDoc.mock.calls[1];
    expect(feedbackReference.path).toMatch(
      new RegExp(`^users/${UID}/insightFeedback/fb${KEY}#${VERSION}$`)
    );
    expect(feedbackData).toEqual({
      hypothesisKey: KEY,
      evidenceVersion: VERSION,
      action: 'liked',
      createdAt: { serverTimestamp: true }
    });
    expect(mocks.updateDoc).not.toHaveBeenCalled();
    expect(mocks.waitForPendingWrites).toHaveBeenCalled();
  });

  it('is idempotent: an existing snapshot and an equal feedback write nothing', async () => {
    mocks.getDoc.mockImplementation((reference: { path: string }) =>
      existingDoc(
        reference.path.includes('savedInsights') ? { saved: true } : existingFeedback('liked')
      )
    );

    await likeInsight(UID, insight(), description(), '{{0}} e {{1}}');

    expect(mocks.setDoc).not.toHaveBeenCalled();
    expect(mocks.updateDoc).not.toHaveBeenCalled();
    expect(mocks.waitForPendingWrites).toHaveBeenCalled();
  });

  it('flips an existing dislike into a like without rewriting the snapshot', async () => {
    mocks.getDoc.mockImplementation((reference: { path: string }) =>
      existingDoc(
        reference.path.includes('savedInsights') ? { saved: true } : existingFeedback('disliked')
      )
    );

    await likeInsight(UID, insight(), description(), '{{0}} e {{1}}');

    expect(mocks.setDoc).not.toHaveBeenCalled();
    expect(mocks.updateDoc).toHaveBeenCalledTimes(1);
    const [reference, patch] = mocks.updateDoc.mock.calls[0];
    expect(reference.path).toMatch(/insightFeedback/);
    expect(patch).toEqual({ action: 'liked' });
  });

  it('rejects the like when the server denies the snapshot write', async () => {
    // A rules denial (or any server failure) rejects the whole like: the
    // caller never sees success and no feedback is left behind.
    mocks.getDoc.mockResolvedValue(existingDoc(null));
    mocks.runTransaction.mockRejectedValueOnce(new Error('permission-denied'));

    await expect(likeInsight(UID, insight(), description(), '{{0}} e {{1}}')).rejects.toThrow('permission-denied');
    expect(mocks.setDoc).not.toHaveBeenCalled();
  });

  it('rejects the like when the server confirmation fails', async () => {
    // The promise only resolves after the server confirms the commit.
    mocks.getDoc.mockResolvedValue(existingDoc(null));
    mocks.waitForPendingWrites.mockRejectedValue(new Error('unavailable'));

    await expect(likeInsight(UID, insight(), description(), '{{0}} e {{1}}')).rejects.toThrow('unavailable');
  });
});

describe('dislikeInsight', () => {
  it('persists the dislike only after the server confirms the write', async () => {
    mocks.getDoc.mockResolvedValue(existingDoc(null));

    await dislikeInsight(UID, insight());

    expect(mocks.setDoc).toHaveBeenCalledTimes(1);
    const [reference, data] = mocks.setDoc.mock.calls[0];
    expect(reference.path).toMatch(/insightFeedback/);
    expect(data).toEqual({
      hypothesisKey: KEY,
      evidenceVersion: VERSION,
      action: 'disliked',
      createdAt: { serverTimestamp: true }
    });
    expect(mocks.waitForPendingWrites).toHaveBeenCalled();
  });

  it('keeps the original createdAt when the action already exists', async () => {
    mocks.getDoc.mockResolvedValue(existingDoc(existingFeedback('liked')));

    await dislikeInsight(UID, insight());

    expect(mocks.setDoc).not.toHaveBeenCalled();
    expect(mocks.updateDoc).toHaveBeenCalledWith(expect.anything(), { action: 'disliked' });
  });

  it('does nothing when the same dislike is already stored', async () => {
    mocks.getDoc.mockResolvedValue(existingDoc(existingFeedback('disliked')));

    await dislikeInsight(UID, insight());

    expect(mocks.setDoc).not.toHaveBeenCalled();
    expect(mocks.updateDoc).not.toHaveBeenCalled();
  });

  it('rejects the dislike when the server denies the write', async () => {
    mocks.getDoc.mockResolvedValue(existingDoc(null));
    mocks.setDoc.mockRejectedValue(new Error('permission-denied'));

    await expect(dislikeInsight(UID, insight())).rejects.toThrow('permission-denied');
  });

  it('rejects a flip when the server denies the update', async () => {
    mocks.getDoc.mockResolvedValue(existingDoc(existingFeedback('liked')));
    mocks.updateDoc.mockRejectedValue(new Error('permission-denied'));

    await expect(dislikeInsight(UID, insight())).rejects.toThrow('permission-denied');
  });
});

describe('input guards', () => {
  it('rejects a write without a session before touching Firestore', async () => {
    await expect(likeInsight('', insight(), description())).rejects.toThrow('curation/no-session');
    await expect(dislikeInsight('', insight())).rejects.toThrow('curation/no-session');
    expect(mocks.setDoc).not.toHaveBeenCalled();
  });

  it('rejects an invalid snapshot draft with a pt-BR message and never queues it', async () => {
    const emptyHeadline = { ...description(), headline: '' };
    await expect(likeInsight(UID, insight(), emptyHeadline)).rejects.toThrow(/frase/);
    expect(mocks.getDoc).not.toHaveBeenCalled();
    expect(mocks.setDoc).not.toHaveBeenCalled();
  });
});

describe('subscribeSavedInsights', () => {
  it('surfaces only valid snapshots, with the server time materialized', async () => {
    const valid = {
      type: 'association',
      hypothesisKey: KEY,
      evidenceVersion: VERSION,
      indicatorIds: ['exe', 'ene'],
      category: 'Possível associação',
      sigil: null,
      headline: 'Frase salva.',
      metric: null,
      basis: 'Base: 8 dias pareados',
      filtro: null,
      limitation: null,
      ressalva: null,
      detail: [],
      period: { from: '2026-10-22', to: '2026-11-20' },
      sampleSize: 0,
      likedAt: { toDate: () => new Date('2026-11-20T12:00:00.000Z') }
    };
    mocks.onSnapshot.mockImplementation((_reference, onChange) => {
      onChange({
        docs: [
          { id: 'valid-1', data: () => valid },
          { id: 'invalid-1', data: () => ({ ...valid, private: true }) }
        ]
      });
      return () => undefined;
    });

    const listener = vi.fn();
    subscribeSavedInsights(UID, listener);

    expect(listener).toHaveBeenCalledTimes(1);
    const [insights] = listener.mock.calls[0];
    expect(insights).toHaveLength(1);
    expect(insights[0].id).toBe('valid-1');
    expect(insights[0].likedAt).toBe('2026-11-20T12:00:00.000Z');
    expect(insights[0].sampleSize).toBe(0);
  });

  it('queries the snapshots scoped to the caller UID, newest like first', () => {
    mocks.onSnapshot.mockReturnValue(() => undefined);
    subscribeSavedInsights(UID, vi.fn());

    expect(mocks.collection).toHaveBeenCalledWith(
      { name: 'test-db' },
      'users',
      UID,
      'savedInsights'
    );
    expect(mocks.orderBy).toHaveBeenCalledWith('likedAt', 'desc');
  });

  it('forwards listener errors to the caller', () => {
    const failure = new Error('permission-denied');
    mocks.onSnapshot.mockImplementation((_reference, _onChange, onError) => {
      onError?.(failure);
      return () => undefined;
    });

    const onError = vi.fn();
    subscribeSavedInsights(UID, vi.fn(), onError);
    expect(onError).toHaveBeenCalledWith(failure);
  });
});

describe('subscribeInsightFeedback', () => {
  it('surfaces only valid feedback documents', () => {
    const valid = {
      hypothesisKey: KEY,
      evidenceVersion: VERSION,
      action: 'disliked',
      createdAt: { toDate: () => new Date('2026-11-20T12:00:00.000Z') }
    };
    mocks.onSnapshot.mockImplementation((_reference, _options, onChange) => {
      onChange({
        docs: [
          { id: 'valid-1', data: () => valid },
          { id: 'invalid-1', data: () => ({ ...valid, action: 'loved' }) }
        ]
      });
      return () => undefined;
    });

    const listener = vi.fn();
    subscribeInsightFeedback(UID, listener);

    expect(listener).toHaveBeenCalledTimes(1);
    const [feedback] = listener.mock.calls[0];
    expect(feedback).toHaveLength(1);
    expect(feedback[0]).toEqual({
      id: 'valid-1',
      hypothesisKey: KEY,
      evidenceVersion: VERSION,
      action: 'disliked',
      createdAt: '2026-11-20T12:00:00.000Z'
    });
  });

  it('queries the feedback scoped to the caller UID, newest first', () => {
    mocks.onSnapshot.mockReturnValue(() => undefined);
    subscribeInsightFeedback(UID, vi.fn());

    expect(mocks.collection).toHaveBeenCalledWith(
      { name: 'test-db' },
      'users',
      UID,
      'insightFeedback'
    );
    expect(mocks.orderBy).toHaveBeenCalledWith('createdAt', 'desc');
  });

  it('forwards listener errors to the caller, the session-switch channel', () => {
    // After a session switch the stale UID path is rejected by the rules and
    // the listener surfaces the failure through this error channel.
    const failure = new Error('permission-denied');
    mocks.onSnapshot.mockImplementation((_reference, _options, _onChange, onError) => {
      onError?.(failure);
      return () => undefined;
    });

    const onError = vi.fn();
    subscribeInsightFeedback(UID, vi.fn(), onError);
    expect(onError).toHaveBeenCalledWith(failure);
  });
});
