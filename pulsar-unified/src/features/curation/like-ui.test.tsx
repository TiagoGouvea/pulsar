import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InsightCard } from '@components/insights/InsightCard';
import type { InsightCard as Card } from '@features/insights/useInsights';
import type { InsightFeedback } from './types';
import { insightFeedbackDocumentId } from './model';
import { useLikes } from './useLikes';

const mock = vi.hoisted(() => ({ like: vi.fn(), subscribe: vi.fn() }));
vi.mock('./repository', () => ({ likeInsight: mock.like, subscribeInsightFeedback: mock.subscribe }));

const card: Card = {
  insight: {
    kind: 'booleanPresence', key: 'presence:factor', evidenceVersion: 'v1', insightClass: 'factual',
    quality: 'descriptive', noveltyDate: '2026-11-20', strength: 0, orderSample: 1,
    indicatorId: 'factor', daysWithAnswer: 1, daysTrue: 0,
    period: { from: '2026-11-20', to: '2026-11-20' }
  },
  description: { category: 'Resumo', sigil: 'F', headline: 'Nenhum dia.', metric: null, basis: '1 dia', filtro: null, limitation: null, ressalva: null, detail: [] },
  headlineTemplate: '{{0}}: nenhum dia.', chart: null
};
const id = insightFeedbackDocumentId(card.insight.key, card.insight.evidenceVersion);
let listeners: Record<string, (items: InsightFeedback[]) => void>;

function Example({ uid }: { uid: string }) {
  const likes = useLikes(uid);
  return <InsightCard card={card} liked={likes.liked.has(id)} pending={likes.pending.has(id)}
    disabled={likes.loading || likes.error} failed={likes.failed.has(id)} onLike={() => { void likes.like(card); }} />;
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

describe('like action', () => {
  it('blocks repeated clicks while pending and only marks confirmed writes', async () => {
    let resolve!: () => void;
    mock.like.mockReturnValue(new Promise<void>(done => { resolve = done; }));
    render(<Example uid="alice" />);
    const button = screen.getByRole('button', { name: `Curtir: ${card.description.headline}` });
    expect(button.tagName).toBe('BUTTON');
    expect(button.className).toContain('min-h-[44px]');
    expect(button.className).toContain('min-w-[44px]');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(mock.like).toHaveBeenCalledTimes(1);
    expect(mock.like).toHaveBeenCalledWith('alice', card.insight, card.description, card.headlineTemplate);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('Salvando');
    await act(async () => resolve());
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('reports failure without success and permits retry', async () => {
    mock.like.mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);
    render(<Example uid="alice" />);
    fireEvent.click(screen.getByRole('button', { name: `Curtir: ${card.description.headline}` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar');
    const button = screen.getByRole('button', { name: `Curtir: ${card.description.headline}` });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reconciles confirmed writes with later persisted feedback', async () => {
    mock.like.mockResolvedValue(undefined);
    render(<Example uid="alice" />);
    const button = screen.getByRole('button', { name: `Curtir: ${card.description.headline}` });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    act(() => listeners.alice([]));
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toBeEnabled();
  });

  it('refuses a displayed card without a structured sentence and allows retry', async () => {
    function MissingTemplate() {
      const likes = useLikes('alice');
      return <InsightCard card={card} failed={likes.failed.has(id)} onLike={() => { void likes.like({ ...card, headlineTemplate: '' }); }} />;
    }
    render(<MissingTemplate />);
    fireEvent.click(screen.getByRole('button', { name: `Curtir: ${card.description.headline}` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar');
    expect(mock.like).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: `Curtir: ${card.description.headline}` })).toBeEnabled();
  });

  it('restores persisted likes on reload and isolates a switched user and late completion', async () => {
    let resolve!: () => void;
    mock.like.mockReturnValue(new Promise<void>(done => { resolve = done; }));
    const view = render(<Example uid="alice" />);
    fireEvent.click(screen.getByRole('button', { name: `Curtir: ${card.description.headline}` }));
    view.rerender(<Example uid="bob" />);
    await act(async () => resolve());
    expect(screen.getByRole('button', { name: `Curtir: ${card.description.headline}` })).toHaveAttribute('aria-pressed', 'false');
    view.unmount();
    render(<Example uid="alice" />);
    act(() => listeners.alice([{ id, hypothesisKey: card.insight.key, evidenceVersion: 'v1', action: 'liked', createdAt: '' }]));
    expect(screen.getByRole('button', { name: `Curtir: ${card.description.headline}` })).toHaveAttribute('aria-pressed', 'true');
  });
});
