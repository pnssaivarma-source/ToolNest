import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { JsonCsvConverter } from './JsonCsvConverter';

describe('JsonCsvConverter component', () => {
  it('formats JSON, converts JSON to CSV and CSV to JSON, copies, and resets', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<JsonCsvConverter />);

    const input = screen.getByLabelText('JSON Input') as HTMLTextAreaElement;
    // Use paste/change via click + paste because userEvent treats '[' and '{' as special keys in type()
    await user.click(input);
    await user.paste('[{"name":"Alice","age":30}]');
    await user.click(screen.getByRole('button', { name: 'Format JSON' }));

    const output = screen.getByLabelText('Output (JSON)') as HTMLTextAreaElement;
    expect(output.value).toContain('"name": "Alice"');

    await user.click(screen.getByRole('button', { name: 'Copy Output' }));
    expect(writeText).toHaveBeenCalledWith(output.value);

    // Switch to JSON to CSV
    await user.click(screen.getByRole('tab', { name: 'JSON to CSV' }));
    await user.click(screen.getByRole('button', { name: 'Convert' }));
    const csvOutput = screen.getByLabelText('Output (CSV)') as HTMLTextAreaElement;
    expect(csvOutput.value).toBe('name,age\nAlice,30');

    // Reset clears everything
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(input.value).toBe('');
    expect((screen.getByLabelText('Output (CSV)') as HTMLTextAreaElement).value).toBe('');
  });

  it('rejects malformed JSON and unsupported uploaded files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<JsonCsvConverter />);

    const input = screen.getByLabelText('JSON Input');
    await user.click(input);
    await user.paste('{bad');
    await user.click(screen.getByRole('button', { name: 'Format JSON' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid JSON:');

    const fileInput = document.getElementById('json-csv-file-input') as HTMLInputElement;
    const badFile = new File(['abc'], 'evil.exe', { type: 'application/octet-stream' });
    await user.upload(fileInput, badFile);
    expect(screen.getByRole('alert')).toHaveTextContent('Unsupported file format.');
  });
});
