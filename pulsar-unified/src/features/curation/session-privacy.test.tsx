import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLikes } from './useLikes';
import { useSavedInsights } from './useSavedInsights';
import { useIndicators } from '@features/indicators/useIndicators';
import { useEntries } from '@features/entries/useEntries';
import type { SavedInsight, InsightFeedback } from './types';
import type { Indicator } from '@features/indicators/types';
import type { Entry } from '@features/entries/types';

const mocks = vi.hoisted(() => ({ feedback: vi.fn(), saved: vi.fn(), indicators: vi.fn(), entries: vi.fn() }));
vi.mock('./repository', () => ({ subscribeInsightFeedback: mocks.feedback, subscribeSavedInsights: mocks.saved }));
vi.mock('@features/indicators/repository', () => ({ subscribeIndicators: mocks.indicators }));
vi.mock('@features/entries/repository', () => ({ subscribeEntries: mocks.entries }));

type Listener = { data: (items: never[]) => void; error: () => void; cancel: ReturnType<typeof vi.fn> };
let listeners: Record<string, Record<string, Listener>>;

beforeEach(() => {
  listeners = {};
  for (const [kind, mock] of Object.entries(mocks)) {
    mock.mockReset();
    listeners[kind] = {};
    mock.mockImplementation((uid: string, data: Listener['data'], error: Listener['error']) => {
      const cancel = vi.fn();
      listeners[kind][uid] = { data, error, cancel };
      return cancel;
    });
  }
});

describe('curation session isolation', () => {
  it('clears snapshots, decisions and source data synchronously on switch and logout, ignoring late callbacks', () => {
    const { result, rerender } = renderHook(({ uid }: { uid: string | undefined }) => ({
      likes: useLikes(uid), saved: useSavedInsights(uid), indicators: useIndicators(uid), entries: useEntries(uid)
    }), { initialProps: { uid: 'alice' as string | undefined } });
    const feedback: InsightFeedback = { id: 'old', hypothesisKey: 'presence:x', evidenceVersion: 'v', action: 'disliked', createdAt: '' };
    const saved = { id: 'old', hypothesisKey: 'presence:x', evidenceVersion: 'v', likedAt: '2026-01-01' } as SavedInsight;
    act(() => {
      listeners.feedback.alice.data([feedback] as never[]);
      listeners.saved.alice.data([saved] as never[]);
      listeners.indicators.alice.data([{ id: 'old' } as Indicator] as never[]);
      listeners.entries.alice.data([{ id: 'old' } as Entry] as never[]);
    });
    expect(result.current.likes.disliked.has('old')).toBe(true);
    expect(result.current.saved.insights).toHaveLength(1);
    rerender({ uid: 'bob' });
    expect(result.current.likes.loading).toBe(true);
    expect(result.current.saved.loading).toBe(true);
    expect(result.current.likes.feedback).toEqual([]);
    expect(result.current.saved.insights).toEqual([]);
    expect(result.current.indicators.indicators).toEqual([]);
    expect(result.current.entries.entries).toEqual([]);
    for (const kind of Object.keys(mocks)) expect(listeners[kind].alice.cancel).toHaveBeenCalledOnce();
    act(() => {
      listeners.feedback.alice.data([feedback] as never[]);
      listeners.saved.alice.data([saved] as never[]);
      listeners.indicators.alice.data([{ id: 'old' } as Indicator] as never[]);
      listeners.entries.alice.data([{ id: 'old' } as Entry] as never[]);
      for (const kind of Object.keys(mocks)) listeners[kind].alice.error();
    });
    expect(result.current.likes.feedback).toEqual([]);
    expect(result.current.saved.insights).toEqual([]);
    expect(result.current.indicators.indicators).toEqual([]);
    expect(result.current.entries.entries).toEqual([]);
    rerender({ uid: undefined });
    for (const kind of Object.keys(mocks)) expect(listeners[kind].bob.cancel).toHaveBeenCalledOnce();
    act(() => {
      listeners.feedback.bob.data([feedback] as never[]);
      listeners.saved.bob.data([saved] as never[]);
    });
    expect(result.current.likes.feedback).toEqual([]);
    expect(result.current.saved.insights).toEqual([]);
  });
});
