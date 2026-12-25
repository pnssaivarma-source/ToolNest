import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as imageLogic from '../image-converter/imageLogic';
import * as scannerLogic from './scannerLogic';
import { DocumentScanner } from './DocumentScanner';

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('DocumentScanner component', () => {
  it('validates empty submissions and corrupted image files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<DocumentScanner />);

    await user.click(screen.getByRole('button', { name: 'Create Scanned PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload at least one document photograph first.',
    );

    const input = document.getElementById('doc-scanner-input') as HTMLInputElement;
    await user.upload(input, new File(['bad'], 'bad.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unsupported or corrupted image file',
    );
  });

  it('loads multiple pages, switches filters, reorders, exports PDF, and resets', async () => {
    const user = userEvent.setup();
    vi.spyOn(imageLogic, 'loadImageDimensions').mockResolvedValue({
      width: 600,
      height: 800,
      previewUrl: 'blob:scan-src',
    });
    vi.spyOn(scannerLogic, 'detectInitialQuadForUrl').mockResolvedValue({
      quad: scannerLogic.DEFAULT_FULL_QUAD,
      detected: true,
      width: 600,
      height: 800,
    });
    vi.spyOn(scannerLogic, 'processScannedDocumentCanvas').mockResolvedValue({
      blob: new Blob(['JPG'], { type: 'image/jpeg' }),
      width: 550,
      height: 750,
    });
    vi.spyOn(scannerLogic, 'exportScannedPagesToPdf').mockResolvedValue({
      blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
      filename: 'doc1-scanned.pdf',
      pageCount: 2,
    });

    render(<DocumentScanner />);

    const input = document.getElementById('doc-scanner-input') as HTMLInputElement;
    await user.upload(input, [
      new File([VALID_PNG_BYTES], 'doc1.png', { type: 'image/png' }),
      new File([VALID_PNG_BYTES], 'doc2.png', { type: 'image/png' }),
    ]);

    await waitFor(() => {
      expect(screen.getByTestId('scanner-page-count')).toHaveTextContent('2');
    });

    await user.click(screen.getByRole('button', { name: 'B&W Scan' }));
    await user.click(screen.getByRole('button', { name: 'Move page 2 earlier' }));

    await user.click(screen.getByRole('button', { name: 'Create Scanned PDF' }));
    expect(await screen.findByTestId('scanner-output-summary')).toHaveTextContent(
      'doc1-scanned.pdf • 2 page(s)',
    );

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('scanner-output-summary')).not.toBeInTheDocument();
  });
});
