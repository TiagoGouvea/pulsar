import { formatEntryValue, formatNumberValue } from '@features/entries/model';
import type { EntryValue } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import { fullDayLabel, relativeDayLabel, shortDayLabel } from './dates';
import type { AssociationInsight, Insight, InsightKind, TrendInsight } from './types';
import { ANALYSIS_WINDOW_DAYS } from './types';

/**
 * Deterministic pt-BR texts for the insights produced by the engine.
 *
 * The card face stays light to read: one plain sentence per insight, in
 * everyday Portuguese, without statistical jargon. Every period, sample size
 * and number used by the calculation lives in `detail` and `filtro`, rendered
 * behind the "Entender a análise" toggle instead of polluting the card (human
 * review of the stage 3 candidates). Texts remain pure functions of the
 * insight, of the indicator configuration and of the display labels (name or
 * abbreviation), so the same evidence always renders the same words. They
 * never claim causality, never invent confidence and never recommend doses;
 * `desiredDirection` only orients the wording, never the eligibility decided
 * by the engine.
 */

export type InsightLabelResolver = (indicatorId: string) => string;

/** One "Entender a análise" line: a label and the number it names. */
export interface InsightDetailLine {
  label: string;
  value: string;
}

export interface InsightDescription {
  /** Discrete card category, e.g. "Possível associação". */
  category: string;
  /** Indicator display labels of the insight (privacy-aware); null for the day portrait. */
  sigil: string | null;
  /** Simple sentence for the card face; keeps at most the user's own values. */
  headline: string;
  /** Compact metric chip shown inside "Entender a análise"; null when not applicable. */
  metric: string | null;
  /** Sample and analyzed period, shown inside "Entender a análise". */
  basis: string;
  /** Which days entered the calculation and which were left out. */
  filtro: string | null;
  /** Fixed data/health limitation caution; null for factual portraits. */
  limitation: string | null;
  /** Fixed interpretation caution for trends and associations; null for factuals. */
  ressalva: string | null;
  /** The real numbers used by the calculation, shown inside "Entender a análise". */
  detail: InsightDetailLine[];
}

const DECIMALS_1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const RHO_DECIMALS = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const PERCENT = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 0
});

export function insightCategoryLabel(kind: InsightKind): string {
  switch (kind) {
    case 'dayPortrait':
      return 'Retrato do dia';
    case 'dayComparison':
      return 'Comparação entre dias';
    case 'booleanPresence':
      return 'Resumo de frequência';
    case 'ordinalDistribution':
      return 'Distribuição';
    case 'trend':
      return 'Tendência';
    case 'association':
      return 'Possível associação';
  }
}

function formatSigned(value: number, format: Intl.NumberFormat): string {
  return value > 0 ? `+${format.format(value)}` : format.format(value);
}

/** Joins list items with commas and "e" before the last one. */
function joinWithAnd(parts: string[]): string {
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

function fallbackValueText(value: EntryValue): string {
  if ('boolean' in value) return value.boolean ? 'Sim' : 'Não';
  if ('optionId' in value) return value.optionId;
  return formatNumberValue(value.number);
}

function valueText(indicator: Indicator | undefined, value: EntryValue): string {
  return indicator ? formatEntryValue(indicator, value) : fallbackValueText(value);
}

/** Unit suffix for differences: scale points or the numeric unit. */
function differenceUnit(indicator: Indicator | undefined): string {
  if (!indicator) return '';
  if (indicator.valueType === 'numeric') {
    const unit = indicator.numeric?.unit.trim();
    return unit ? ` ${unit}` : '';
  }
  return ' pt';
}

/** "Leitura" line for configured desired directions; never affects eligibility. */
function preferenceLine(aligned: boolean, preference: string): InsightDetailLine {
  return {
    label: 'Leitura',
    value: aligned
      ? `no sentido que você prefere (${preference})`
      : `na direção contrária à que você prefere (${preference})`
  };
}

/** "Faixa ideal" line for target_range results, as defined by the user. */
function rangeLine(result: Indicator | undefined, label: string): InsightDetailLine | null {
  const range = result?.idealRange;
  if (!range) return null;
  return {
    label: `Faixa ideal para ${label}`,
    value: `entre ${formatNumberValue(range.min)} e ${formatNumberValue(range.max)}`
  };
}

function desiredDirectionOf(indicator: Indicator | undefined): string {
  if (!indicator || indicator.group !== 'result') return 'neutral';
  return indicator.desiredDirection ?? 'neutral';
}

/* ------------------------------------------------------------------ */
/* Factual descriptions                                                */
/* ------------------------------------------------------------------ */

function describeDayPortrait(
  insight: Extract<Insight, { kind: 'dayPortrait' }>,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver
): InsightDescription {
  const visible = insight.items.slice(0, 3);
  const parts = visible.map((item) => {
    const indicator = indicators.get(item.indicatorId);
    const label = resolveLabel(item.indicatorId);
    const text = valueText(indicator, item.aggregate.value);
    const withColon =
      item.aggregate.valueType === 'boolean' || item.aggregate.valueType === 'ordinal';
    return withColon ? `${label}: ${text}` : `${label} ${text}`;
  });

  let headline = `Hoje você registrou ${joinWithAnd(parts)}`;
  const rest = insight.items.length - visible.length;
  if (rest > 0) {
    headline += ` (e mais ${rest} ${rest === 1 ? 'indicador' : 'indicadores'})`;
  }

  return {
    category: insightCategoryLabel(insight.kind),
    sigil: null,
    headline: `${headline}.`,
    metric: null,
    basis: `Base: ${insight.items.length} ${
      insight.items.length === 1 ? 'indicador' : 'indicadores'
    } e ${insight.entryCount} ${insight.entryCount === 1 ? 'registro' : 'registros'} de hoje • ${fullDayLabel(insight.day)}`,
    filtro: null,
    limitation: null,
    ressalva: null,
    detail: [
      { label: 'Dia analisado', value: fullDayLabel(insight.day) },
      { label: 'Indicadores com registro', value: String(insight.items.length) },
      { label: 'Registros do dia', value: String(insight.entryCount) }
    ]
  };
}

function describeDayComparison(
  insight: Extract<Insight, { kind: 'dayComparison' }>,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver,
  today: string
): InsightDescription {
  const indicator = indicators.get(insight.indicatorId);
  const label = resolveLabel(insight.indicatorId);
  const previousText = valueText(indicator, insight.previous.aggregate.value);
  const currentText = valueText(indicator, insight.current.aggregate.value);
  const previousDay = relativeDayLabel(insight.previous.day, today);
  const currentDay = relativeDayLabel(insight.current.day, today);

  let headline: string;
  if (insight.numericDelta == null) {
    headline =
      insight.previous.aggregate.valueType === 'ordinal'
        ? `Seu ${label}: ${previousText} ${previousDay} e ${currentText} ${currentDay}.`
        : `Você registrou ${label}: ${previousText} ${previousDay} e ${currentText} ${currentDay}.`;
  } else {
    const verb =
      insight.numericDelta > 0 ? 'subiu' : insight.numericDelta < 0 ? 'caiu' : 'ficou igual';
    headline = `Sua ${label} ${verb} de ${previousDay} para ${currentDay}.`;
  }

  const detail: InsightDetailLine[] = [
    { label: `Valor de ${previousDay}`, value: previousText },
    { label: `Valor de ${currentDay}`, value: currentText }
  ];
  if (insight.numericDelta != null) {
    detail.push({
      label: 'Diferença',
      value: `Δ ${formatSigned(insight.numericDelta, DECIMALS_1)}${differenceUnit(indicator)}`
    });
  }

  return {
    category: insightCategoryLabel(insight.kind),
    sigil: label,
    headline,
    metric:
      insight.numericDelta != null
        ? `Δ ${formatSigned(insight.numericDelta, DECIMALS_1)}${differenceUnit(indicator)}`
        : null,
    basis: `Base: 2 dias comparáveis • ${shortDayLabel(insight.previous.day)} a ${shortDayLabel(insight.current.day)}`,
    filtro: `Apenas dias com resposta de ${label}; a comparação usa os dois mais recentes.`,
    limitation: null,
    ressalva: null,
    detail
  };
}

function describeBooleanPresence(
  insight: Extract<Insight, { kind: 'booleanPresence' }>,
  resolveLabel: InsightLabelResolver
): InsightDescription {
  const label = resolveLabel(insight.indicatorId);
  const rate = PERCENT.format(insight.daysTrue / insight.daysWithAnswer);
  return {
    category: insightCategoryLabel(insight.kind),
    sigil: label,
    headline: `Você registrou ${label} em ${insight.daysTrue} dos ${insight.daysWithAnswer} dias com resposta nos últimos ${ANALYSIS_WINDOW_DAYS} dias.`,
    metric: rate,
    basis: `Base: ${insight.daysWithAnswer} dias com resposta • ${shortDayLabel(insight.period.from)} a ${shortDayLabel(insight.period.to)}`,
    filtro: `Apenas dias com resposta explícita de ${label}; dias sem registro ficam de fora.`,
    limitation: null,
    ressalva: null,
    detail: [
      { label: 'Dias com resposta', value: String(insight.daysWithAnswer) },
      { label: 'Dias com “Sim”', value: String(insight.daysTrue) },
      { label: 'Frequência de “Sim”', value: rate }
    ]
  };
}

function describeOrdinalDistribution(
  insight: Extract<Insight, { kind: 'ordinalDistribution' }>,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver
): InsightDescription {
  const indicator = indicators.get(insight.indicatorId);
  const label = resolveLabel(insight.indicatorId);
  const counts = insight.counts.map((count) => {
    const option = (indicator?.options ?? []).find((item) => item.id === count.optionId);
    const optionLabel = option?.label ?? count.optionId;
    return `${optionLabel} em ${count.count} ${count.count === 1 ? 'dia' : 'dias'}`;
  });

  return {
    category: insightCategoryLabel(insight.kind),
    sigil: label,
    headline: `Nos últimos ${ANALYSIS_WINDOW_DAYS} dias, seu ${label} foi ${joinWithAnd(counts)}.`,
    metric: null,
    basis: `Base: ${insight.daysWithAnswer} dias com resposta • ${shortDayLabel(insight.period.from)} a ${shortDayLabel(insight.period.to)}`,
    filtro: `Apenas dias com resposta explícita de ${label}; dias sem registro ficam de fora.`,
    limitation: null,
    ressalva: null,
    detail: insight.counts.map((count) => {
      const option = (indicator?.options ?? []).find((item) => item.id === count.optionId);
      return {
        label: option?.label ?? count.optionId,
        value: `${count.count} ${count.count === 1 ? 'dia' : 'dias'}`
      };
    })
  };
}

/* ------------------------------------------------------------------ */
/* Trend description                                                   */
/* ------------------------------------------------------------------ */

function describeTrend(
  insight: TrendInsight,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver
): InsightDescription {
  const indicator = indicators.get(insight.indicatorId);
  const label = resolveLabel(insight.indicatorId);
  const currentMean = valueText(indicator, { number: insight.current.mean });
  const previousMean = valueText(indicator, { number: insight.previous.mean });
  const verb = insight.difference > 0 ? 'subiu' : 'caiu';

  // Simple face: one plain sentence about the direction of the change.
  const headline = `Sua média de ${label} ${verb} nos últimos 7 dias em relação à semana anterior.`;

  const detail: InsightDetailLine[] = [
    {
      label: 'Média dos últimos 7 dias',
      value: `${currentMean} em ${insight.current.days} dias com registro`
    },
    {
      label: 'Média da semana anterior',
      value: `${previousMean} em ${insight.previous.days} dias com registro`
    },
    {
      label: 'Diferença das médias',
      value: `${formatSigned(insight.difference, DECIMALS_1)}${differenceUnit(indicator)}`
    }
  ];

  const direction = desiredDirectionOf(indicator);
  if (direction === 'higher') {
    detail.push(preferenceLine(insight.difference > 0, 'quanto maior, melhor'));
  } else if (direction === 'lower') {
    detail.push(preferenceLine(insight.difference < 0, 'quanto menor, melhor'));
  } else if (direction === 'target_range') {
    const range = indicator?.idealRange;
    if (range) {
      const inside = insight.current.mean >= range.min && insight.current.mean <= range.max;
      detail.push({
        label: 'Faixa ideal',
        value: `entre ${formatNumberValue(range.min)} e ${formatNumberValue(range.max)}`
      });
      detail.push({
        label: 'Média atual',
        value: `${currentMean} (${inside ? 'dentro' : 'fora'} da faixa)`
      });
    }
  }

  return {
    category: insightCategoryLabel(insight.kind),
    sigil: label,
    headline,
    metric: `${formatSigned(insight.difference, DECIMALS_1)}${differenceUnit(indicator)}`,
    basis: `Base: ${insight.previous.days} + ${insight.current.days} dias com registro • ${shortDayLabel(insight.period.from)} a ${shortDayLabel(insight.period.to)}`,
    filtro: `Duas janelas de 7 dias consecutivos; apenas dias com registro de ${label} entram no cálculo.`,
    limitation: 'Fatores não registrados podem influenciar; novos dados podem mudar esta tendência.',
    ressalva: 'Tendência descritiva da sua amostra; não indica causa.',
    detail
  };
}

/* ------------------------------------------------------------------ */
/* Association descriptions                                            */
/* ------------------------------------------------------------------ */

function describeAssociation(
  insight: AssociationInsight,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver
): InsightDescription {
  const factorLabel = resolveLabel(insight.factorId);
  const resultLabel = resolveLabel(insight.resultId);
  const result = indicators.get(insight.resultId);
  const direction = desiredDirectionOf(result);
  const detail: InsightDetailLine[] = [];

  let headline: string;
  let metric: string;

  if (insight.rule === 'booleanFactorBooleanResult') {
    // The eligibility rule guarantees |differencePP| >= 25, never zero.
    const moreOften = insight.differencePP > 0;
    headline = `Você registrou ${resultLabel} com ${moreOften ? 'mais' : 'menos'} frequência nos dias com ${factorLabel}.`;
    metric = `Δ ${DECIMALS_1.format(Math.abs(insight.differencePP))} p.p.`;
    detail.push(
      {
        label: `“${resultLabel}: Sim” nos dias com “${factorLabel}: Sim”`,
        value: `${PERCENT.format(insight.trueResultRate)} em ${insight.trueDays} dias`
      },
      {
        label: `“${resultLabel}: Sim” nos dias com “${factorLabel}: Não”`,
        value: `${PERCENT.format(insight.falseResultRate)} em ${insight.falseDays} dias`
      },
      { label: 'Diferença', value: `Δ ${DECIMALS_1.format(Math.abs(insight.differencePP))} p.p.` }
    );
    if (direction === 'higher') {
      detail.push(
        preferenceLine(insight.trueResultRate > insight.falseResultRate, 'quanto maior, melhor')
      );
    } else if (direction === 'lower') {
      detail.push(
        preferenceLine(insight.trueResultRate < insight.falseResultRate, 'quanto menor, melhor')
      );
    }
  } else if (insight.rule === 'numericFactorNumericResult') {
    // The eligibility rule guarantees |rho| >= 0.55, never zero.
    const higher = insight.rho > 0;
    headline = `Quando você registra mais ${factorLabel}, seu ${resultLabel} tende a ser ${higher ? 'maior' : 'menor'}.`;
    metric = `ρ ${formatSigned(insight.rho, RHO_DECIMALS)}`;
    detail.push(
      { label: 'Correlação de Spearman (ρ)', value: formatSigned(insight.rho, RHO_DECIMALS) },
      { label: 'Dias pareados', value: String(insight.pairedDays) },
      { label: `Valores distintos de ${factorLabel}`, value: String(insight.distinctFactorValues) },
      { label: `Valores distintos de ${resultLabel}`, value: String(insight.distinctResultValues) }
    );
    if (direction === 'higher') {
      detail.push(preferenceLine(insight.rho > 0, 'quanto maior, melhor'));
    } else if (direction === 'lower') {
      detail.push(preferenceLine(insight.rho < 0, 'quanto menor, melhor'));
    }
  } else {
    // Boolean factor x scale/free-numeric result; the eligibility rules
    // guarantee a minimum absolute difference, never zero.
    const higher = insight.trueResultMean > insight.falseResultMean;
    headline = `Sua ${resultLabel} tende a ser ${higher ? 'maior' : 'menor'} nos dias com ${factorLabel}.`;
    metric = `Δ ${formatSigned(insight.difference, DECIMALS_1)}${differenceUnit(result)}`;
    detail.push(
      {
        label: `Média com “${factorLabel}: Sim”`,
        value: `${valueText(result, { number: insight.trueResultMean })} em ${insight.trueDays} dias`
      },
      {
        label: `Média com “${factorLabel}: Não”`,
        value: `${valueText(result, { number: insight.falseResultMean })} em ${insight.falseDays} dias`
      },
      {
        label: 'Diferença das médias',
        value: `${formatSigned(insight.difference, DECIMALS_1)}${differenceUnit(result)}`
      }
    );
    if (direction === 'higher') {
      detail.push(preferenceLine(higher, 'quanto maior, melhor'));
    } else if (direction === 'lower') {
      detail.push(preferenceLine(!higher, 'quanto menor, melhor'));
    }
  }

  if (direction === 'target_range') {
    const line = rangeLine(result, resultLabel);
    if (line) detail.push(line);
  }

  return {
    category: insightCategoryLabel(insight.kind),
    sigil: `${factorLabel} → ${resultLabel}`,
    headline,
    metric,
    basis: `Base: ${insight.pairedDays} dias pareados • ${shortDayLabel(insight.period.from)} a ${shortDayLabel(insight.period.to)}`,
    filtro: `Apenas dias com registro simultâneo de ${factorLabel} e ${resultLabel}; dias sem resposta em qualquer um dos dois ficam de fora.`,
    limitation:
      'Fatores não registrados podem influenciar; novos dados podem mudar esta associação. Não é orientação de saúde.',
    ressalva: 'Associação preliminar; correlação não implica causalidade.',
    detail
  };
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

/**
 * Renders one insight as deterministic pt-BR text. `today` is the reference
 * day for relative labels ("hoje", "ontem") so the output never depends on
 * the wall clock.
 */
export function describeInsight(
  insight: Insight,
  indicators: Map<string, Indicator>,
  resolveLabel: InsightLabelResolver,
  today: string
): InsightDescription {
  switch (insight.kind) {
    case 'dayPortrait':
      return describeDayPortrait(insight, indicators, resolveLabel);
    case 'dayComparison':
      return describeDayComparison(insight, indicators, resolveLabel, today);
    case 'booleanPresence':
      return describeBooleanPresence(insight, resolveLabel);
    case 'ordinalDistribution':
      return describeOrdinalDistribution(insight, indicators, resolveLabel);
    case 'trend':
      return describeTrend(insight, indicators, resolveLabel);
    case 'association':
      return describeAssociation(insight, indicators, resolveLabel);
  }
}