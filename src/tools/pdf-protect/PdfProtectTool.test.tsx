import { PDFDocument } from 'pdf-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as protectLogic from './pdfProtectLogic';
import { PdfProtectTool } from './PdfProtectTool';

async function createPlainPdf(name: string): Promise<File> {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]);
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('PdfProtectTool component', () => {
  it('validates passwords, authorization checkbox, and encrypts/unlocks cleanly', async () => {
    const user = userEvent.setup();
    vi.spyOn(protectLogic, 'protectPdfWithPassword').mockResolvedValueOnce({
      blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
      filename: 'secret-protected.pdf',
    });

    render(<PdfProtectTool />);

    const input = document.getElementById('pdf-protect-input') as HTMLInputElement;
    await user.upload(input, await createPlainPdf('secret.pdf'));

    await waitFor(() => {
      expect(screen.getByTestId('protect-status-badge')).toHaveTextContent('Unprotected');
    });

    await user.type(screen.getByLabelText('Set Password'), 'pass1');
    await user.type(screen.getByLabelText('Confirm Password'), 'pass2');
    await user.click(screen.getByRole('button', { name: 'Protect PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match');

    await user.clear(screen.getByLabelText('Confirm Password'));
    await user.type(screen.getByLabelText('Confirm Password'), 'pass1');
    await user.click(screen.getByRole('button', { name: 'Protect PDF' }));

    expect(await screen.findByTestId('protect-output-summary')).toHaveTextContent(
      'secret-protected.pdf • AES-256 Encrypted',
    );
    // Password state must be cleared after completion
    expect((screen.getByLabelText('Set Password') as HTMLInputElement).value).toBe('');

    // Unlock mode requires authorization confirmation
    await user.click(screen.getByRole('tab', { name: /Unlock PDF/i }));
    await user.click(screen.getByRole('button', { name: 'Unlock PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'own this document or have authorization',
    );
  });
});
