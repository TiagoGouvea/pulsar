import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InsightCard } from '@components/insights/InsightCard';
import type { InsightCard as Card } from '@features/insights/useInsights';
import { insightFeedbackDocumentId } from './model';
import type { InsightFeedback } from './types';
import { useLikes } from './useLikes';

const mock = vi.hoisted(() => ({ dislike: vi.fn(), like: vi.fn(), subscribe: vi.fn() }));
vi.mock('./repository', () => ({ dislikeInsight: mock.dislike, likeInsight: mock.like, subscribeInsightFeedback: mock.subscribe }));

const card: Card = {
  insight: { kind: 'booleanPresence', key: 'presence:factor', evidenceVersion: 'v1', insightClass: 'factual', quality: 'descriptive', noveltyDate: '2026-11-20', strength: 0, orderSample: 1, indicatorId: 'factor', daysWithAnswer: 1, daysTrue: 0, period: { from: '2026-11-20', to: '2026-11-20' } },
  description: { category: 'Resumo', sigil: 'F', headline: 'Nenhum dia.', metric: null, basis: '1 dia', filtro: null, limitation: null, ressalva: null, detail: [] },
  headlineTemplate: '{{0}}: nenhum dia.', chart: null
};
const id = insightFeedbackDocumentId(card.insight.key, card.insight.evidenceVersion);
let listeners: Record<string, (items: InsightFeedback[]) => void>;
const feedback: InsightFeedback = { id, hypothesisKey: card.insight.key, evidenceVersion: 'v1', action: 'disliked', createdAt: '' };

function Example({ uid, item = card }: { uid: string | undefined; item?: Card }) {
  const curation = useLikes(uid);
  const key = insightFeedbackDocumentId(item.insight.key, item.insight.evidenceVersion);
  if (curation.loading) return <p>Carregando</p>;
  if (curation.disliked.has(key)) return null;
  return <InsightCard card={item} liked={curation.liked.has(key)} pending={curation.pending.has(key)} failed={curation.failed.has(key)} disabled={!uid || curation.error} onLike={() => { void curation.like(item); }} onDislike={() => { void curation.dislike(item); }} />;
}

beforeEach(() => {
  vi.clearAllMocks();
  listeners = {};
  mock.subscribe.mockImplementation((uid: string, listener: (items: InsightFeedback[]) => void) => {
    listeners[uid] = listener;
    listener([]);
    return () => {};
  });
});

describe('dislike action', () => {
  it('keeps the card visible while pending, locks both actions and hides only after confirmation', async () => {
    let resolve!: () => void;
    mock.dislike.mockReturnValue(new Promise<void>(done => { resolve = done; }));
    render(<Example uid="alice" />);
    const button = screen.getByRole('button', { name: 'Dispensar: Nenhum dia.' });
    expect(button.tagName).toBe('BUTTON');
    expect(button.className).toContain('min-h-[44px]');
    expect(button.className).toContain('min-w-[44px]');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    button.focus();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(mock.dislike).toHaveBeenCalledTimes(1);
    expect(mock.dislike).toHaveBeenCalledWith('alice', card.insight);
    expect(button).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Curtir: Nenhum dia.' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Salvando');
    expect(screen.getByText('Nenhum dia.')).toBeInTheDocument();
    await act(async () => resolve());
    expect(screen.queryByText('Nenhum dia.')).not.toBeInTheDocument();
  });

  it('keeps the card on error and retries explicitly', async () => {
    mock.dislike.mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);
    render(<Example uid="alice" />);
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar: Nenhum dia.' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar');
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar: Nenhum dia.' }));
    await waitFor(() => expect(screen.queryByText('Nenhum dia.')).not.toBeInTheDocument());
    expect(mock.dislike).toHaveBeenCalledTimes(2);
  });

  it('restores only the matching version for the same user and discards a late completion after account switch', async () => {
    let resolve!: () => void;
    mock.dislike.mockReturnValue(new Promise<void>(done => { resolve = done; }));
    const view = render(<Example uid="alice" />);
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar: Nenhum dia.' }));
    view.rerender(<Example uid="bob" />);
    await act(async () => resolve());
    expect(screen.getByText('Nenhum dia.')).toBeInTheDocument();
    act(() => listeners.alice([feedback]));
    expect(screen.getByText('Nenhum dia.')).toBeInTheDocument();
    view.unmount();
    render(<Example uid="alice" />);
    act(() => listeners.alice([feedback]));
    expect(screen.queryByText('Nenhum dia.')).not.toBeInTheDocument();
  });

  it('does not write without a session and does not hide another version', () => {
    const view = render(<Example uid={undefined} />);
    expect(screen.getByRole('button', { name: 'Dispensar: Nenhum dia.' })).toBeDisabled();
    expect(mock.dislike).not.toHaveBeenCalled();
    view.rerender(<Example uid="alice" item={{ ...card, insight: { ...card.insight, evidenceVersion: 'v2' } }} />);
    act(() => listeners.alice([feedback]));
    expect(screen.getByText('Nenhum dia.')).toBeInTheDocument();
  });
});
