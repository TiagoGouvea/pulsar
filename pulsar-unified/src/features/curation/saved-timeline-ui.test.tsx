import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SavedInsightsPage } from '@pages/saved-insights/SavedInsightsPage';
import { privacyLabel } from '@features/entries/model';
import { describeInsight } from '@features/insights/describe';
import {
  associationFor,
  build,
  energyResult,
  exerciseFactor,
  factorDay,
  scaleDay,
  TODAY
} from '@features/insights/fixtures';
import { usePrivacyStore } from '@features/privacy/store';
import { buildSavedInsightDraft, insightIndicatorIds, savedInsightDocumentId } from './model';
import type { Indicator } from '@features/indicators/types';
import type { Insight } from '@features/insights/types';
import type { SavedInsight } from './types';

/**
 * REQ-4-001: the saved conclusions timeline and its historical details. The
 * page renders only the snapshots of the authenticated user, newest first,
 * straight from the stored documents; nothing is recomputed from the current
 * indicators or entries, so renamed, archived or deleted indicators never
 * rewrite (or leak into) a saved conclusion. The details open and close in
 * place by the persisted identity and render exactly the stored numbers.
 */

const mocks = vi.hoisted(() => ({
  subscribe: vi.fn(),
  indicators: vi.fn(),
  uid: { current: 'alice' as string | undefined },
  emitOnSubscribe: { value: true }
}));
vi.mock('./repository', () => ({ subscribeSavedInsights: mocks.subscribe }));
vi.mock('@features/indicators/repository', () => ({ subscribeIndicators: mocks.indicators }));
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
type IndicatorListener = {
  onChange: (indicators: Indicator[]) => void;
  onError: (error: unknown) => void;
};
let listeners: Record<string, Listener>;
let indicatorListener: IndicatorListener;
let subscriptions: string[];

beforeEach(() => {
  vi.clearAllMocks();
  usePrivacyStore.setState({ isNameRevealed: false });
  listeners = {};
  subscriptions = [];
  indicatorListener = { onChange: () => undefined, onError: () => undefined };
  mocks.subscribe.mockImplementation((uid: string, onChange: Listener['onChange'], onError?: Listener['onError']) => {
    listeners[uid] = { onChange, onError: onError ?? (() => undefined) };
    subscriptions.push(uid);
    if (mocks.emitOnSubscribe.value) onChange([]);
    return () => undefined;
  });
  // No current indicator by default: the timeline keeps rendering the stored
  // snapshots through their stored references.
  mocks.indicators.mockImplementation((_uid: string, onChange: (indicators: Indicator[]) => void, onError?: (error: unknown) => void) => {
    indicatorListener = { onChange, onError: onError ?? (() => undefined) };
    onChange([]);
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

const factor = exerciseFactor();
const result = energyResult();

function pairedInsight(): Insight {
  const entries = Array.from({ length: 16 }, (_, index) => [
    factorDay(factor.id, index + 1, index % 2 === 0),
    scaleDay(result.id, index + 1, index % 2 === 0 ? 8 : 4)
  ]).flat();
  return associationFor(build([factor, result], entries), factor.id, result.id)!;
}

/** Builds a snapshot through the same production path as a real like. */
function snapshotOf(insight: Insight, indicators: Indicator[], savedWithNamesRevealed = false): SavedInsight {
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
    likedAt: '2026-11-20T12:00:00.000Z'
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

  it('expands only the stored numbers, without charts or current data', () => {
    renderPage();
    act(() => indicatorListener.onChange([factor, result]));
    const stored = snapshotOf(pairedInsight(), [factor, result]);
    act(() => listeners.alice.onChange([stored]));
    const button = screen.getByRole('button', { name: `Detalhes: ${stored.headline}` });
    fireEvent.click(button);
    // The preserved evidence stays in the stored metric lines: no chart is
    // invented from current entries.
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    for (const line of stored.detail) {
      expect(screen.getByText(line.label)).toBeVisible();
      expect(screen.getByText(line.value)).toBeVisible();
    }
  });

  it('never leaks a name saved with names revealed after a reload in sigil mode', () => {
    renderPage();
    act(() => indicatorListener.onChange([factor, result]));
    // The user liked the card with names revealed: the stored sentence and
    // sigil carry the full names.
    const stored = snapshotOf(pairedInsight(), [factor, result], true);
    expect(stored.headline).toContain('Energia');
    act(() => listeners.alice.onChange([stored]));

    // A reload starts in sigil mode: the rendered sentence and chip follow
    // the current preference, not the stored strings.
    const item = items()[0];
    expect(item).not.toHaveTextContent('Energia');
    expect(item).not.toHaveTextContent('Exercício');
    expect(item).toHaveTextContent('EXE → ENE');

    // The eye reveals the current names without rewriting the snapshot.
    act(() => usePrivacyStore.setState({ isNameRevealed: true }));
    expect(items()[0]).toHaveTextContent('Exercício → Energia');
    act(() => usePrivacyStore.setState({ isNameRevealed: false }));
    expect(items()[0]).not.toHaveTextContent('Energia');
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

  it('keeps stored names out of details and accessible labels before indicators load and after reload', () => {
    mocks.uid.current = 'alice';
    const stored = snapshotOf(pairedInsight(), [factor, result], true);
    const view = renderPage();
    act(() => listeners.alice.onChange([stored]));
    const assertPrivate = () => {
      const item = items()[0];
      fireEvent.click(within(item).getByRole('button', { name: /^Detalhes:/ }));
      expect(item.textContent).not.toContain('Energia');
      expect(item.textContent).not.toContain('Exercício');
      expect(item.innerHTML).not.toContain('Energia');
      expect(item.innerHTML).not.toContain('Exercício');
      expect(item).toHaveTextContent('8/10');
    };
    assertPrivate();
    view.unmount();
    renderPage();
    act(() => listeners.alice.onChange([stored]));
    act(() => indicatorListener.onChange([{ ...factor, name: 'Treino novo', emoji: '🏃' }, { ...result, name: 'Disposição nova', emoji: '⚡' }]));
    assertPrivate();
    expect(items()[0].innerHTML).not.toContain('🏃');
    expect(items()[0].innerHTML).not.toContain('⚡');
  });

  it('keeps numbers but not unidentifiable names in legacy portraits', () => {
    mocks.uid.current = 'alice';
    renderPage();
    act(() => listeners.alice.onChange([snapshot({
      type: 'dayPortrait', sigil: null, headline: 'Hoje Energia Secreta 8/10.',
      headlineTemplate: undefined, evidenceJson: undefined,
      detail: [{ label: 'Energia Secreta', value: '8/10' }]
    })]));
    const item = items()[0];
    fireEvent.click(within(item).getByRole('button', { name: /^Detalhes:/ }));
    expect(item.innerHTML).not.toContain('Energia Secreta');
    expect(item).toHaveTextContent('8/10');
  });

  it('renders the empty timeline without a session instead of failing', () => {
    mocks.uid.current = undefined;
    renderPage();
    expect(mocks.subscribe).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Nenhuma conclusão salva' })).toBeVisible();
  });
});
