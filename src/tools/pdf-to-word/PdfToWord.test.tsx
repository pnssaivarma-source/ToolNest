import { PDFDocument } from 'pdf-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as pdfToWordLogic from './pdfToWordLogic';
import { PdfToWord } from './PdfToWord';

async function createSamplePdf(name: string, pages: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([300, 400]);
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('PdfToWord component', () => {
  it('validates empty upload and corrupted PDF files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PdfToWord />);

    await user.click(screen.getByRole('button', { name: 'Convert PDF to DOCX' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload a valid PDF document first.',
    );

    const input = document.getElementById('pdf-to-word-input') as HTMLInputElement;
    await user.upload(input, new File(['bad'], 'bad.pdf', { type: 'application/pdf' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('missing %PDF- signature');
  });

  it('converts text PDFs with preview and offers OCR fallback for scanned PDFs', async () => {
    const user = userEvent.setup();
    const extractSpy = vi.spyOn(pdfToWordLogic, 'extractPdfToWordStructure');
    extractSpy
      .mockResolvedValueOnce({
        blocks: [
          { type: 'heading', level: 1, text: 'Executive Summary' },
          { type: 'paragraph', text: 'Verified Word conversion output.' },
        ],
        pageCount: 1,
        wordCount: 6,
        isLikelyScanned: false,
        hasTables: false,
      })
      .mockResolvedValueOnce({
        blocks: [],
        pageCount: 1,
        wordCount: 0,
        isLikelyScanned: true,
        hasTables: false,
      });

    render(<PdfToWord />);

    const input = document.getElementById('pdf-to-word-input') as HTMLInputElement;
    await user.upload(input, await createSamplePdf('brief.pdf', 1));
    await waitFor(() => {
      expect(screen.getByTestId('p2w-source-meta')).toHaveTextContent('1 page(s)');
    });

    await user.click(screen.getByRole('button', { name: 'Convert PDF to DOCX' }));
    expect(await screen.findByTestId('p2w-output-summary')).toHaveTextContent(
      'brief.docx • 1 page(s) • 6 word(s)',
    );
    expect(screen.getByTestId('p2w-preview')).toHaveTextContent('Executive Summary');

    // Second run simulates scanned PDF -> shows OCR option
    await user.click(screen.getByRole('button', { name: 'Convert PDF to DOCX' }));
    expect(await screen.findByTestId('p2w-scanned-notice')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('p2w-scanned-notice')).not.toBeInTheDocument();
  });
});
