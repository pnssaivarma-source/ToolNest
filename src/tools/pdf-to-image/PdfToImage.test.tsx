import { PDFDocument } from 'pdf-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PdfToImage } from './PdfToImage';

vi.mock('../../utils/pdfRenderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/pdfRenderer')>();
  return {
    ...actual,
    openPdfDocument: vi.fn(async (bytes: Uint8Array) => {
      const pdfDoc = await PDFDocument.load(bytes);
      return {
        doc: {
          numPages: pdfDoc.getPageCount(),
          cleanup: vi.fn(async () => undefined),
        },
        destroy: vi.fn(async () => undefined),
      };
    }),
    renderPdfPage: vi.fn(async (_doc: unknown, _pageNum: number, options?: { scale?: number }) => {
      const scale = options?.scale ?? 1;
      const width = Math.round(200 * scale);
      const height = Math.round(300 * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return { canvas, width, height };
    }),
    canvasToImageBlob: vi.fn(async (_canvas: HTMLCanvasElement, mimeType: 'image/png' | 'image/jpeg') => {
      return new Blob([mimeType === 'image/png' ? 'PNGDATA' : 'JPGDATA'], { type: mimeType });
    }),
  };
});

async function createSamplePdf(name: string, pages: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([200, 300]);
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('PdfToImage component', () => {
  it('validates empty submissions and corrupted PDF files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PdfToImage />);

    await user.click(screen.getByRole('button', { name: 'Convert Selected Pages' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload at least one PDF file first.',
    );

    const input = document.getElementById('pdf-to-image-input') as HTMLInputElement;
    const corrupted = new File(['bad-bytes'], 'broken.pdf', { type: 'application/pdf' });
    await user.upload(input, corrupted);

    expect(await screen.findByRole('alert')).toHaveTextContent('missing %PDF- signature');
  });

  it('uploads PDF, toggles page selections, converts to PNG, and resets', async () => {
    const user = userEvent.setup();
    render(<PdfToImage />);

    const input = document.getElementById('pdf-to-image-input') as HTMLInputElement;
    const sample = await createSamplePdf('deck.pdf', 3);
    await user.upload(input, sample);

    await waitFor(() => {
      expect(screen.getByTestId('p2i-selection-count')).toHaveTextContent('3 of 3 page(s) selected');
    });

    await user.click(screen.getByRole('button', { name: 'Deselect All' }));
    expect(screen.getByTestId('p2i-selection-count')).toHaveTextContent('0 of 3 page(s) selected');

    await user.click(screen.getByRole('button', { name: 'Convert Selected Pages' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please select at least one page to convert.',
    );

    await user.click(screen.getByRole('checkbox', { name: 'Select Page 1' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select Page 3' }));
    expect(screen.getByTestId('p2i-selection-count')).toHaveTextContent('2 of 3 page(s) selected');

    await user.selectOptions(screen.getByLabelText('Resolution (DPI)'), '72');
    await user.click(screen.getByRole('button', { name: 'Convert Selected Pages' }));

    expect(await screen.findByTestId('p2i-output-summary')).toHaveTextContent('2 image(s)');
    expect(screen.getByText('deck-page-01.png')).toBeInTheDocument();
    expect(screen.getByText('deck-page-03.png')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('p2i-output-summary')).not.toBeInTheDocument();
  });
});
