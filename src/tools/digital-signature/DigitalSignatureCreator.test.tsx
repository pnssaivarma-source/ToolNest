import { PDFDocument } from 'pdf-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as sigLogic from './signatureLogic';
import { DigitalSignatureCreator } from './DigitalSignatureCreator';

async function createSamplePdf(name: string): Promise<File> {
  const doc = await PDFDocument.create();
  doc.addPage([400, 600]);
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('DigitalSignatureCreator component', () => {
  it('displays legal disclaimer and validates missing signature or PDF', async () => {
    const user = userEvent.setup();
    render(<DigitalSignatureCreator />);

    expect(screen.getByRole('note')).toHaveTextContent(
      'not automatically legally certified digital signatures',
    );

    await user.click(screen.getByRole('button', { name: 'Export Signed PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please draw, type, or upload a signature first.',
    );
  });

  it('generates typed signature, loads PDF, exports signed PDF, and resets', async () => {
    const user = userEvent.setup();
    vi.spyOn(sigLogic, 'renderTypedSignatureToPngBlob').mockResolvedValueOnce({
      blob: new Blob(['PNG'], { type: 'image/png' }),
      width: 320,
      height: 100,
    });
    vi.spyOn(sigLogic, 'applySignatureToPdf').mockResolvedValueOnce({
      blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
      filename: 'agreement-signed.pdf',
      pageCount: 1,
    });

    render(<DigitalSignatureCreator />);

    await user.click(screen.getByRole('tab', { name: 'Type Signature' }));
    await user.type(screen.getByLabelText('Full Name or Initials'), 'Alex Morgan');
    await user.click(screen.getByRole('button', { name: 'Generate Typed Signature' }));

    expect(await screen.findByTestId('sig-preview-img')).toBeInTheDocument();

    const pdfInput = document.getElementById('sig-pdf-upload-input') as HTMLInputElement;
    await user.upload(pdfInput, await createSamplePdf('agreement.pdf'));

    await waitFor(() => {
      expect(screen.getByTestId('sig-placement-stage')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Export Signed PDF' }));
    expect(await screen.findByTestId('sig-output-summary')).toHaveTextContent(
      'agreement-signed.pdf • 1 page(s)',
    );

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('sig-output-summary')).not.toBeInTheDocument();
  });
});
