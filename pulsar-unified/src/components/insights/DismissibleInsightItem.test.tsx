import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DismissibleInsightItem } from './DismissibleInsightItem';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('dismissal transition', () => {
  it('cancels an exit if feedback changes back and hides initially dismissed cards immediately', () => {
    vi.useFakeTimers();
    const view = render(<ul><DismissibleInsightItem identity="v1" dismissed={false}>Card</DismissibleInsightItem></ul>);
    view.rerender(<ul><DismissibleInsightItem identity="v1" dismissed>Card</DismissibleInsightItem></ul>);
    expect(screen.getByText('Card').closest('li')).toHaveClass('insight-exit');
    view.rerender(<ul><DismissibleInsightItem identity="v1" dismissed={false}>Card</DismissibleInsightItem></ul>);
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByText('Card')).toBeInTheDocument();
    view.unmount();
    render(<ul><DismissibleInsightItem identity="v1" dismissed>Card</DismissibleInsightItem></ul>);
    expect(screen.queryByText('Card')).not.toBeInTheDocument();
  });

  it('finishes immediately for reduced motion', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const view = render(<ul><DismissibleInsightItem identity="v1" dismissed={false}>Card</DismissibleInsightItem></ul>);
    view.rerender(<ul><DismissibleInsightItem identity="v1" dismissed>Card</DismissibleInsightItem></ul>);
    act(() => vi.advanceTimersByTime(0));
    expect(screen.queryByText('Card')).not.toBeInTheDocument();
  });
});
