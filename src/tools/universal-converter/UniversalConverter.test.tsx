import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { UniversalConverter } from './UniversalConverter';

describe('UniversalConverter component', () => {
  it('validates empty submissions and rejects spoofed extensions', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<UniversalConverter />);

    await user.click(screen.getByRole('button', { name: 'Convert Files' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload at least one supported file first.',
    );

    const input = document.getElementById('universal-converter-input') as HTMLInputElement;
    await user.upload(input, new File(['bad'], 'fake.png', { type: 'image/png' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'does not contain a valid image signature',
    );
  });

  it('auto-detects multiple files, filters valid target formats, converts, and resets', async () => {
    const user = userEvent.setup();
    render(<UniversalConverter />);

    const input = document.getElementById('universal-converter-input') as HTMLInputElement;
    await user.upload(input, [
      new File(['# Notes\n\nHello'], 'notes.md', { type: 'text/markdown' }),
      new File(['col1,col2\n1,2'], 'table.csv', { type: 'text/csv' }),
    ]);

    await waitFor(() => {
      expect(screen.getByTestId('uc-detected-notes.md')).toHaveTextContent('Detected: MD');
      expect(screen.getByTestId('uc-detected-table.csv')).toHaveTextContent('Detected: CSV');
    });

    // Only supported targets are listed for Markdown (HTML, TXT)
    const mdSelect = screen.getByLabelText('Target format for notes.md') as HTMLSelectElement;
    const optionValues = Array.from(mdSelect.options).map((o) => o.value);
    expect(optionValues).toEqual(['html', 'txt']);

    await user.click(screen.getByRole('button', { name: 'Convert Files' }));
    expect(await screen.findByTestId('uc-output-summary')).toHaveTextContent(
      '2 file(s) converted successfully',
    );
    expect(screen.getByTestId('uc-result-notes.html')).toBeInTheDocument();
    expect(screen.getByTestId('uc-result-table.json')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('uc-output-summary')).not.toBeInTheDocument();
  });
});
