import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UnitConverter } from './UnitConverter';

describe('UnitConverter component', () => {
  it('converts values, swaps units, copies result, and resets cleanly', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<UnitConverter />);

    await user.type(screen.getByLabelText('Value to Convert'), '1');
    await user.selectOptions(screen.getByLabelText('From Unit'), 'mi');
    await user.selectOptions(screen.getByLabelText('To Unit'), 'km');
    await user.click(screen.getByRole('button', { name: 'Convert' }));

    expect(screen.getByTestId('unit-result-value')).toHaveTextContent('1.609344 km');

    await user.click(screen.getByRole('button', { name: 'Copy Result' }));
    expect(writeText).toHaveBeenCalledWith('1.609344 km');

    await user.click(screen.getByRole('button', { name: 'Swap Units' }));
    expect(screen.getByLabelText('From Unit')).toHaveValue('km');
    expect(screen.getByLabelText('To Unit')).toHaveValue('mi');
    expect(screen.getByTestId('unit-result-value')).toHaveTextContent('0.62137119 mi');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Value to Convert')).toHaveValue('');
    expect(screen.queryByTestId('unit-result-value')).not.toBeInTheDocument();
  });

  it('validates negative lengths and sub-absolute-zero temperatures', async () => {
    const user = userEvent.setup();
    render(<UnitConverter />);

    await user.type(screen.getByLabelText('Value to Convert'), '-10');
    await user.click(screen.getByRole('button', { name: 'Convert' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Input value cannot be negative.');

    await user.click(screen.getByRole('tab', { name: 'Temperature' }));
    const valueInput = screen.getByLabelText('Value to Convert');
    await user.clear(valueInput);
    await user.type(valueInput, '-300');
    await user.click(screen.getByRole('button', { name: 'Convert' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Temperature cannot be below absolute zero (-273.15 °C).',
    );
  });
});
