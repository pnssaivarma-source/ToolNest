import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { InvoiceGenerator } from './InvoiceGenerator';

describe('InvoiceGenerator component', () => {
  it('validates missing business name, loads sample, switches currency, and generates PDF', async () => {
    const user = userEvent.setup();
    render(<InvoiceGenerator />);

    await user.click(screen.getByRole('button', { name: 'Generate Invoice PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Business Name is required');

    await user.click(screen.getByRole('button', { name: 'Load Sample Invoice' }));
    expect(screen.getByTestId('inv-subtotal')).toHaveTextContent('$2,280.00');
    expect(screen.getByTestId('inv-grand-total')).toHaveTextContent('$2,226.42');

    await user.selectOptions(screen.getByLabelText('Currency'), 'EUR');
    expect(screen.getByTestId('inv-grand-total')).toHaveTextContent('€2,226.42');

    await user.click(screen.getByRole('button', { name: 'Generate Invoice PDF' }));
    expect(
      await screen.findByTestId('inv-output-summary', {}, { timeout: 5000 }),
    ).toHaveTextContent('inv-2026-042.pdf • 1 page(s)');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('inv-output-summary')).not.toBeInTheDocument();
  });
});
