import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildInsights } from '@features/insights/engine';
import { describeInsight } from '@features/insights/describe';
import type { InsightCard as InsightCardData } from '@features/insights/useInsights';
import {
  TODAY,
  booleanScaleScenario,
  energyResult,
  exerciseFactor
} from '@features/insights/fixtures';
import InsightCard from './InsightCard';

/**
 * REQ-3-001 presentation: the card face stays light to read (one simple
 * sentence, no statistical jargon) and the period, sample and numbers used
 * live behind the "Entender a análise" toggle (human review of the stage 3
 * candidates). The technical panel keeps the privacy labels and the fixed
 * non-causal caution.
 */

function cardFor(factorLabel: string, resultLabel: string): InsightCardData {
  const scenario = booleanScaleScenario([7.5, 7.5, 7.5, 7.5, 7.5], [6, 6, 6, 6, 6, 6, 6, 6, 6]);
  const selected = buildInsights({
    indicators: scenario.indicators,
    entries: scenario.entries,
    today: TODAY
  });
  const association = selected.insights.find((candidate) => candidate.kind === 'association');
  if (!association) throw new Error('expected an association insight');
  const map = new Map(
    scenario.indicators.map((indicator) => [indicator.id, indicator])
  );
  const labels: Record<string, string> = { exe: factorLabel, ene: resultLabel };
  return {
    insight: association,
    description: describeInsight(
      association,
      map,
      (indicatorId) => labels[indicatorId],
      TODAY
    )
  };
}

describe('InsightCard', () => {
  it('renders a simple sentence on the face and the numbers behind the toggle', () => {
    render(<InsightCard card={cardFor('Exercício', 'Energia')} />);

    expect(screen.getByText('Possível associação')).toBeInTheDocument();
    expect(screen.getByText('Exercício → Energia')).toBeInTheDocument();
    // Simple face: one plain sentence, without sample, period or deltas.
    expect(screen.getByText('Sua Energia tende a ser maior nos dias com Exercício.')).toBeInTheDocument();

    // The technical evidence stays hidden until the reader asks for it.
    expect(screen.queryByText(/dias pareados/)).not.toBeInTheDocument();
    expect(screen.queryByText('Δ +1,5 pt')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Associação preliminar; correlação não implica causalidade.')
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Entender a análise/i }));

    expect(screen.getByText('Δ +1,5 pt')).toBeInTheDocument();
    expect(screen.getByText(/Base: 14 dias pareados/)).toBeInTheDocument();
    expect(screen.getByText(/Média com “Exercício: Sim”/)).toBeInTheDocument();
    expect(screen.getByText('7,5/10 em 5 dias')).toBeInTheDocument();
    expect(
      screen.getByText('Associação preliminar; correlação não implica causalidade.')
    ).toBeInTheDocument();
  });

  it('uses the privacy labels without changing the numbers', () => {
    render(<InsightCard card={cardFor('EXE', 'ENE')} />);

    expect(screen.getByText('EXE → ENE')).toBeInTheDocument();
    expect(screen.queryByText('Exercício')).not.toBeInTheDocument();
    expect(screen.getByText('Sua ENE tende a ser maior nos dias com EXE.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Entender a análise/i }));

    expect(screen.getByText(/Média com “EXE: Sim”/)).toBeInTheDocument();
    expect(screen.queryByText(/Exercício/)).not.toBeInTheDocument();
  });

  it('renders factual cards without the association caution', () => {
    const indicators = [exerciseFactor(), energyResult()];
    const selected = buildInsights({
      indicators,
      entries: [
        { indicatorId: 'exe', localDate: TODAY, recordedAt: `${TODAY}T08:00:00.000Z`, valueType: 'boolean', value: { boolean: true }, note: '', id: 'a' },
        { indicatorId: 'ene', localDate: TODAY, recordedAt: `${TODAY}T09:00:00.000Z`, valueType: 'scale', value: { number: 7 }, note: '', id: 'b' }
      ],
      today: TODAY
    });
    const portrait = selected.insights.find((candidate) => candidate.kind === 'dayPortrait');
    if (!portrait) throw new Error('expected a portrait insight');
    const map = new Map(indicators.map((indicator) => [indicator.id, indicator]));
    const card: InsightCardData = {
      insight: portrait,
      description: describeInsight(
        portrait,
        map,
        (indicatorId) => map.get(indicatorId)?.name ?? indicatorId,
        TODAY
      )
    };

    render(<InsightCard card={card} />);

    expect(screen.getByText('Retrato do dia')).toBeInTheDocument();
    expect(screen.getByText(/Hoje você registrou/)).toBeInTheDocument();
    expect(screen.queryByText(/não implica causalidade/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Entender a análise/i }));

    expect(screen.getByText('Dia analisado')).toBeInTheDocument();
    expect(screen.getByText('Registros do dia')).toBeInTheDocument();
    expect(screen.queryByText(/não implica causalidade/)).not.toBeInTheDocument();
  });
});