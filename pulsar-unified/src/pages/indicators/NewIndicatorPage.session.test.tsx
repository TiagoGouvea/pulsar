import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import NewIndicatorPage from './NewIndicatorPage';

const mocks = vi.hoisted(() => ({
  user: null as { uid: string } | null,
  createIndicator: vi.fn()
}));

vi.mock('@lib/firebase/context', () => ({
  useFirebase: () => ({ user: mocks.user, anonymous: true, isLoading: !mocks.user })
}));
vi.mock('@features/indicators/useIndicators', () => ({
  useIndicators: () => ({ indicators: [], loading: false, error: '', retry: () => {} })
}));
vi.mock('@features/indicators/repository', () => ({ createIndicator: mocks.createIndicator }));

function page() {
  return (
    <MemoryRouter initialEntries={['/indicators/new']}>
      <Routes>
        <Route path="/indicators" element={<div>Lista de indicadores</div>} />
        <Route path="/indicators/new" element={<NewIndicatorPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  mocks.user = null;
  mocks.createIndicator.mockReset().mockResolvedValue({ id: 'created' });
});

it('keeps entered values and prevents submission until an anonymous session is ready', async () => {
  const view = render(page());
  fireEvent.change(screen.getByLabelText(/Nome do Indicador/i), { target: { value: 'Exercício' } });
  expect(screen.getByRole('button', { name: 'Criar Indicador' })).toBeDisabled();
  fireEvent.submit(screen.getByRole('form', { name: 'Formulário de indicador' }));
  expect(mocks.createIndicator).not.toHaveBeenCalled();

  mocks.user = { uid: 'session-ready' };
  view.rerender(page());
  expect(screen.getByLabelText(/Nome do Indicador/i)).toHaveValue('Exercício');
  expect(screen.getByRole('button', { name: 'Criar Indicador' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Criar Indicador' }));
  await waitFor(() => expect(mocks.createIndicator).toHaveBeenCalledTimes(1));
  expect(mocks.createIndicator).toHaveBeenCalledWith(
    'session-ready',
    expect.objectContaining({ name: 'Exercício' })
  );
  await screen.findByText('Lista de indicadores');
});
