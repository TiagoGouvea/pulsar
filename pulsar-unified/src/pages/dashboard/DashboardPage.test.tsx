import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePrivacyStore } from '@features/privacy/store';
import type { Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';
import DashboardPage from './DashboardPage';

const mocks = vi.hoisted(() => ({
  createIndicator: vi.fn(),
  useIndicators: vi.fn(),
  useEntries: vi.fn(),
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

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  usePrivacyStore.setState({ isNameRevealed: true });
  mocks.useEntries.mockReturnValue({ entries: [], loading: false, error: '' });
  mocks.useIndicators.mockReturnValue([]);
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
    mocks.useIndicators.mockReturnValue([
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
    ]);
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'EXE' })).toBeInTheDocument();
    expect(screen.queryByText('Exercício Físico')).not.toBeInTheDocument();
    expect(screen.queryByText('🏋️')).not.toBeInTheDocument();

    act(() => usePrivacyStore.getState().toggleNames());

    expect(screen.getByRole('heading', { name: /🏋️ Exercício Físico/ })).toBeInTheDocument();
  });

  it('offers the quick registration action and shows today values without masking them', () => {
    mocks.useIndicators.mockReturnValue([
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
    ]);
    mocks.useEntries.mockReturnValue({
      entries: [
        {
          id: 'exe-today',
          indicatorId: 'exe',
          localDate: new Date().toLocaleDateString('sv-SE'),
          recordedAt: new Date().toISOString(),
          valueType: 'boolean',
          value: { boolean: false },
          note: ''
        }
      ],
      loading: false,
      error: ''
    });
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

describe('dashboard insights', () => {
  it('renders the deterministic association card with sample and period', () => {
    mocks.useIndicators.mockReturnValue(insightIndicators());
    mocks.useEntries.mockReturnValue({
      entries: fourteenDaysOfEntries(),
      loading: false,
      error: ''
    });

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
    mocks.useIndicators.mockReturnValue(insightIndicators());
    mocks.useEntries.mockReturnValue({
      entries: fourteenDaysOfEntries(),
      loading: false,
      error: ''
    });

    renderDashboard();

    const cards = screen.getAllByRole('article');
    expect(cards.length).toBeLessThanOrEqual(5);
  });

  it('recalculates the insights when records are excluded', () => {
    mocks.useIndicators.mockReturnValue(insightIndicators());
    mocks.useEntries.mockReturnValue({
      entries: fourteenDaysOfEntries(),
      loading: false,
      error: ''
    });
    const first = renderDashboard();
    expect(screen.getByText('Possível associação')).toBeInTheDocument();

    // Deleting entries down to two days removes the association from the current view.
    mocks.useEntries.mockReturnValue({
      entries: fourteenDaysOfEntries().slice(-4),
      loading: false,
      error: ''
    });
    first.unmount();
    renderDashboard();

    expect(screen.queryByText('Possível associação')).not.toBeInTheDocument();
  });

  it('follows the privacy mode in the insight labels', () => {
    usePrivacyStore.setState({ isNameRevealed: false });
    mocks.useIndicators.mockReturnValue(insightIndicators());
    mocks.useEntries.mockReturnValue({
      entries: fourteenDaysOfEntries(),
      loading: false,
      error: ''
    });

    renderDashboard();

    expect(screen.getByText('EXE → ENE')).toBeInTheDocument();
    expect(screen.queryByText(/Exercício Físico: Sim/)).not.toBeInTheDocument();
  });

  it('explains the empty state while there are no insights yet', () => {
    mocks.useIndicators.mockReturnValue(insightIndicators());
    mocks.useEntries.mockReturnValue({ entries: [], loading: false, error: '' });

    renderDashboard();

    expect(
      screen.getByText(
        /Registre seus dias e as descobertas aparecem aqui; os números, a amostra e o período ficam em “Entender a análise”\./
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Como os insights funcionam/i })).toBeInTheDocument();
  });
});
