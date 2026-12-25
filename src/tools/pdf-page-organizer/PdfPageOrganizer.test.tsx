import { PDFDocument } from 'pdf-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PdfPageOrganizer } from './PdfPageOrganizer';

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
    renderPdfPage: vi.fn(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 180;
      canvas.height = 240;
      return { canvas, width: 180, height: 240 };
    }),
    canvasToImageBlob: vi.fn(async () => new Blob(['THUMB'], { type: 'image/jpeg' })),
  };
});

async function createSamplePdf(name: string, pages: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([200 + i * 50, 300]);
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('PdfPageOrganizer component', () => {
  it('validates empty export and corrupted PDF files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PdfPageOrganizer />);

    await user.click(screen.getByRole('button', { name: 'Export Modified PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload a valid PDF file first.',
    );

    const input = document.getElementById('pdf-organizer-input') as HTMLInputElement;
    const bad = new File(['bad'], 'corrupted.pdf', { type: 'application/pdf' });
    await user.upload(input, bad);
    expect(await screen.findByRole('alert')).toHaveTextContent('missing %PDF- signature');
  });

  it('rotates, reorders, confirms deletion, previews final order, and exports modified PDF', async () => {
    const user = userEvent.setup();
    render(<PdfPageOrganizer />);

    const input = document.getElementById('pdf-organizer-input') as HTMLInputElement;
    await user.upload(input, await createSamplePdf('manual.pdf', 3));

    await waitFor(() => {
      expect(screen.getByTestId('organizer-source-meta')).toHaveTextContent('3 of 3 page(s) remaining');
    });

    // Rotate page 1 right 90°
    await user.click(screen.getByRole('button', { name: 'Rotate page 1 right' }));
    expect(screen.getByTestId('rotation-badge-1')).toHaveTextContent('90°');

    // Move page 3 earlier twice -> P3 becomes first
    await user.click(screen.getByRole('button', { name: 'Move page 3 earlier' }));
    await user.click(screen.getByRole('button', { name: 'Move page 3 earlier' }));
    expect(screen.getByTestId('organizer-order-summary')).toHaveTextContent('P3 → P1 (90°) → P2');

    // Select page 2 and delete with confirmation
    await user.click(screen.getByRole('checkbox', { name: 'Select original page 2' }));
    await user.click(screen.getByRole('button', { name: 'Delete Selected (1)' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Delete 1 selected page(s)? 2 page(s) will remain.');

    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));
    expect(screen.getByTestId('organizer-source-meta')).toHaveTextContent('2 of 3 page(s) remaining');

    // Preview final order
    await user.click(screen.getByRole('button', { name: 'Preview Final Order' }));
    expect(screen.getByTestId('final-order-preview')).toHaveTextContent('2 page(s) in export sequence');

    // Export modified PDF
    await user.click(screen.getByRole('button', { name: 'Export Modified PDF' }));
    expect(await screen.findByTestId('organizer-output-summary')).toHaveTextContent(
      'manual-organized.pdf • 2 page(s)',
    );

    // Reset
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('organizer-output-summary')).not.toBeInTheDocument();
  });
});
