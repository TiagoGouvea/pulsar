import { describe, expect, it } from 'vitest';
import type { Indicator } from '@features/indicators/types';
import { describeInsight } from '@features/insights/describe';
import { associationFor, booleanScaleScenario, build, TODAY } from '@features/insights/fixtures';
import type { Insight, InsightDescription } from '@features/insights/types';
import {
  MAX_DETAIL_LINES,
  buildSavedInsightDraft,
  insightFeedbackDocumentId,
  isInsightFeedbackDocument,
  isSavedInsightDocument,
  savedInsightDocumentId,
  validateInsightFeedbackInput,
  validateSavedInsightDraft
} from './model';
import type { InsightFeedbackDocument, SavedInsightDocument } from './types';

/**
 * REQ-4-001: runtime validation and deterministic identifiers for the curation
 * storage. The mirrors of the Firestore rules must reject every shape the
 * server rejects (unknown fields, client clocks, oversized values) and accept
 * every legitimate stored value, including explicit zero and null cautions.
 */

const KEY = 'association:exe:ene';

function associationScenario(): { insight: Insight; indicators: Indicator[] } {
  const { indicators, entries } = booleanScaleScenario(
    [7.5, 7.5, 7.5, 7.5, 7.5],
    [6, 6, 6, 6, 6, 6, 6, 6, 6]
  );
  const selected = build(indicators, entries);
  const insight = associationFor(selected, 'exe', 'ene');
  if (!insight) throw new Error('fixture did not produce an association insight');
  return { insight, indicators };
}

function describeAssociation(insight: Insight, indicators: Indicator[]): InsightDescription {
  const map = new Map(indicators.map(indicator => [indicator.id, indicator]));
  return describeInsight(
    insight,
    map,
    indicatorId => map.get(indicatorId)?.name ?? indicatorId,
    TODAY
  );
}

function feedbackDocument(overrides: Partial<InsightFeedbackDocument> = {}) {
  return {
    hypothesisKey: KEY,
    evidenceVersion: `${KEY}#abc123`,
    action: 'liked' as const,
    createdAt: { toDate: () => new Date('2026-11-20T12:00:00.000Z') },
    ...overrides
  };
}

function savedInsightDocument(overrides: Partial<SavedInsightDocument> = {}) {
  return {
    type: 'association' as const,
    hypothesisKey: KEY,
    evidenceVersion: `${KEY}#abc123`,
    indicatorIds: ['exe', 'ene'],
    category: 'Possível associação',
    sigil: 'EXE',
    headline: 'Nos dias com Exercício: Sim, sua Energia foi maior.',
    metric: null,
    basis: 'Base: 8 dias pareados entre duas semanas • janela dos últimos 30 dias',
    filtro: null,
    limitation: 'Dados de autorrelato, sem verificação externa.',
    ressalva: 'Associação não é causalidade.',
    detail: [{ label: 'Dias pareados', value: '8' }],
    period: { from: '2026-10-22', to: '2026-11-20' },
    sampleSize: 8,
    likedAt: { toDate: () => new Date('2026-11-20T12:00:00.000Z') },
    ...overrides
  };
}

describe('deterministic document identifiers', () => {
  it('derives the same IDs for the same hypothesis and evidence version', () => {
    expect(insightFeedbackDocumentId(KEY, `${KEY}#v1`)).toBe(
      insightFeedbackDocumentId(KEY, `${KEY}#v1`)
    );
    expect(savedInsightDocumentId(KEY, `${KEY}#v1`)).toBe(savedInsightDocumentId(KEY, `${KEY}#v1`));
  });

  it('separates IDs of different versions, hypotheses and collections', () => {
    const first = insightFeedbackDocumentId(KEY, `${KEY}#v1`);
    const second = insightFeedbackDocumentId(KEY, `${KEY}#v2`);
    const otherHypothesis = insightFeedbackDocumentId('trend:ene', 'trend:ene#v1');
    expect(first).not.toBe(second);
    expect(first).not.toBe(otherHypothesis);
    expect(savedInsightDocumentId(KEY, `${KEY}#v1`)).not.toBe(first);
  });
});

describe('buildSavedInsightDraft', () => {
  it('snapshots the insight identity, period, sample and rendered texts', () => {
    const { insight, indicators } = associationScenario();
    const description = describeAssociation(insight, indicators);
    const draft = buildSavedInsightDraft(insight, description);

    expect(draft.type).toBe('association');
    expect(draft.hypothesisKey).toBe(insight.key);
    expect(draft.evidenceVersion).toBe(insight.evidenceVersion);
    expect(draft.period).toEqual(insight.period);
    expect(draft.sampleSize).toBe(insight.orderSample);
    expect(draft.category).toBe(description.category);
    expect(draft.sigil).toBe(description.sigil);
    expect(draft.headline).toBe(description.headline);
    expect(draft.metric).toBe(description.metric);
    expect(draft.basis).toBe(description.basis);
    expect(draft.filtro).toBe(description.filtro);
    expect(draft.limitation).toBe(description.limitation);
    expect(draft.ressalva).toBe(description.ressalva);
    expect(draft.detail).toEqual(description.detail);
  });

  it('caps the detail lines so a snapshot never exceeds the rules limit', () => {
    const { insight } = associationScenario();
    const description = describeAssociation(insight, []);
    const longDescription = {
      ...description,
      detail: Array.from({ length: MAX_DETAIL_LINES + 5 }, (_, index) => ({
        label: `Linha ${index}`,
        value: String(index)
      }))
    };
    const draft = buildSavedInsightDraft(insight, longDescription);
    expect(draft.detail).toHaveLength(MAX_DETAIL_LINES);
    expect(validateSavedInsightDraft(draft)).toBeNull();
  });
});

describe('input validation', () => {
  it('accepts a valid feedback input and snapshot draft', () => {
    expect(
      validateInsightFeedbackInput({
        hypothesisKey: KEY,
        evidenceVersion: `${KEY}#v1`,
        action: 'disliked'
      })
    ).toBeNull();
    expect(
      validateSavedInsightDraft(
        buildSavedInsightDraft(associationScenario().insight, {
          category: 'Possível associação',
          sigil: null,
          headline: 'Frase válida.',
          metric: null,
          basis: 'Base: 8 dias pareados',
          filtro: null,
          limitation: null,
          ressalva: null,
          detail: []
        } satisfies InsightDescription)
      )
    ).toBeNull();
  });

  it.each([
    ['empty hypothesis key', { hypothesisKey: '', evidenceVersion: 'v', action: 'liked' }],
    ['missing evidence version', { hypothesisKey: KEY, evidenceVersion: '', action: 'liked' }],
    ['unknown action', { hypothesisKey: KEY, evidenceVersion: 'v', action: 'loved' }],
    [
      'oversized hypothesis key',
      { hypothesisKey: 'x'.repeat(257), evidenceVersion: 'v', action: 'liked' }
    ],
    [
      'unknown hypothesis format',
      { hypothesisKey: 'random-key', evidenceVersion: 'v', action: 'liked' }
    ],
    [
      'hypothesis key with a slash',
      { hypothesisKey: 'trend:ene/x', evidenceVersion: 'v', action: 'liked' }
    ],
    [
      'association without a result indicator',
      { hypothesisKey: 'association:exe', evidenceVersion: 'v', action: 'liked' }
    ]
  ])('rejects a feedback input with %s', (_name, input) => {
    expect(validateInsightFeedbackInput(input)).toMatch(/chave|versão|avaliação/);
  });

  it('measures the size limits in characters, like the rules size()', () => {
    // 'é' is one character but two UTF-8 bytes: the client mirror must count
    // characters, exactly like the Firestore rules `size()`.
    expect(
      validateInsightFeedbackInput({
        hypothesisKey: `trend:${'é'.repeat(250)}`,
        evidenceVersion: `trend:ene#${'é'.repeat(246)}`,
        action: 'liked'
      })
    ).toBeNull();
    expect(
      validateInsightFeedbackInput({
        hypothesisKey: `trend:${'é'.repeat(251)}`,
        evidenceVersion: `trend:ene#v`,
        action: 'liked'
      })
    ).toMatch(/256/);
  });
});

it('matches supplementary Unicode boundaries of the Firestore size limit', () => {
  const { insight, indicators } = associationScenario();
  const draft = buildSavedInsightDraft(insight, describeAssociation(insight, indicators));
  expect(validateSavedInsightDraft({ ...draft, headline: '😀'.repeat(400) })).toBeNull();
  expect(validateSavedInsightDraft({ ...draft, headline: '😀'.repeat(401) })).toMatch(/frase/);
});

describe('stored document guards', () => {
  it('accepts valid stored documents', () => {
    expect(isInsightFeedbackDocument(feedbackDocument())).toBe(true);
    expect(isSavedInsightDocument(savedInsightDocument())).toBe(true);
  });

  it('accepts explicit zero sample and null cautions as legitimate values', () => {
    expect(
      isSavedInsightDocument(
        savedInsightDocument({ sampleSize: 0, detail: [], sigil: null, metric: null })
      )
    ).toBe(true);
  });

  it.each([
    ['unknown field', { ...feedbackDocument(), private: true }],
    [
      'missing field',
      { hypothesisKey: KEY, action: 'liked', createdAt: feedbackDocument().createdAt }
    ],
    ['invalid action', feedbackDocument({ action: 'maybe' })],
    ['client date instead of a server timestamp', feedbackDocument({ createdAt: new Date(0) })],
    ['null action', feedbackDocument({ action: null })],
    ['oversized evidence version', feedbackDocument({ evidenceVersion: 'x'.repeat(257) })]
  ])('rejects a feedback document with %s', (_name, invalid) => {
    expect(isInsightFeedbackDocument(invalid)).toBe(false);
  });

  it.each([
    ['unknown field', { ...savedInsightDocument(), private: true }],
    ['missing headline', { ...savedInsightDocument(), headline: undefined }],
    ['null headline', savedInsightDocument({ headline: null })],
    ['unknown insight type', savedInsightDocument({ type: 'causal' })],
    [
      'invalid period date',
      savedInsightDocument({ period: { from: '20/11/2026', to: '2026-11-20' } })
    ],
    [
      'period out of order',
      savedInsightDocument({ period: { from: '2026-11-20', to: '2026-10-22' } })
    ],
    ['non-integer sample', savedInsightDocument({ sampleSize: 1.5 })],
    ['negative sample', savedInsightDocument({ sampleSize: -1 })],
    [
      'detail line with an unknown field',
      savedInsightDocument({ detail: [{ label: 'Dias', value: '8', extra: 1 }] })
    ],
    ['detail line without a value', savedInsightDocument({ detail: [{ label: 'Dias' }] })],
    [
      'detail above the line limit',
      savedInsightDocument({
        detail: Array.from({ length: MAX_DETAIL_LINES + 1 }, () => ({
          label: 'Dias',
          value: '8'
        }))
      })
    ],
    ['client date instead of a server timestamp', savedInsightDocument({ likedAt: new Date(0) })]
  ])('rejects a snapshot document with %s', (_name, invalid) => {
    expect(isSavedInsightDocument(invalid)).toBe(false);
  });
});
