import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ segments })),
  doc: vi.fn(),
  runTransaction: vi.fn(),
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn((reference: unknown) => reference),
  serverTimestamp: vi.fn(),
  waitForPendingWrites: vi.fn()
}));
vi.mock('firebase/firestore', () => mocks);
vi.mock('@lib/firebase/config', () => ({ db: {} }));
import { subscribeInsightFeedback, subscribeSavedInsights } from './repository';

const timestamp = { toDate: () => new Date('2026-11-28T12:00:00.000Z') };
const feedback = {
  hypothesisKey: 'trend:energy',
  evidenceVersion: 'trend:energy#v1',
  action: 'liked',
  createdAt: timestamp
};
const snapshot = {
  type: 'trend',
  hypothesisKey: feedback.hypothesisKey,
  evidenceVersion: feedback.evidenceVersion,
  indicatorIds: ['energy'],
  category: 'Tendência',
  sigil: null,
  headline: 'Conclusão salva.',
  metric: null,
  basis: '14 dias',
  filtro: null,
  limitation: null,
  ressalva: null,
  detail: [],
  period: { from: '2026-11-01', to: '2026-11-28' },
  sampleSize: 0,
  likedAt: timestamp
};
beforeEach(() => vi.clearAllMocks());

describe('curation listener lifecycle', () => {
  it('does not publish unconfirmed feedback', () => {
    let callback!: (value: unknown) => void;
    mocks.onSnapshot.mockImplementation((_query, _options, data) => { callback = data; return () => {}; });
    const listener = vi.fn();
    const cancel = subscribeInsightFeedback('owner', listener);
    const docs = [{ id: 'saved', data: () => feedback }];
    callback({ metadata: { hasPendingWrites: true }, docs });
    expect(listener).not.toHaveBeenCalled();
    callback({ metadata: { hasPendingWrites: false }, docs });
    expect(listener).toHaveBeenCalledTimes(1);
    cancel();
  });

  it.each([
    ['feedback', subscribeInsightFeedback, feedback],
    ['snapshots', subscribeSavedInsights, snapshot]
  ] as const)(
    'ignores queued %s data/errors after unsubscribe and keeps the next UID separate',
    (_name, subscribe, value) => {
      const queued: { data: (value: unknown) => void; error: (error: unknown) => void }[] = [];
      const unsubscribeServer = vi.fn();
      mocks.onSnapshot.mockImplementation((_query, dataOrOptions, errorOrData, maybeError) => {
        const data = typeof dataOrOptions === 'function' ? dataOrOptions : errorOrData;
        const error = typeof dataOrOptions === 'function' ? errorOrData : maybeError;
        queued.push({ data, error });
        return unsubscribeServer;
      });
      const ownerListener = vi.fn();
      const ownerError = vi.fn();
      const cancel = subscribe('owner', ownerListener, ownerError);
      const ownerCallback = queued[0];
      ownerCallback.data({ docs: [{ id: 'saved', data: () => value }] });
      expect(ownerListener).toHaveBeenCalledTimes(1);
      cancel();
      const nextListener = vi.fn();
      const cancelNext = subscribe('next-owner', nextListener);
      ownerCallback.data({ docs: [{ id: 'late-owner-data', data: () => value }] });
      ownerCallback.error(new Error('late-owner-error'));
      expect(ownerListener).toHaveBeenCalledTimes(1);
      expect(ownerError).not.toHaveBeenCalled();
      expect(nextListener).not.toHaveBeenCalled();
      queued[1].data({ docs: [{ id: 'next-data', data: () => value }] });
      expect(nextListener).toHaveBeenCalledTimes(1);
      expect(mocks.collection.mock.calls.map(call => call[2])).toEqual(['owner', 'next-owner']);
      expect(unsubscribeServer).toHaveBeenCalledTimes(1);
      cancelNext();
    }
  );
});
