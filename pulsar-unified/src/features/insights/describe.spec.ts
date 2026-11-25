import { describe, expect, it } from 'vitest';
import type { Indicator } from '@features/indicators/types';
import { describeInsight } from './describe';
import {
  TODAY,
  associationFor,
  boolDay,
  booleanScaleScenario,
  build,
  comparisonFor,
  distributionFor,
  energyResult,
  exerciseFactor,
  factorDay,
  factorNumberDay,
  moodResult,
  numberDay,
  optionDay,
  portraitOf,
  presenceFor,
  range,
  scaleDay,
  scaleValuesDay,
  trendFor,
  weightResult,
  coffeeFactor
} from './fixtures';
import type { Insight } from './types';

/**
 * REQ-3-001: deterministic pt-BR phrases. The card face stays simple to read
 * for any person (one plain sentence, human review of stage 3): every period,
 * sample size and number used lives in `detail`, behind the "Entender a
 * análise" toggle. The same evidence always renders the same sentence; the
 * privacy eye only swaps indicator names and abbreviations; texts never
 * claim causality, invent confidence or recommend doses.
 */

const CAUSAL_OR_DOSE_PATTERN =
  /causou|causa de|por causa|provoca|porque|deve|aumente|reduza|dose|comprovad|certeza|confiança/i;

function indicatorsById(indicators: Indicator[]): Map<string, Indicator> {
  return new Map(indicators.map((indicator) => [indicator.id, indicator]));
}

function nameResolver(map: Map<string, Indicator>): (indicatorId: string) => string {
  return (indicatorId: string) => map.get(indicatorId)?.name ?? indicatorId;
}

function abbreviationResolver(map: Map<string, Indicator>): (indicatorId: string) => string {
  return (indicatorId: string) => {
    const indicator = map.get(indicatorId);
    if (!indicator) return indicatorId;
    return indicator.abbreviation.trim() || `${indicator.name.slice(0, 3)}...`;
  };
}

function describeAll(insights: Insight[], indicators: Indicator[], revealNames = true) {
  const map = indicatorsById(indicators);
  const resolve = revealNames ? nameResolver(map) : abbreviationResolver(map);
  return insights.map((insight) => describeInsight(insight, map, resolve, TODAY));
}

/** Joins every technical line of a description into one checkable string. */
function detailText(description: ReturnType<typeof describeInsight>): string {
  return description.detail.map((line) => `${line.label}: ${line.value}`).join(' | ');
}

describe('day portrait text', () => {
  it('lists the aggregated values of the day and keeps the counting behind the toggle', () => {
    const indicators = [exerciseFactor(), energyResult()];
    const entries = [...scaleValuesDay('ene', 0, [6, 8]), factorDay('exe', 0, true)];
    const portrait = portraitOf(build(indicators, entries));
    expect(portrait).toBeDefined();
    const map = indicatorsById(indicators);
    const [description] = describeAll([portrait as Insight], indicators);
    expect(description.headline).toBe('Hoje você registrou Exercício: Sim e Energia 7/10.');
    expect(description.basis).toBe('Base: 2 indicadores e 3 registros de hoje • 20 de novembro de 2026');
    expect(description.metric).toBeNull();
    expect(description.ressalva).toBeNull();
    expect(description.sigil).toBeNull();
    expect(description.detail).toEqual([
      { label: 'Dia analisado', value: '20 de novembro de 2026' },
      { label: 'Indicadores com registro', value: '2' },
      { label: 'Registros do dia', value: '3' }
    ]);
    expect(map.size).toBe(2);
  });

  it('caps long lists deterministically', () => {
    const indicators = [
      exerciseFactor(),
      energyResult(),
      energyResult({ id: 'foc', name: 'Concentração', abbreviation: 'FOC', sortOrder: 30 }),
      moodResult({ sortOrder: 40 })
    ];
    const entries = [
      factorDay('exe', 0, true),
      scaleDay('ene', 0, 7),
      scaleDay('foc', 0, 6),
      optionDay('humor', 0, 'bom')
    ];
    const portrait = portraitOf(build(indicators, entries));
    const [description] = describeAll([portrait as Insight], indicators);
    expect(description.headline).toBe(
      'Hoje você registrou Exercício: Sim, Energia 7/10 e Concentração 6/10 (e mais 1 indicador).'
    );
  });

  it('follows the privacy mode for indicator labels', () => {
    const indicators = [exerciseFactor(), energyResult()];
    const entries = [...scaleValuesDay('ene', 0, [6, 8]), factorDay('exe', 0, true)];
    const portrait = portraitOf(build(indicators, entries));
    const [revealed] = describeAll([portrait as Insight], indicators, true);
    const [hidden] = describeAll([portrait as Insight], indicators, false);
    expect(revealed.headline).toContain('Exercício');
    expect(revealed.headline).toContain('Energia');
    expect(hidden.headline).toBe('Hoje você registrou EXE: Sim e ENE 7/10.');
    expect(hidden.headline).not.toContain('Exercício');
  });
});

describe('comparison text', () => {
  it('compares two scale days with a plain direction sentence', () => {
    const indicators = [energyResult()];
    const entries = [scaleDay('ene', 1, 5), scaleDay('ene', 0, 7)];
    const comparison = comparisonFor(build(indicators, entries), 'ene');
    expect(comparison).toBeDefined();
    const [description] = describeAll([comparison as Insight], indicators);
    expect(description.headline).toBe('Sua Energia subiu de ontem para hoje.');
    expect(description.metric).toBe('Δ +2 pt');
    expect(description.basis).toBe('Base: 2 dias comparáveis • 19 de nov. a 20 de nov.');
    expect(description.detail).toEqual([
      { label: 'Valor de ontem', value: '5/10' },
      { label: 'Valor de hoje', value: '7/10' },
      { label: 'Diferença', value: 'Δ +2 pt' }
    ]);
  });

  it('compares boolean and ordinal days without inventing numbers', () => {
    const booleanIndicators = [exerciseFactor()];
    const booleanComparison = comparisonFor(
      build(booleanIndicators, [factorDay('exe', 1, false), factorDay('exe', 0, true)]),
      'exe'
    );
    const [booleanText] = describeAll([booleanComparison as Insight], booleanIndicators);
    expect(booleanText.headline).toBe('Você registrou Exercício: Não ontem e Sim hoje.');
    expect(booleanText.metric).toBeNull();
    expect(booleanText.detail).toEqual([
      { label: 'Valor de ontem', value: 'Não' },
      { label: 'Valor de hoje', value: 'Sim' }
    ]);

    const ordinalIndicators = [moodResult()];
    const ordinalComparison = comparisonFor(
      build(ordinalIndicators, [optionDay('humor', 1, 'regular'), optionDay('humor', 0, 'bom')]),
      'humor'
    );
    const [ordinalText] = describeAll([ordinalComparison as Insight], ordinalIndicators);
    expect(ordinalText.headline).toBe('Seu Humor: Regular ontem e Bom hoje.');
    expect(ordinalText.detail).toEqual([
      { label: 'Valor de ontem', value: 'Regular' },
      { label: 'Valor de hoje', value: 'Bom' }
    ]);
  });
});

describe('frequency and distribution text', () => {
  it('summarizes the explicit answer frequency', () => {
    const indicators = [exerciseFactor()];
    const entries = [
      factorDay('exe', 3, true),
      factorDay('exe', 2, false),
      factorDay('exe', 1, true),
      factorDay('exe', 0, false)
    ];
    const presence = presenceFor(build(indicators, entries), 'exe');
    expect(presence).toBeDefined();
    const [description] = describeAll([presence as Insight], indicators);
    expect(description.headline).toBe(
      'Você registrou Exercício em 2 dos 4 dias com resposta nos últimos 30 dias.'
    );
    expect(description.metric).toBe('50%');
    expect(description.sigil).toBe('Exercício');
    expect(description.detail).toEqual([
      { label: 'Dias com resposta', value: '4' },
      { label: 'Dias com “Sim”', value: '2' },
      { label: 'Frequência de “Sim”', value: '50%' }
    ]);
  });

  it('lists the ordinal distribution in option order', () => {
    const indicators = [moodResult()];
    const entries = [
      optionDay('humor', 2, 'bom'),
      optionDay('humor', 1, 'bom'),
      optionDay('humor', 0, 'regular')
    ];
    const distribution = distributionFor(build(indicators, entries), 'humor');
    expect(distribution).toBeDefined();
    const [description] = describeAll([distribution as Insight], indicators);
    expect(description.headline).toBe(
      'Nos últimos 30 dias, seu Humor foi Regular em 1 dia e Bom em 2 dias.'
    );
    expect(description.detail).toEqual([
      { label: 'Regular', value: '1 dia' },
      { label: 'Bom', value: '2 dias' }
    ]);
  });
});

describe('trend text', () => {
  function trendEntries(previous: number[], current: number[]): ReturnType<typeof scaleDay>[] {
    const entries: ReturnType<typeof scaleDay>[] = [];
    previous.forEach((value, index) => entries.push(scaleDay('ene', 10 - index, value)));
    current.forEach((value, index) => entries.push(scaleDay('ene', 3 - index, value)));
    return entries;
  }

  it('describes the neutral direction with one plain sentence and keeps the means in the detail', () => {
    const indicators = [energyResult()];
    const trend = trendFor(build(indicators, trendEntries([5, 5, 5, 5], [7, 7, 7, 7])), 'ene');
    expect(trend).toBeDefined();
    const [description] = describeAll([trend as Insight], indicators);
    expect(description.headline).toBe(
      'Sua média de Energia subiu nos últimos 7 dias em relação à semana anterior.'
    );
    expect(description.metric).toBe('+2 pt');
    expect(description.ressalva).toBe('Tendência descritiva da sua amostra; não indica causa.');
    expect(description.detail).toEqual([
      { label: 'Média dos últimos 7 dias', value: '7/10 em 4 dias com registro' },
      { label: 'Média da semana anterior', value: '5/10 em 4 dias com registro' },
      { label: 'Diferença das médias', value: '+2 pt' }
    ]);
    expect(description.headline).not.toMatch(/melhor|pior|prefere/);
  });

  it('orients the reading with the desired direction without changing eligibility', () => {
    const higher = [energyResult({ desiredDirection: 'higher' })];
    const upTrend = trendFor(build(higher, trendEntries([5, 5, 5, 5], [7, 7, 7, 7])), 'ene');
    const [up] = describeAll([upTrend as Insight], higher);
    // The simple face stays free of preference wording; the reading lives in the detail.
    expect(up.headline).not.toMatch(/prefere|melhor|pior/);
    expect(detailText(up)).toContain('no sentido que você prefere (quanto maior, melhor)');

    const downTrend = trendFor(build(higher, trendEntries([7, 7, 7, 7], [5, 5, 5, 5])), 'ene');
    const [down] = describeAll([downTrend as Insight], higher);
    expect(down.headline).toBe(
      'Sua média de Energia caiu nos últimos 7 dias em relação à semana anterior.'
    );
    expect(detailText(down)).toContain(
      'na direção contrária à que você prefere (quanto maior, melhor)'
    );
  });

  it('presents the user-defined ideal range inside the detail', () => {
    const inside = [
      energyResult({ desiredDirection: 'target_range', idealRange: { min: 6, max: 8 } })
    ];
    const insideTrend = trendFor(build(inside, trendEntries([5, 5, 5, 5], [7, 7, 7, 7])), 'ene');
    const [insideText] = describeAll([insideTrend as Insight], inside);
    expect(detailText(insideText)).toContain('Faixa ideal: entre 6 e 8');
    expect(detailText(insideText)).toContain('Média atual: 7/10 (dentro da faixa)');

    const outside = [
      energyResult({ desiredDirection: 'target_range', idealRange: { min: 2, max: 4 } })
    ];
    const outsideTrend = trendFor(build(outside, trendEntries([5, 5, 5, 5], [7, 7, 7, 7])), 'ene');
    const [outsideText] = describeAll([outsideTrend as Insight], outside);
    expect(detailText(outsideText)).toContain('Média atual: 7/10 (fora da faixa)');
  });
});

describe('association text', () => {
  it('shows group means and the non-causal caution behind a simple sentence', () => {
    const scenario = booleanScaleScenario(
      [7.5, 7.5, 7.5, 7.5, 7.5],
      [6, 6, 6, 6, 6, 6, 6, 6, 6]
    );
    const association = associationFor(build(scenario.indicators, scenario.entries), 'exe', 'ene');
    expect(association).toBeDefined();
    const [description] = describeAll([association as Insight], scenario.indicators);
    expect(description.headline).toBe('Sua Energia tende a ser maior nos dias com Exercício.');
    expect(description.category).toBe('Possível associação');
    expect(description.sigil).toBe('Exercício → Energia');
    expect(description.metric).toBe('Δ +1,5 pt');
    expect(description.basis).toBe('Base: 14 dias pareados • 22 de out. a 20 de nov.');
    expect(description.ressalva).toBe('Associação preliminar; correlação não implica causalidade.');
    expect(description.detail).toEqual([
      { label: 'Média com “Exercício: Sim”', value: '7,5/10 em 5 dias' },
      { label: 'Média com “Exercício: Não”', value: '6/10 em 9 dias' },
      { label: 'Diferença das médias', value: '+1,5 pt' }
    ]);
  });

  it('adds the preference orientation only for configured directions', () => {
    const higher = [exerciseFactor(), energyResult({ desiredDirection: 'higher' })];
    const entries: ReturnType<typeof scaleDay>[] = [];
    range(13, 0).forEach((offset) => {
      const isTrue = offset % 2 === 1;
      entries.push(factorDay('exe', offset, isTrue));
      entries.push(scaleDay('ene', offset, isTrue ? 8 : 6));
    });
    const association = associationFor(build(higher, entries), 'exe', 'ene');
    expect(association).toBeDefined();
    const [description] = describeAll([association as Insight], higher);
    // The simple face stays free of preference wording; the reading lives in the detail.
    expect(description.headline).not.toMatch(/prefere|melhor|pior/);
    expect(detailText(description)).toContain(
      'Leitura: no sentido que você prefere (quanto maior, melhor)'
    );
  });

  it('presents the ideal range for target_range results inside the detail', () => {
    const indicators = [
      exerciseFactor(),
      energyResult({ desiredDirection: 'target_range', idealRange: { min: 6, max: 8 } })
    ];
    const scenario = booleanScaleScenario([7.5, 7.5, 7.5, 7.5, 7.5], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const association = associationFor(
      build(indicators, scenario.entries),
      'exe',
      'ene'
    );
    expect(association).toBeDefined();
    const [description] = describeAll([association as Insight], indicators);
    expect(detailText(description)).toContain('Faixa ideal para Energia: entre 6 e 8');
  });

  it('describes the Spearman association with its sign inside the detail', () => {
    const indicators = [
      coffeeFactor({ frequency: 'single_per_day', dailyAggregation: undefined }),
      weightResult({ frequency: 'single_per_day', dailyAggregation: undefined })
    ];
    const entries: ReturnType<typeof numberDay>[] = [];
    for (const offset of range(15, 0)) {
      entries.push(factorNumberDay('caf', offset, 16 - offset));
      entries.push(numberDay('peso', offset, 16 - offset));
    }
    const positive = associationFor(build(indicators, entries), 'caf', 'peso');
    expect(positive).toBeDefined();
    const [positiveText] = describeAll([positive as Insight], indicators);
    expect(positiveText.headline).toBe(
      'Quando você registra mais Café, seu Peso tende a ser maior.'
    );
    expect(positiveText.metric).toBe('ρ +1,00');
    expect(positiveText.detail).toEqual([
      { label: 'Correlação de Spearman (ρ)', value: '+1,00' },
      { label: 'Dias pareados', value: '16' },
      { label: 'Valores distintos de Café', value: '16' },
      { label: 'Valores distintos de Peso', value: '16' }
    ]);

    const negativeEntries = entries.map((item) =>
      item.indicatorId === 'peso' && 'number' in item.value
        ? { ...item, value: { number: -item.value.number } }
        : item
    );
    const negative = associationFor(build(indicators, negativeEntries), 'caf', 'peso');
    expect(negative).toBeDefined();
    const [negativeText] = describeAll([negative as Insight], indicators);
    expect(negativeText.headline).toBe(
      'Quando você registra mais Café, seu Peso tende a ser menor.'
    );
    expect(negativeText.metric).toBe('ρ -1,00');
  });

  it('describes boolean x boolean associations with a plain frequency sentence', () => {
    const headache = energyResult({
      id: 'dor',
      name: 'Dor de cabeça',
      abbreviation: 'DOR',
      valueType: 'boolean',
      scale: undefined,
      frequency: 'single_per_day',
      dailyAggregation: undefined
    });
    const indicators = [exerciseFactor(), headache];
    const entries: ReturnType<typeof boolDay>[] = [];
    const trueGroup = [true, true, true, true, true, true, false, false];
    const falseGroup = [true, true, true, true, false, false, false, false];
    const offsets = range(15, 0);
    trueGroup.forEach((value, index) => {
      entries.push(factorDay('exe', offsets[index], true));
      entries.push(boolDay('dor', offsets[index], value));
    });
    falseGroup.forEach((value, index) => {
      const offset = offsets[trueGroup.length + index];
      entries.push(factorDay('exe', offset, false));
      entries.push(boolDay('dor', offset, value));
    });
    const association = associationFor(build(indicators, entries), 'exe', 'dor');
    expect(association).toBeDefined();
    const [description] = describeAll([association as Insight], indicators);
    expect(description.headline).toBe(
      'Você registrou Dor de cabeça com mais frequência nos dias com Exercício.'
    );
    expect(description.metric).toBe('Δ 25 p.p.');
    expect(description.detail).toEqual([
      { label: '“Dor de cabeça: Sim” nos dias com “Exercício: Sim”', value: '75% em 8 dias' },
      { label: '“Dor de cabeça: Sim” nos dias com “Exercício: Não”', value: '50% em 8 dias' },
      { label: 'Diferença', value: 'Δ 25 p.p.' }
    ]);
  });
});

describe('responsibility and determinism', () => {
  it('never claims causality, confidence or doses in any rendered text', () => {
    const indicators = [
      exerciseFactor(),
      energyResult(),
      coffeeFactor({ frequency: 'single_per_day', dailyAggregation: undefined }),
      weightResult({ frequency: 'single_per_day', dailyAggregation: undefined }),
      moodResult()
    ];
    const entries: Array<ReturnType<typeof scaleDay>> = [];
    for (const offset of range(15, 0)) {
      const isTrue = offset % 2 === 1;
      entries.push(factorDay('exe', offset, isTrue));
      entries.push(scaleDay('ene', offset, isTrue ? 8 : 6));
      entries.push(factorNumberDay('caf', offset, 16 - offset));
      entries.push(numberDay('peso', offset, 16 - offset));
    }
    const selected = build(indicators, entries);
    expect(selected.insights.length).toBeGreaterThan(0);
    for (const description of describeAll(selected.insights, indicators)) {
      expect(description.headline).not.toMatch(CAUSAL_OR_DOSE_PATTERN);
      // The technical detail follows the same responsibility rules.
      expect(detailText(description)).not.toMatch(CAUSAL_OR_DOSE_PATTERN);
    }
  });

  it('renders the same evidence with the same words', () => {
    const scenario = booleanScaleScenario([8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
    const association = associationFor(build(scenario.indicators, scenario.entries), 'exe', 'ene');
    expect(association).toBeDefined();
    const map = indicatorsById(scenario.indicators);
    const first = describeInsight(
      association as Insight,
      map,
      nameResolver(map),
      TODAY
    );
    const second = describeInsight(
      association as Insight,
      map,
      nameResolver(map),
      TODAY
    );
    expect(second).toEqual(first);
  });
});