import { describe, expect, it } from 'vitest';
import { privacyLabel } from '@features/entries/model';
import { describeInsight } from '@features/insights/describe';
import {
  associationFor,
  build,
  coffeeFactor,
  energyResult,
  exerciseFactor,
  factorDay,
  moodResult,
  optionDay,
  scaleDay,
  TODAY,
  trendFor,
  weightResult,
  numberDay
} from '@features/insights/fixtures';
import type { Indicator } from '@features/indicators/types';
import type { Insight } from '@features/insights/types';
import {
  buildSavedInsightDraft,
  insightIndicatorIds,
  parseSnapshotEvidence,
  savedInsightDocumentId
} from './model';
import { snapshotChart, snapshotHeadline, snapshotIndicatorLabels, snapshotSigil } from './history';
import type { SavedInsight } from './types';

/**
 * REQ-4-001 (curation-history): the historical detail of a saved conclusion
 * renders only from the preserved snapshot. Renaming, archiving or deleting
 * the current data never rewrites it, the labels follow the current privacy
 * mode without leaking names, and a chart uses only series that were actually
 * stored — never current entries and never zeros for missing days.
 */

const iso = '2026-11-20T12:00:00.000Z';

/** Builds a snapshot through the same production path as a real like. */
function snapshotOf(
  insight: Insight,
  indicators: Indicator[],
  savedWithNamesRevealed = false
): SavedInsight {
  const byId = new Map(indicators.map(indicator => [indicator.id, indicator]));
  const description = describeInsight(
    insight,
    byId,
    id => {
      const indicator = byId.get(id);
      return indicator ? privacyLabel(indicator, savedWithNamesRevealed) : id;
    },
    TODAY
  );
  const template = describeInsight(
    insight,
    byId,
    id => `{{${insightIndicatorIds(insight).indexOf(id)}}}`,
    TODAY
  ).headline;
  const draft = buildSavedInsightDraft(insight, description, template);
  return {
    ...draft,
    id: savedInsightDocumentId(draft.hypothesisKey, draft.evidenceVersion),
    likedAt: iso
  };
}

const factor = exerciseFactor();
const result = energyResult();

function pairedScenario(): { indicators: Indicator[]; entries: ReturnType<typeof factorDay>[] } {
  const entries = Array.from({ length: 16 }, (_, index) => [
    factorDay(factor.id, index + 1, index % 2 === 0),
    scaleDay(result.id, index + 1, index % 2 === 0 ? 8 : 4)
  ]).flat();
  return { indicators: [factor, result], entries };
}

function labelsOf(indicators: Indicator[], _isNameRevealed: boolean) {
  return new Map(indicators.map(indicator => [indicator.id, indicator]));
}

describe('historical snapshot labels', () => {
  it('renders the structured sentence from the stored template with the current labels', () => {
    const { indicators, entries } = pairedScenario();
    const association = associationFor(build(indicators, entries), factor.id, result.id)!;
    const snapshot = snapshotOf(association, indicators);

    // Saved in sigil mode: the rebuilt sentence keeps the abbreviations.
    const sigilLabels = snapshotIndicatorLabels(snapshot, labelsOf(indicators, false), false);
    expect(snapshotHeadline(snapshot, sigilLabels)).toBe(
      `Sua ENE tende a ser maior nos dias com EXE.`
    );
    // Names revealed: the same stored template renders the current names.
    expect(snapshotHeadline(snapshot, snapshotIndicatorLabels(snapshot, labelsOf(indicators, true), true))).toBe(
      `Sua Energia tende a ser maior nos dias com Exercício.`
    );
  });

  it('never leaks a name saved with names revealed after a reload in sigil mode', () => {
    const { indicators, entries } = pairedScenario();
    const association = associationFor(build(indicators, entries), factor.id, result.id)!;
    // The user liked the card with names revealed: the stored headline and
    // sigil carry the full names.
    const snapshot = snapshotOf(association, indicators, true);
    expect(snapshot.headline).toContain('Energia');
    expect(snapshot.sigil).toContain('Energia');

    // A reload starts in sigil mode: the rendered sentence and chip follow the
    // current preference, not the stored strings.
    const labels = snapshotIndicatorLabels(snapshot, labelsOf(indicators, false), false);
    const headline = snapshotHeadline(snapshot, labels);
    const sigil = snapshotSigil(snapshot, labels);
    expect(headline).not.toContain('Energia');
    expect(headline).not.toContain('Exercício');
    expect(headline).toContain('ENE');
    expect(headline).toContain('EXE');
    expect(sigil).toBe('EXE → ENE');
  });

  it('follows a rename and an archive without rewriting the conclusion', () => {
    const { indicators, entries } = pairedScenario();
    const association = associationFor(build(indicators, entries), factor.id, result.id)!;
    const snapshot = snapshotOf(association, indicators);
    const storedHeadline = snapshot.headline;

    const renamed = [
      { ...factor, name: 'Treino de força', abbreviation: '' },
      { ...result, archivedAt: iso }
    ];
    const labels = snapshotIndicatorLabels(snapshot, labelsOf(renamed, true), true);
    // The current name renders in name mode; the missing abbreviation derives
    // from the new name in sigil mode. The stored sentence is untouched.
    expect(labels).toEqual(['Treino de força', 'Energia']);
    expect(snapshotIndicatorLabels(snapshot, labelsOf(renamed, false), false)).toEqual(['Tre...', 'ENE']);
    expect(snapshotHeadline(snapshot, labels)).toContain('Treino de força');
    expect(snapshot.headline).toBe(storedHeadline);
    expect(snapshotSigil(snapshot, labels)).toBe('Treino de força → Energia');
  });

  it('keeps the evidence readable when the indicator no longer exists', () => {
    const { indicators, entries } = pairedScenario();
    const association = associationFor(build(indicators, entries), factor.id, result.id)!;
    const snapshot = snapshotOf(association, indicators);

    // No current indicator at all: labels fall back to the abbreviations stored with the snapshot.
    const labels = snapshotIndicatorLabels(snapshot, new Map(), false);
    expect(labels).toEqual(['EXE', 'ENE']);
    expect(snapshotHeadline(snapshot, labels)).toBe('Sua ENE tende a ser maior nos dias com EXE.');
    expect(snapshotSigil(snapshot, labels)).toBe('EXE → ENE');

    // The preserved evidence still parses: numbers, period and sample.
    const evidence = parseSnapshotEvidence(snapshot);
    expect(evidence).not.toBeNull();
    expect(evidence!.kind).toBe('association');
    expect(evidence!.rule).toBe('booleanFactorScale010Result');
    expect((evidence as Extract<Insight, { kind: 'association' }> & { trueResultMean: number }).trueResultMean).toBe(
      association.trueResultMean
    );
    expect(evidence!.period).toEqual(association.period);
    expect(evidence!.orderSample).toBe(association.pairedDays);
  });

  it('keeps a legacy snapshot on its stored sentence without a template', () => {
    const { indicators, entries } = pairedScenario();
    const association = associationFor(build(indicators, entries), factor.id, result.id)!;
    const snapshot = snapshotOf(association, indicators);
    const legacy: SavedInsight = { ...snapshot, evidenceJson: undefined, headlineTemplate: undefined };

    expect(legacy.headlineTemplate).toBeUndefined();
    expect(snapshotHeadline(legacy, ['A', 'B'])).toBe(snapshot.headline);
    expect(parseSnapshotEvidence(legacy)).toBeNull();
    expect(snapshotChart(legacy, new Map(), false)).toBeNull();
  });
});

describe('historical snapshot chart', () => {
  it('charts the preserved association evidence with the snapshot numbers', () => {
    const { indicators, entries } = pairedScenario();
    const association = associationFor(build(indicators, entries), factor.id, result.id)!;
    const snapshot = snapshotOf(association, indicators);

    const chart = snapshotChart(snapshot, labelsOf(indicators, false), false);
    expect(chart).not.toBeNull();
    expect(chart!.kind).toBe('bars');
    if (chart!.kind !== 'bars') return;
    expect(chart.label).toBe('Média de ENE por dia com EXE');
    expect(chart.bars.map(bar => bar.display)).toEqual([
      '8/10',
      '4/10'
    ]);
    expect(chart.bars.map(bar => bar.caption)).toEqual(['8 dias', '8 dias']);
    // The bar heights are relative to the scale of the saved evidence.
    expect(chart.bars[0].value).toBe(association.trueResultMean);
    expect(chart.bars[1].value).toBe(association.falseResultMean);
  });

  it('adds no chart for a trend: the daily series was never preserved', () => {
    const entries = Array.from({ length: 14 }, (_, index) => [
      scaleDay(result.id, index + 1, index < 7 ? 8 : 5)
    ]).flat();
    const trend = trendFor(build([result], entries), result.id)!;
    const snapshot = snapshotOf(trend, [result]);
    // The evidence parsed, but the daily points are not in the snapshot.
    expect(parseSnapshotEvidence(snapshot)?.kind).toBe('trend');
    expect(snapshotChart(snapshot, labelsOf([result], false), false)).toBeNull();
  });

  it('adds no chart for a numeric x numeric association: the paired points were never preserved', () => {
    const coffee = coffeeFactor();
    const weight = weightResult();
    const entries = Array.from({ length: 16 }, (_, index) => [
      { ...numberDay(coffee.id, index + 1, (index % 4) + 1), indicatorId: coffee.id },
      { ...numberDay(weight.id, index + 1, 80 - (index % 4)), indicatorId: weight.id }
    ]).flat();
    const indicators = [coffee, weight];
    const association = associationFor(build(indicators, entries), coffee.id, weight.id)!;
    expect(association.rule).toBe('numericFactorNumericResult');
    const snapshot = snapshotOf(association, indicators);
    expect(parseSnapshotEvidence(snapshot)?.kind).toBe('association');
    expect(snapshotChart(snapshot, labelsOf(indicators, false), false)).toBeNull();
  });

  it('charts the preserved distribution and presence evidence', () => {
    const mood = moodResult();
    const moodEntries = [
      optionDay(mood.id, 1, 'bom'),
      optionDay(mood.id, 2, 'ruim'),
      optionDay(mood.id, 3, 'bom'),
      optionDay(mood.id, 4, 'regular')
    ];
    const distribution = build([mood], moodEntries).insights.find(
      insight => insight.kind === 'ordinalDistribution'
    )!;
    const distributionSnapshot = snapshotOf(distribution, [mood]);
    const distributionChart = snapshotChart(distributionSnapshot, labelsOf([mood], false), false);
    expect(distributionChart?.kind).toBe('bars');
    if (distributionChart?.kind === 'bars') {
      expect(distributionChart.bars).toHaveLength(3);
      expect([...distributionChart.bars.map(bar => bar.label)].sort()).toEqual([
        'Bom',
        'Regular',
        'Ruim'
      ]);
    }

    const presenceEntries = [
      factorDay(factor.id, 1, true),
      factorDay(factor.id, 2, false),
      factorDay(factor.id, 3, true)
    ];
    const presence = build([factor], presenceEntries).insights.find(
      insight => insight.kind === 'booleanPresence'
    )!;
    const presenceSnapshot = snapshotOf(presence, [factor]);
    const presenceChart = snapshotChart(presenceSnapshot, new Map(), true);
    expect(presenceChart?.kind).toBe('bars');
    if (presenceChart?.kind === 'bars') {
      expect(presenceChart.bars.map(bar => bar.display)).toEqual(['2', '1']);
    }
  });
});