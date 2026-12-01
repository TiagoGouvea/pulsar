import { describe, expect, it } from 'vitest';
import { savedInsightDocumentId } from './model';
import { orderSavedInsights, savedAtLabel, timelineSavedInsights, timelineWindowLabel, uniqueSavedInsights } from './timeline';
import type { SavedInsight } from './types';

/**
 * REQ-4-001: deterministic timeline of saved conclusions. The order is newest
 * first with a stable tie-break, duplicates of the same hypothesis/version
 * never render twice, and the labels are pure functions of the stored
 * snapshot: no wall clock, no current records.
 */

function snapshot(overrides: Partial<SavedInsight> = {}): SavedInsight {
  const hypothesisKey = overrides.hypothesisKey ?? 'association:exe:ene';
  const evidenceVersion = overrides.evidenceVersion ?? 'association:exe:ene#v1';
  const base: SavedInsight = {
    id: savedInsightDocumentId(hypothesisKey, evidenceVersion),
    type: 'association',
    hypothesisKey,
    evidenceVersion,
    indicatorIds: ['exe', 'ene'],
    category: 'Possível associação',
    sigil: 'EXE → ENE',
    headline: 'Frase salva.',
    metric: null,
    basis: 'Base: 8 dias pareados',
    filtro: null,
    limitation: null,
    ressalva: null,
    detail: [],
    period: { from: '2026-10-22', to: '2026-11-20' },
    sampleSize: 8,
    likedAt: '2026-11-20T12:00:00.000Z'
  };
  return { ...base, ...overrides };
}

describe('timeline ordering', () => {
  it('orders the timeline newest like first', () => {
    const newest = snapshot({ hypothesisKey: 'trend:ene', evidenceVersion: 'trend:ene#v1', likedAt: '2026-11-28T10:00:00.000Z' });
    const oldest = snapshot({ hypothesisKey: 'presence:exe', evidenceVersion: 'presence:exe#v1', likedAt: '2026-11-01T10:00:00.000Z' });
    expect(orderSavedInsights([oldest, newest])).toEqual([newest, oldest]);
  });

  it('breaks ties deterministically by the snapshot identity, never by delivery order', () => {
    const first = snapshot({ hypothesisKey: 'presence:exe', evidenceVersion: 'presence:exe#v1', likedAt: '2026-11-28T10:00:00.000Z' });
    const second = snapshot({ hypothesisKey: 'trend:ene', evidenceVersion: 'trend:ene#v1', likedAt: '2026-11-28T10:00:00.000Z' });
    const expected = orderSavedInsights([first, second]);
    expect(expected).toEqual([first, second].sort((left, right) => left.id.localeCompare(right.id)));
    expect(orderSavedInsights([second, first])).toEqual(expected);
    expect(orderSavedInsights([second, first, first])).toEqual([first, first, second]);
  });

  it('does not mutate the input and keeps a single snapshot stable', () => {
    const only = snapshot();
    const input = [only];
    expect(orderSavedInsights(input)).toEqual([only]);
    expect(input).toEqual([only]);
  });
});

describe('timeline deduplication', () => {
  it('keeps one snapshot per hypothesis and evidence version', () => {
    const original = snapshot();
    const replayed = snapshot({ id: 'replayed-copy', likedAt: '2026-11-21T12:00:00.000Z' });
    const otherVersion = snapshot({ evidenceVersion: 'association:exe:ene#v2', likedAt: '2026-11-22T12:00:00.000Z' });
    const deduplicated = uniqueSavedInsights([replayed, original, otherVersion]);
    expect(deduplicated).toHaveLength(2);
    expect(deduplicated.map(item => item.evidenceVersion)).toEqual(['association:exe:ene#v1', 'association:exe:ene#v2']);
  });

  it('composes deduplication with the deterministic order', () => {
    const newest = snapshot({ evidenceVersion: 'association:exe:ene#v2', likedAt: '2026-11-28T10:00:00.000Z' });
    const oldest = snapshot({ likedAt: '2026-11-01T10:00:00.000Z' });
    const replayedNewest = snapshot({ id: 'replayed-newest', likedAt: '2026-11-29T10:00:00.000Z' });
    expect(timelineSavedInsights([oldest, replayedNewest, newest])).toEqual([newest, oldest]);
  });
});

describe('timeline labels', () => {
  it('formats the stored save time in long pt-BR', () => {
    expect(savedAtLabel('2026-11-20T12:00:00.000Z')).toBe(
      new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }).format(
        new Date('2026-11-20T12:00:00.000Z')
      )
    );
    expect(savedAtLabel('not-a-date')).toBe('not-a-date');
  });

  it('labels the stored analyzed window with short pt-BR dates', () => {
    expect(timelineWindowLabel({ from: '2026-10-22', to: '2026-11-20' })).toBe('22 de out. a 20 de nov.');
    expect(timelineWindowLabel({ from: '2026-11-20', to: '2026-11-20' })).toBe('20 de nov. a 20 de nov.');
  });
});