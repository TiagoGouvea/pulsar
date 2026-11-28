import { describe, expect, it } from 'vitest';
import { isInsightFeedbackDocument, isSavedInsightDocument } from './model';

const timestamp = { toDate: () => new Date('2026-11-28T12:00:00.000Z') };
const feedback = {
  hypothesisKey: 'association:exercise:energy',
  evidenceVersion: 'association:exercise:energy#v1',
  action: 'liked',
  createdAt: timestamp
};
const snapshot = {
  type: 'association',
  hypothesisKey: feedback.hypothesisKey,
  evidenceVersion: feedback.evidenceVersion,
  indicatorIds: ['exercise', 'energy'],
  category: 'Associação',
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

describe('stored curation identity contract', () => {
  it.each([
    'portrait:day',
    'comparison:energy',
    'presence:exercise',
    'distribution:mood',
    'trend:energy',
    'association:exercise:energy'
  ])('accepts the supported hypothesis %s and explicit zero/null values', hypothesisKey => {
    expect(
      isInsightFeedbackDocument({
        ...feedback,
        hypothesisKey,
        evidenceVersion: `${hypothesisKey}#v2`
      })
    ).toBe(true);
    expect(
      isSavedInsightDocument({ ...snapshot, hypothesisKey, evidenceVersion: `${hypothesisKey}#v2` })
    ).toBe(true);
  });

  it.each([
    { hypothesisKey: 'random-key' },
    { hypothesisKey: 'association:exercise' },
    { hypothesisKey: 'trend:energy/foreign' },
    { hypothesisKey: 'trend:energy#version' },
    { evidenceVersion: 'bad/path' },
    { evidenceVersion: '' },
    { hypothesisKey: 12 },
    { evidenceVersion: null }
  ])('rejects invalid identities from both stored collections: %j', invalid => {
    expect(isInsightFeedbackDocument({ ...feedback, ...invalid })).toBe(false);
    expect(isSavedInsightDocument({ ...snapshot, ...invalid })).toBe(false);
  });

  it('rejects unknown nested period fields, matching the rules', () => {
    expect(
      isSavedInsightDocument({ ...snapshot, period: { ...snapshot.period, internal: true } })
    ).toBe(false);
  });
});
