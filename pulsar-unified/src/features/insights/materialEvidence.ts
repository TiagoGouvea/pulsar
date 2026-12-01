import type { DailyAggregate } from '@features/entries/types';
import type { Insight } from './types';

/** Versioned, non-cryptographic 128-bit fingerprint; not an authentication primitive. */
function fingerprint(value: string): string {
  const mask = (1n << 64n) - 1n;
  const prime = 1099511628211n;
  let a = 14695981039346656037n;
  let b = 7809847782465536322n;
  for (const byte of new TextEncoder().encode(value)) {
    a = ((a ^ BigInt(byte)) * prime) & mask;
    b = ((b ^ BigInt(byte)) * prime) & mask;
  }
  return a.toString(16).padStart(16, '0') + b.toString(16).padStart(16, '0');
}

type Aggregates = Map<string, Map<string, DailyAggregate>>;

function valueOf(aggregate: DailyAggregate) {
  const value = aggregate.value;
  if ('number' in value) return ['number', value.number];
  if ('boolean' in value) return ['boolean', value.boolean];
  return ['option', value.optionId];
}

/** Only values actually consumed by this hypothesis, not metadata or record IDs. */
export function materialEvidenceVersion(insight: Insight, aggregates: Aggregates): string {
  const series = (id: string) => [...(aggregates.get(id)?.entries() ?? [])]
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  let evidence: unknown;
  switch (insight.kind) {
    case 'dayPortrait':
      evidence = [insight.day, insight.entryCount, insight.items
        .map(item => [item.indicatorId, valueOf(item.aggregate)])
        .sort((a, b) => String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : 0)];
      break;
    case 'dayComparison':
      evidence = [insight.previous.day, valueOf(insight.previous.aggregate), insight.current.day,
        valueOf(insight.current.aggregate), insight.numericDelta];
      break;
    case 'booleanPresence':
      evidence = [series(insight.indicatorId).map(([day, aggregate]) => [day, valueOf(aggregate)]), insight.daysWithAnswer, insight.daysTrue];
      break;
    case 'ordinalDistribution':
      evidence = [series(insight.indicatorId).map(([day, aggregate]) => [day, valueOf(aggregate)]), insight.daysWithAnswer,
        [...insight.counts].sort((a, b) => a.optionId < b.optionId ? -1 : a.optionId > b.optionId ? 1 : 0)];
      break;
    case 'trend':
      evidence = [insight.rule, series(insight.indicatorId)
        .filter(([day]) => day >= insight.previous.from && day <= insight.current.to)
        .map(([day, aggregate]) => [day, day <= insight.previous.to ? 'previous' : 'current', valueOf(aggregate)]),
        insight.previous.days, insight.previous.mean, insight.current.days, insight.current.mean,
        insight.difference, insight.threshold, insight.standardDeviation];
      break;
    case 'association': {
      const result = aggregates.get(insight.resultId);
      const pairs = series(insight.factorId).flatMap(([day, factor]) => {
        const other = result?.get(day);
        return other ? [[day, valueOf(factor), valueOf(other)]] : [];
      });
      const metrics = insight.rule === 'numericFactorNumericResult'
        ? [insight.rho, insight.distinctFactorValues, insight.distinctResultValues]
        : insight.rule === 'booleanFactorBooleanResult'
          ? [insight.trueDays, insight.falseDays, insight.trueResultRate, insight.falseResultRate, insight.differencePP]
          : [insight.trueDays, insight.falseDays, insight.trueResultMean, insight.falseResultMean, insight.difference, insight.threshold, insight.standardDeviation];
      evidence = [insight.rule, pairs, insight.pairedDays, metrics];
      break;
    }
  }
  return `material1-${fingerprint(JSON.stringify([insight.key, insight.kind, evidence]))}`;
}
