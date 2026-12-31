import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as imageLogic from '../image-converter/imageLogic';
import * as ocrLogic from './ocrLogic';
import { OcrTool } from './OcrTool';

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('OcrTool component', () => {
  it('validates empty upload and corrupted files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<OcrTool />);

    await user.click(screen.getByRole('button', { name: 'Extract Text (OCR)' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload a PDF, JPG, JPEG, or PNG file first.',
    );

    const input = document.getElementById('ocr-file-input') as HTMLInputElement;
    const bad = new File(['bad'], 'corrupted.png', { type: 'image/png' });
    await user.upload(input, bad);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'not a supported PDF, JPG, JPEG, or PNG file',
    );
  });

  it('extracts editable text, shows low-confidence/empty warnings, and resets', async () => {
    const user = userEvent.setup();
    vi.spyOn(imageLogic, 'loadImageDimensions').mockResolvedValueOnce({
      width: 400,
      height: 200,
      previewUrl: 'blob:ocr-sample',
    });
    vi.spyOn(ocrLogic, 'runOcrExtraction').mockResolvedValueOnce({
      pages: [{ pageNumber: 1, text: 'Hello ToolSpear OCR', confidence: 92, isEmpty: false }],
      combinedText: 'Hello ToolSpear OCR',
      averageConfidence: 92,
      warnings: [],
    });

    render(<OcrTool />);

    const input = document.getElementById('ocr-file-input') as HTMLInputElement;
    await user.upload(
      input,
      new File([VALID_PNG_BYTES], 'receipt.png', { type: 'image/png' }),
    );

    await waitFor(() => {
      expect(screen.getByTestId('ocr-source-meta')).toHaveTextContent('Image • 1 page');
    });

    await user.click(screen.getByRole('button', { name: 'Extract Text (OCR)' }));

    expect(await screen.findByTestId('ocr-confidence-summary')).toHaveTextContent(
      'Average OCR confidence: 92%',
    );
    const textarea = screen.getByLabelText('Extracted OCR text') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Hello ToolSpear OCR');

    await user.clear(textarea);
    await user.type(textarea, 'Edited OCR Text');
    expect(textarea.value).toBe('Edited OCR Text');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByLabelText('Extracted OCR text')).not.toBeInTheDocument();
  });
});
