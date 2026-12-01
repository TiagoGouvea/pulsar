import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePrivacyStore } from '@features/privacy/store';
import { formatLocalDate } from '@features/entries/model';
import { insightFeedbackDocumentId } from '@features/curation/model';
import { buildInsights } from '@features/insights/engine';
import { addLocalDays } from '@features/insights/dates';
import type { Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import DashboardPage from './DashboardPage';

const mocks = vi.hoisted(() => ({
  createIndicator: vi.fn(),
  useIndicators: vi.fn(),
  useEntries: vi.fn(),
  likeInsight: vi.fn(),
  dislikeInsight: vi.fn(),
  subscribe: vi.fn(),
  account: {} as Record<string, unknown>
}));

vi.mock('@lib/firebase/context', () => ({
  useFirebase: () => mocks.account
}));

vi.mock('@features/indicators/useIndicators', () => ({
  useIndicators: mocks.useIndicators
}));

vi.mock('@features/indicators/repository', () => ({
  createIndicator: mocks.createIndicator
}));

vi.mock('@features/entries/useEntries', () => ({
  useEntries: mocks.useEntries
}));

vi.mock('@features/curation/repository', () => ({
  subscribeInsightFeedback: mocks.subscribe,
  likeInsight: mocks.likeInsight,
  dislikeInsight: mocks.dislikeInsight
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.subscribe.mockImplementation((_uid: string, onChange: (items: never[]) => void) => {
    onChange([]);
    return () => {};
  });
  localStorage.clear();
  usePrivacyStore.setState({ isNameRevealed: true });
  mocks.useEntries.mockReturnValue(entriesState([]));
  mocks.useIndicators.mockReturnValue(indicatorState([]));
  mocks.createIndicator.mockImplementation(async (uid: string, input: Record<string, unknown>) => ({
    ...input,
    id: `id-${uid}-${String(input.name)}`,
    archivedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }));
  mocks.account = {
    user: { uid: 'anon-dashboard', isAnonymous: true },
    anonymous: true,
    isLoading: false
  };
});

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>
  );
}

/** Stable useIndicators state for the mocked hook. */
interface IndicatorsMock {
  indicators: Indicator[];
  loading: boolean;
  error: string;
  retry: () => void;
}

function indicatorState(indicators: Indicator[], overrides: Partial<IndicatorsMock> = {}): IndicatorsMock {
  return { indicators, loading: false, error: '', retry: vi.fn(), ...overrides };
}

interface EntriesMock {
  entries: Entry[];
  loading: boolean;
  error: string;
  retry: () => void;
}

/** Stable useEntries state for the mocked hook. */
function entriesState(entries: Entry[], overrides: Partial<EntriesMock> = {}): EntriesMock {
  return { entries, loading: false, error: '', retry: vi.fn(), ...overrides };
}

/** Local date `offset` days before the real today, in `YYYY-MM-DD`. */
function realDay(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  return date.toLocaleDateString('sv-SE');
}

function insightIndicators(): Indicator[] {
  return [
    {
      id: 'exe',
      group: 'factor',
      name: 'Exercício Físico',
      abbreviation: 'EXE',
      emoji: '',
      valueType: 'boolean',
      frequency: 'single_per_day',
      sortOrder: 10,
      firstEntryAt: '2026-11-01T00:00:00.000Z',
      archivedAt: null,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString()
    },
    {
      id: 'ene',
      group: 'result',
      name: 'Nível de Energia',
      abbreviation: 'ENE',
      emoji: '',
      valueType: 'scale',
      scale: { min: 0, max: 10, step: 1 },
      frequency: 'multiple_per_day',
      dailyAggregation: 'mean',
      desiredDirection: 'neutral',
      sortOrder: 20,
      firstEntryAt: '2026-11-01T00:00:00.000Z',
      archivedAt: null,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString()
    }
  ];
}

function fourteenDaysOfEntries(): Entry[] {
  const entries: Entry[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const isTrue = offset % 2 === 1;
    entries.push({
      id: `exe-${offset}`,
      indicatorId: 'exe',
      localDate: realDay(offset),
      recordedAt: `${realDay(offset)}T08:00:00.000Z`,
      valueType: 'boolean',
      value: { boolean: isTrue },
      note: ''
    });
    entries.push({
      id: `ene-${offset}`,
      indicatorId: 'ene',
      localDate: realDay(offset),
      recordedAt: `${realDay(offset)}T18:00:00.000Z`,
      valueType: 'scale',
      value: { number: isTrue ? 8 : 6 },
      note: ''
    });
  }
  return entries;
}

describe('new account dashboard', () => {
  it('shows four optional suggestions and the custom-indicator action without creating anything', () => {
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'Bem-vindo ao Pulsar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Exercício Físico' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Café Expresso/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Nível de Energia/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Concentração / Foco' })).toBeInTheDocument();
    expect(screen.getByText(/nenhum auto-criado/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Criar meu próprio indicador/i })).toHaveAttribute('href', '/indicators/new');
    expect(screen.queryByText(/Quer manter seus indicadores/i)).not.toBeInTheDocument();
    expect(mocks.createIndicator).not.toHaveBeenCalled();
  });

  it('only creates an indicator after an explicit add and then reveals the non-blocking save invitation', async () => {
    renderDashboard();

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar Exercício Físico' }));

    await waitFor(() => expect(mocks.createIndicator).toHaveBeenCalledTimes(1));
    expect(mocks.createIndicator).toHaveBeenCalledWith(
      'anon-dashboard',
      expect.objectContaining({ name: 'Exercício Físico', group: 'factor' })
    );
    expect(await screen.findByRole('heading', { name: /Quer manter seus indicadores/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Salvar minha conta' })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Agora não' }));
    expect(screen.queryByRole('heading', { name: /Quer manter seus indicadores/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar Café Expresso' }));
    await waitFor(() => expect(mocks.createIndicator).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('heading', { name: /Café Expresso/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Quer manter seus indicadores/i })).not.toBeInTheDocument();
  });

  it('starts in abbreviations and hides registered indicator names until names are revealed', () => {
    usePrivacyStore.setState({ isNameRevealed: false });
    mocks.useIndicators.mockReturnValue(indicatorState([
      {
        id: 'exe',
        group: 'factor',
        name: 'Exercício Físico',
        abbreviation: 'EXE',
        emoji: '🏋️',
        valueType: 'boolean',
        frequency: 'single_per_day',
        sortOrder: 10,
        firstEntryAt: null,
        archivedAt: null,
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString()
      }
    ]));
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'EXE' })).toBeInTheDocument();
    expect(screen.queryByText('Exercício Físico')).not.toBeInTheDocument();
    expect(screen.queryByText('🏋️')).not.toBeInTheDocument();

    act(() => usePrivacyStore.getState().toggleNames());

    expect(screen.getByRole('heading', { name: /🏋️ Exercício Físico/ })).toBeInTheDocument();
  });

  it('keeps association details, SVG titles and reaction names private from the first render and after reload', () => {
    usePrivacyStore.setState({ isNameRevealed: false });
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators().map((indicator, index) => ({ ...indicator, emoji: index ? '⚡' : '🏋️' }))));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));
    const verify = () => {
      const article = screen.getByText('Possível associação').closest('article')!;
      fireEvent.click(within(article).getByRole('button', { name: 'Entender a análise' }));
      expect(article.innerHTML).not.toContain('Exercício Físico');
      expect(article.innerHTML).not.toContain('Nível de Energia');
      expect(article.innerHTML).not.toContain('⚡');
      expect(article.innerHTML).not.toContain('🏋️');
      expect(article).toHaveTextContent('EXE');
      expect(article).toHaveTextContent('ENE');
      expect(article).toHaveTextContent('8/10');
      expect(within(article).getByRole('img')).toBeInTheDocument();
    };
    const view = renderDashboard();
    verify();
    view.unmount();
    renderDashboard();
    verify();
  });

  it('likes the displayed association for the authenticated user after confirmation', async () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));
    let confirm!: () => void;
    mocks.likeInsight.mockReturnValue(new Promise<void>(resolve => { confirm = resolve; }));
    renderDashboard();
    const article = screen.getByText('Possível associação').closest('article')!;
    const button = within(article).getByRole('button', { name: 'Curtir: Sua Nível de Energia tende a ser maior nos dias com Exercício Físico.' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toBeDisabled();
    expect(within(article).getByRole('status')).toBeVisible();
    expect(mocks.likeInsight).toHaveBeenCalledTimes(1);
    expect(mocks.likeInsight).toHaveBeenCalledWith('anon-dashboard',
      expect.objectContaining({ kind: 'association', factorId: 'exe', resultId: 'ene' }),
      expect.objectContaining({ headline: 'Sua Nível de Energia tende a ser maior nos dias com Exercício Físico.' }),
      expect.stringMatching(/\{\{[01]\}\}/));
    await act(async () => confirm());
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it.each(['disliked', 'liked'] as const)('reconciles a %s legacy association after the day advances', (action) => {
    const indicators = insightIndicators();
    const entries = fourteenDaysOfEntries().map(entry => ({ ...entry, localDate: addLocalDays(entry.localDate, -1) }));
    const yesterday = realDay(1);
    const old = buildInsights({ indicators, entries, today: yesterday }).insights.find(item => item.kind === 'association')!;
    expect(old).toBeDefined();
    mocks.useIndicators.mockReturnValue(indicatorState(indicators));
    mocks.useEntries.mockReturnValue(entriesState(entries));
    mocks.subscribe.mockImplementation((_uid: string, onChange: (items: unknown[]) => void) => {
      onChange([{ id: insightFeedbackDocumentId(old.key, old.legacyEvidenceVersion!), hypothesisKey: old.key,
        evidenceVersion: old.legacyEvidenceVersion, action, createdAt: new Date(`${yesterday}T12:00:00`).toISOString() }]);
      return () => {};
    });
    renderDashboard();
    if (action === 'disliked') expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
    else {
      const article = screen.getByText('Possível associação').closest('article')!;
      expect(within(article).getByRole('button', { name: /Curtir:/ })).toHaveAttribute('aria-pressed', 'true');
      expect(within(article).getByRole('button', { name: /Curtir:/ })).toBeDisabled();
    }
  });

  it('animates a confirmed dismissal, not a pending or failed write', async () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));
    let confirm!: () => void;
    mocks.dislikeInsight.mockRejectedValueOnce(new Error('denied'))
      .mockReturnValueOnce(new Promise<void>(resolve => { confirm = resolve; }));
    renderDashboard();
    const article = screen.getByText('Possível associação').closest('article')!;
    const button = within(article).getByRole('button', { name: /Dispensar:/ });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button.className).not.toContain('bg-surface-container-high');
    fireEvent.click(button);
    expect(await within(article).findByRole('alert')).toHaveTextContent('Não foi possível salvar');
    expect(article.closest('li')).not.toHaveClass('insight-exit');
    button.focus();
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(article.closest('li')).not.toHaveClass('insight-exit');
    await act(async () => confirm());
    const item = article.closest('li')!;
    expect(item).toHaveClass('insight-exit');
    expect(item).toHaveAttribute('aria-hidden', 'true');
    expect(item).toHaveAttribute('inert');
    expect(screen.getByRole('heading', { name: 'Descobertas do algoritmo' })).toHaveFocus();
    await waitFor(() => expect(item).not.toBeInTheDocument());
    expect(mocks.dislikeInsight).toHaveBeenCalledTimes(2);
  });

  it('renders an already dismissed version hidden on reload, without replaying the exit', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));
    mocks.dislikeInsight.mockResolvedValue(undefined);
    const first = renderDashboard();
    const article = screen.getByText('Possível associação').closest('article')!;
    fireEvent.click(within(article).getByRole('button', { name: /Dispensar:/ }));
    const insight = mocks.dislikeInsight.mock.calls[0][1];
    first.unmount();
    mocks.subscribe.mockImplementation((_uid: string, onChange: (items: unknown[]) => void) => {
      onChange([{ id: insightFeedbackDocumentId(insight.key, insight.evidenceVersion), action: 'disliked' }]);
      return () => {};
    });
    renderDashboard();
    expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
    expect(document.querySelector('.insight-exit')).toBeNull();
  });

  it('renders the deterministic association card with sample and period', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));

    renderDashboard();

    expect(screen.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeInTheDocument();
    expect(screen.getByText('Possível associação')).toBeInTheDocument();
    // Simple face: one plain sentence, without sample, period or deltas.
    expect(
      screen.getByText('Sua Nível de Energia tende a ser maior nos dias com Exercício Físico.')
    ).toBeInTheDocument();
    // The technical evidence stays behind the "Entender a análise" toggle.
    expect(screen.queryByText(/dias pareados/)).not.toBeInTheDocument();

    const associationCard = screen
      .getAllByRole('article')
      .find((card) => within(card).queryByText('Possível associação'));
    if (!associationCard) throw new Error('expected an association card');
    fireEvent.click(within(associationCard).getByRole('button', { name: /Entender a análise/i }));

    expect(screen.getByText(/Base: 14 dias pareados/)).toBeInTheDocument();
    expect(screen.getByText(/Média com “Exercício Físico: Sim”/)).toBeInTheDocument();
    expect(
      screen.getByText('Associação preliminar; correlação não implica causalidade.')
    ).toBeInTheDocument();
    // The static methodology teaser only remains for the empty state.
    expect(screen.queryByRole('heading', { name: /Como os insights funcionam/i })).not.toBeInTheDocument();
  });

  it('shows at most five insight cards', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));

    renderDashboard();

    const cards = screen.getAllByRole('article');
    expect(cards.length).toBeLessThanOrEqual(5);
  });

  it('recalculates the insights when records are excluded', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));
    const first = renderDashboard();
    expect(screen.getByText('Possível associação')).toBeInTheDocument();

    // Deleting entries down to two days removes the association from the current view.
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries().slice(-4)));
    first.unmount();
    renderDashboard();

    expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
  });

  it('follows the privacy mode in the insight labels', () => {
    usePrivacyStore.setState({ isNameRevealed: false });
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));

    renderDashboard();

    expect(screen.getByText('EXE → ENE')).toBeInTheDocument();
    expect(screen.queryByText(/Exercício Físico: Sim/)).not.toBeInTheDocument();
  });

  it('explains the empty state while there are no insights yet', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState([]));

    renderDashboard();

    expect(
      screen.getByText(
        /Registre seus dias e as descobertas aparecem aqui; os números, a amostra e o período ficam em “Entender a análise”\./
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Como os insights funcionam/i })).toBeInTheDocument();
  });

  it('links to the indicator management, the saved conclusions and the account', () => {
    renderDashboard();

    expect(screen.getByRole('link', { name: /Meus indicadores/i })).toHaveAttribute('href', '/indicators');
    expect(screen.getByRole('link', { name: /Conclusões salvas/i })).toHaveAttribute(
      'href',
      '/saved-insights'
    );
    expect(screen.getByRole('link', { name: /Ver opções da conta/i })).toHaveAttribute('href', '/account');
  });
});

describe('dashboard recalculation', () => {
  it('updates the insights on the same instance when the subscribed entries change', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries()));
    const view = renderDashboard();
    expect(screen.getByText('Possível associação')).toBeInTheDocument();

    // Deleting entries down to two days removes the association from the same
    // instance: no unmount, no manual remount, only the recomputed evidence.
    mocks.useEntries.mockReturnValue(entriesState(fourteenDaysOfEntries().slice(-4)));
    view.rerender(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
    expect(screen.getByText('Retrato do dia')).toBeInTheDocument();
  });

  it('recalculates the insights when the local day rolls over while the page stays open', () => {
    vi.useFakeTimers();
    try {
      const dayOne = new Date(2026, 10, 20, 8, 0, 0);
      vi.setSystemTime(dayOne);
      const dayOneKey = formatLocalDate(dayOne);
      mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
      mocks.useEntries.mockReturnValue(
        entriesState([
          {
            id: 'exe-day1',
            indicatorId: 'exe',
            localDate: dayOneKey,
            recordedAt: dayOne.toISOString(),
            valueType: 'boolean',
            value: { boolean: true },
            note: ''
          },
          {
            id: 'ene-day1',
            indicatorId: 'ene',
            localDate: dayOneKey,
            recordedAt: dayOne.toISOString(),
            valueType: 'scale',
            value: { number: 7 },
            note: ''
          }
        ])
      );
      renderDashboard();
      expect(screen.getByText('Retrato do dia')).toBeInTheDocument();

      act(() => {
        vi.setSystemTime(new Date(2026, 10, 21, 0, 30, 0));
        vi.advanceTimersByTime(60_000);
      });

      // Day 2 has no records: the portrait of day 1 gives room to the explicit
      // few-data state instead of keeping a stale card.
      expect(screen.queryByText('Retrato do dia')).not.toBeInTheDocument();
      expect(screen.getByText(/Poucos dados ainda/i)).toBeInTheDocument();
      expect(screen.getByText('0 hoje')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers the factual portrait on day one without comparisons or associations', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    const todayKey = realDay(0);
    mocks.useEntries.mockReturnValue(
      entriesState([
        {
          id: 'exe-today',
          indicatorId: 'exe',
          localDate: todayKey,
          recordedAt: `${todayKey}T08:00:00.000Z`,
          valueType: 'boolean',
          value: { boolean: true },
          note: ''
        },
        {
          id: 'ene-today',
          indicatorId: 'ene',
          localDate: todayKey,
          recordedAt: `${todayKey}T18:00:00.000Z`,
          valueType: 'scale',
          value: { number: 7 },
          note: ''
        }
      ])
    );

    renderDashboard();

    expect(screen.getByText('Retrato do dia')).toBeInTheDocument();
    expect(screen.queryByText('Comparação entre dias')).not.toBeInTheDocument();
    expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
    expect(screen.queryByText('Tendência')).not.toBeInTheDocument();
  });

  it('compares the two most recent days only from the second day with comparable records', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    const entries: Entry[] = [];
    for (const offset of [1, 0]) {
      entries.push({
        id: `exe-${offset}`,
        indicatorId: 'exe',
        localDate: realDay(offset),
        recordedAt: `${realDay(offset)}T08:00:00.000Z`,
        valueType: 'boolean',
        value: { boolean: offset === 1 },
        note: ''
      });
      entries.push({
        id: `ene-${offset}`,
        indicatorId: 'ene',
        localDate: realDay(offset),
        recordedAt: `${realDay(offset)}T18:00:00.000Z`,
        valueType: 'scale',
        value: { number: offset === 1 ? 5 : 7 },
        note: ''
      });
    }
    mocks.useEntries.mockReturnValue(entriesState(entries));

    renderDashboard();

    expect(screen.getAllByText('Comparação entre dias')).toHaveLength(2);
    expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
  });

  it('keeps associations off while the sample stays below the approved thresholds', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    // 13 paired days with a difference above the 1.5-point limit: still below
    // the 14-pair minimum, so the association must not be fabricated.
    const entries: Entry[] = [];
    for (let offset = 12; offset >= 0; offset -= 1) {
      const isTrue = offset % 2 === 1;
      entries.push({
        id: `exe-${offset}`,
        indicatorId: 'exe',
        localDate: realDay(offset),
        recordedAt: `${realDay(offset)}T08:00:00.000Z`,
        valueType: 'boolean',
        value: { boolean: isTrue },
        note: ''
      });
      entries.push({
        id: `ene-${offset}`,
        indicatorId: 'ene',
        localDate: realDay(offset),
        recordedAt: `${realDay(offset)}T18:00:00.000Z`,
        valueType: 'scale',
        value: { number: isTrue ? 8 : 6 },
        note: ''
      });
    }
    mocks.useEntries.mockReturnValue(entriesState(entries));

    renderDashboard();

    expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
    expect(screen.getByText('Retrato do dia')).toBeInTheDocument();
  });
});

describe('dashboard subscription states', () => {
  it('shows an explicit loading state and never an empty message while loading', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators(), { loading: true }));
    mocks.useEntries.mockReturnValue(entriesState([], { loading: true }));

    renderDashboard();

    expect(screen.getByText(/Carregando suas descobertas…/)).toBeInTheDocument();
    expect(screen.queryByText(/Registre seus dias e as descobertas/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Crie seus primeiros indicadores/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Poucos dados ainda/)).not.toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('reports subscription failures as errors with an explicit retry action, never as success', () => {
    const retryEntries = vi.fn();
    const retryIndicators = vi.fn();
    mocks.useEntries.mockReturnValue({
      entries: [],
      loading: false,
      error: 'Não foi possível carregar seus registros. Verifique a conexão e tente novamente.',
      retry: retryEntries
    });
    mocks.useIndicators.mockReturnValue({
      indicators: insightIndicators(),
      loading: false,
      error: 'Não foi possível carregar seus indicadores. Verifique a conexão e tente novamente.',
      retry: retryIndicators
    });

    renderDashboard();

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Não foi possível atualizar suas descobertas/);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));

    expect(retryEntries).toHaveBeenCalledTimes(1);
    expect(retryIndicators).toHaveBeenCalledTimes(1);
  });

  it('explains the few-data state with a register action instead of fabricating insights', () => {
    mocks.useIndicators.mockReturnValue(indicatorState(insightIndicators()));
    const pastDay = realDay(5);
    mocks.useEntries.mockReturnValue(
      entriesState([
        {
          id: 'exe-past',
          indicatorId: 'exe',
          localDate: pastDay,
          recordedAt: `${pastDay}T08:00:00.000Z`,
          valueType: 'boolean',
          value: { boolean: true },
          note: ''
        }
      ])
    );

    renderDashboard();

    expect(screen.getByText(/Poucos dados ainda/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Registrar agora' })).toHaveAttribute('href', '/registrar');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByText(/Carregando suas descobertas/)).not.toBeInTheDocument();
  });
});


describe('preserved registration and account flows', () => {
  it('offers the quick registration action and shows today values without masking them', () => {
    mocks.useIndicators.mockReturnValue(indicatorState([
      {
        id: 'exe',
        group: 'factor',
        name: 'Exercício Físico',
        abbreviation: 'EXE',
        emoji: '',
        valueType: 'boolean',
        frequency: 'single_per_day',
        sortOrder: 10,
        firstEntryAt: null,
        archivedAt: null,
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString()
      }
    ]));
    mocks.useEntries.mockReturnValue(entriesState([
        {
          id: 'exe-today',
          indicatorId: 'exe',
          localDate: new Date().toLocaleDateString('sv-SE'),
          recordedAt: new Date().toISOString(),
          valueType: 'boolean',
          value: { boolean: false },
          note: ''
        }
      ]));
    renderDashboard();

    expect(screen.getByRole('link', { name: /Registrar agora/i })).toHaveAttribute('href', '/registrar');
    expect(screen.getByText('Não')).toBeInTheDocument();
    expect(screen.queryByText('Sem registro')).not.toBeInTheDocument();
  });

  it('does not invite an already saved account to save again', async () => {
    mocks.account = {
      user: { uid: 'saved-dashboard', isAnonymous: false },
      anonymous: false,
      isLoading: false
    };
    renderDashboard();

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar Nível de Energia' }));

    await waitFor(() => expect(mocks.createIndicator).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('heading', { name: /Quer manter seus indicadores/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Nível de Energia/ })).toBeInTheDocument();
  });
});
