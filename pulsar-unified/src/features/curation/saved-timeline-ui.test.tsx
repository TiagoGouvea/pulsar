import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SavedInsightsPage } from '@pages/saved-insights/SavedInsightsPage';
import { savedInsightDocumentId } from './model';
import type { SavedInsight } from './types';

/**
 * REQ-4-001: the saved conclusions timeline. The page renders only the
 * snapshots of the authenticated user, newest first, straight from the stored
 * documents; nothing is recomputed from the current indicators or entries, so
 * renamed, archived or deleted indicators never rewrite (or leak into) a
 * saved conclusion.
 */

const mocks = vi.hoisted(() => ({
  subscribe: vi.fn(),
  uid: { current: 'alice' as string | undefined },
  emitOnSubscribe: { value: true }
}));
vi.mock('./repository', () => ({ subscribeSavedInsights: mocks.subscribe }));
vi.mock('@lib/firebase/context', () => ({
  useFirebase: () => ({
    user: mocks.uid.current ? { uid: mocks.uid.current } : null,
    isLoading: false,
    anonymous: true
  })
}));

type Listener = {
  onChange: (insights: SavedInsight[]) => void;
  onError: (error: unknown) => void;
};
let listeners: Record<string, Listener>;
let subscriptions: string[];

beforeEach(() => {
  vi.clearAllMocks();
  listeners = {};
  subscriptions = [];
  mocks.subscribe.mockImplementation((uid: string, onChange: Listener['onChange'], onError?: Listener['onError']) => {
    listeners[uid] = { onChange, onError: onError ?? (() => undefined) };
    subscriptions.push(uid);
    if (mocks.emitOnSubscribe.value) onChange([]);
    return () => undefined;
  });
});

function snapshot(overrides: Partial<SavedInsight> = {}): SavedInsight {
  const hypothesisKey = overrides.hypothesisKey ?? 'association:exe:ene';
  const evidenceVersion = overrides.evidenceVersion ?? 'association:exe:ene#v1';
  return {
    id: savedInsightDocumentId(hypothesisKey, evidenceVersion),
    type: 'association',
    hypothesisKey,
    evidenceVersion,
    indicatorIds: ['exe', 'ene'],
    category: 'Possível associação',
    sigil: 'EXE → ENE',
    headline: 'Sua ENE tende a ser maior nos dias com EXE.',
    metric: 'Δ +2,0 pt',
    basis: 'Base: 8 dias pareados • janela dos últimos 30 dias',
    filtro: 'Apenas dias com registro simultâneo.',
    limitation: 'Fatores não registrados podem influenciar.',
    ressalva: 'Associação preliminar; correlação não implica causalidade.',
    detail: [{ label: 'Dias pareados', value: '8' }],
    period: { from: '2026-10-22', to: '2026-11-20' },
    sampleSize: 8,
    likedAt: '2026-11-20T12:00:00.000Z',
    ...overrides
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <SavedInsightsPage />
    </MemoryRouter>
  );
}

const items = () => screen.getAllByRole('listitem');

describe('saved conclusions timeline', () => {
  it('subscribes to the authenticated user and renders only their snapshots, newest first', () => {
    renderPage();
    expect(mocks.subscribe).toHaveBeenCalledWith('alice', expect.any(Function), expect.any(Function));
    const newest = snapshot({ hypothesisKey: 'trend:ene', evidenceVersion: 'trend:ene#v1', headline: 'Média de ENE subiu.', likedAt: '2026-11-28T10:00:00.000Z' });
    const oldest = snapshot({ headline: 'Conclusão antiga.', likedAt: '2026-11-01T10:00:00.000Z' });
    act(() => listeners.alice.onChange([oldest, newest]));
    expect(items()).toHaveLength(2);
    expect(items()[0]).toHaveTextContent('Média de ENE subiu.');
    expect(items()[1]).toHaveTextContent('Conclusão antiga.');
  });

  it('breaks ties on the same save time by the snapshot identity, never by delivery order', () => {
    const tie = '2026-11-28T10:00:00.000Z';
    const presence = snapshot({ hypothesisKey: 'presence:exe', evidenceVersion: 'presence:exe#v1', headline: 'Resumo de EXE.', likedAt: tie });
    const trend = snapshot({ hypothesisKey: 'trend:ene', evidenceVersion: 'trend:ene#v1', headline: 'Tendência de ENE.', likedAt: tie });
    renderPage();
    const expected = [presence, trend].sort((left, right) => left.id.localeCompare(right.id)).map(item => item.headline);
    const headlines = () =>
      items()
        .map(item => item.textContent?.match(/Resumo de EXE\.|Tendência de ENE\./)?.[0] ?? '')
        .filter(Boolean);
    act(() => listeners.alice.onChange([trend, presence]));
    expect(headlines()).toEqual(expected);
    act(() => listeners.alice.onChange([presence, trend, presence]));
    expect(headlines()).toEqual(expected);
  });

  it('renders the stored snapshot with its save date and window, without current indicator data', () => {
    renderPage();
    // The referenced indicators do not exist in any current store.
    const stored = snapshot({ indicatorIds: ['gone-factor', 'gone-result'], sigil: 'GON → ERE' });
    act(() => listeners.alice.onChange([stored]));
    const item = items()[0];
    expect(item).toHaveTextContent('Possível associação');
    expect(item).toHaveTextContent('GON → ERE');
    expect(item).toHaveTextContent(stored.headline);
    expect(item).toHaveTextContent(`Janela: ${'22 de out. a 20 de nov.'}`);
    expect(item).toHaveTextContent(stored.basis);
    expect(item).toHaveTextContent(
      new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }).format(
        new Date(stored.likedAt)
      )
    );
  });

  it('keeps a single item per hypothesis and evidence version', () => {
    renderPage();
    const original = snapshot();
    const replayed = snapshot({ id: 'replayed-copy', likedAt: '2026-11-21T12:00:00.000Z' });
    act(() => listeners.alice.onChange([original, replayed]));
    expect(items()).toHaveLength(1);
    expect(items()[0]).toHaveTextContent(original.headline);
  });

  it('shows the empty state with the dashboard shortcut', () => {
    renderPage();
    act(() => listeners.alice.onChange([]));
    expect(screen.getByRole('heading', { name: 'Nenhuma conclusão salva' })).toBeVisible();
    const shortcut = screen.getByRole('link', { name: /Ver descobertas/i });
    expect(shortcut).toHaveAttribute('href', '/dashboard');
    expect(shortcut.className).toContain('min-h-[44px]');
  });

  it('shows the loading state before the first confirmed snapshot', () => {
    mocks.emitOnSubscribe.value = false;
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    mocks.emitOnSubscribe.value = true;
  });

  it('keeps the error explicit with an explicit retry that resubscribes', () => {
    renderPage();
    act(() => listeners.alice.onError(new Error('permission-denied')));
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(mocks.subscribe).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => listeners.alice.onChange([snapshot()]));
    expect(items()).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('opens the stored details by keyboard with 44px targets and visible numbers', () => {
    renderPage();
    const stored = snapshot({
      headline: 'Frase com números.',
      detail: [
        { label: 'Dias pareados', value: '8' },
        { label: 'Média com EXE', value: '7,4/10' }
      ]
    });
    act(() => listeners.alice.onChange([stored]));
    const button = screen.getByRole('button', { name: `Detalhes: ${stored.headline}` });
    expect(button.className).toContain('min-h-[44px]');
    expect(button.className).toContain('min-w-[44px]');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    button.focus();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const details = screen.getByText('Dias pareados').closest('dl');
    expect(details).not.toBeNull();
    expect(within(details as HTMLElement).getByText('Média com EXE')).toBeVisible();
    expect(within(details as HTMLElement).getByText('7,4/10')).toBeVisible();
    expect(within(details as HTMLElement).getByText('8')).toBeVisible();
    expect(screen.getByText(stored.metric!)).toBeVisible();
    expect(screen.getByText(stored.limitation!)).toBeVisible();
    expect(screen.getByText(stored.ressalva!)).toBeVisible();
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Dias pareados')).not.toBeInTheDocument();
  });

  it('discards late data of the previous account after a session switch', () => {
    const view = renderPage();
    act(() => listeners.alice.onChange([snapshot({ headline: 'Conclusão da Alice.' })]));
    expect(items()).toHaveLength(1);
    mocks.uid.current = 'bob';
    view.rerender(
      <MemoryRouter>
        <SavedInsightsPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Nenhuma conclusão salva' })).toBeVisible();
    // A late callback of the cancelled alice subscription never leaks.
    act(() => listeners.alice.onChange([snapshot({ headline: 'Conclusão tardia da Alice.' })]));
    expect(screen.queryByText('Conclusão da Alice.')).not.toBeInTheDocument();
    expect(screen.queryByText('Conclusão tardia da Alice.')).not.toBeInTheDocument();
    act(() => listeners.bob.onChange([snapshot({ headline: 'Conclusão do Bob.', sigil: 'BOB → ENE' })]));
    expect(items()).toHaveLength(1);
    expect(items()[0]).toHaveTextContent('Conclusão do Bob.');
    expect(items()[0]).not.toHaveTextContent('Conclusão da Alice.');
  });

  it('renders the empty timeline without a session instead of failing', () => {
    mocks.uid.current = undefined;
    renderPage();
    expect(mocks.subscribe).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Nenhuma conclusão salva' })).toBeVisible();
  });
});