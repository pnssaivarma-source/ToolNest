import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PercentageCalculator } from './PercentageCalculator';

describe('PercentageCalculator component', () => {
  it('calculates, copies result, and resets inputs cleanly', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<PercentageCalculator />);

    await user.type(screen.getByLabelText('Percentage (%)'), '15');
    await user.type(screen.getByLabelText('Base value (Y)'), '200');
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    expect(screen.getByTestId('percentage-result-value')).toHaveTextContent('30');
    expect(screen.getByTestId('percentage-formula')).toHaveTextContent(
      '(15 / 100) × 200 = 30',
    );

    await user.click(screen.getByRole('button', { name: 'Copy Result' }));
    expect(writeText).toHaveBeenCalledWith('30');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Percentage (%)')).toHaveValue('');
    expect(screen.getByLabelText('Base value (Y)')).toHaveValue('');
    expect(screen.queryByTestId('percentage-result-value')).not.toBeInTheDocument();
  });

  it('shows validation errors for empty, invalid, and division-by-zero inputs', async () => {
    const user = userEvent.setup();
    render(<PercentageCalculator />);

    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Percentage (%) is required.');

    await user.click(screen.getByRole('tab', { name: 'X is what % of Y' }));
    await user.type(screen.getByLabelText('Part value (X)'), '50');
    await user.type(screen.getByLabelText('Total value (Y)'), '0');
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Total value (Y) cannot be zero.');
  });

  it('supports Add / Subtract % mode', async () => {
    const user = userEvent.setup();
    render(<PercentageCalculator />);

    await user.click(screen.getByRole('tab', { name: 'Add / Subtract %' }));
    await user.type(screen.getByLabelText('Original value'), '250');
    await user.type(screen.getByLabelText('Percentage (%)'), '20');
    await user.selectOptions(screen.getByLabelText('Operation'), 'decrease');
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    expect(screen.getByTestId('percentage-result-value')).toHaveTextContent('200');
  });
});
