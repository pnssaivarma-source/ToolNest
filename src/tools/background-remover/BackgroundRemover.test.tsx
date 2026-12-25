import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as imageLogic from '../image-converter/imageLogic';
import * as bgLogic from './bgRemoverLogic';
import { BackgroundRemover } from './BackgroundRemover';

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('BackgroundRemover component', () => {
  it('validates empty upload and corrupted image files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<BackgroundRemover />);

    await user.click(screen.getByRole('button', { name: 'Remove Background' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload a PNG, JPEG, or WebP image first.',
    );

    const input = document.getElementById('bg-remover-input') as HTMLInputElement;
    await user.upload(input, new File(['bad'], 'corrupt.png', { type: 'image/png' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unsupported or corrupted image file',
    );
  });

  it('handles segmentation failure gracefully and composes result on success', async () => {
    const user = userEvent.setup();
    vi.spyOn(imageLogic, 'loadImageDimensions').mockResolvedValueOnce({
      width: 200,
      height: 200,
      previewUrl: 'blob:bg-src',
    });

    const segSpy = vi.spyOn(bgLogic, 'runBackgroundSegmentation');
    segSpy.mockRejectedValueOnce(new Error('Segmentation model service returned HTTP 503.'));

    const dummyCanvas = document.createElement('canvas');
    dummyCanvas.width = 4;
    dummyCanvas.height = 4;
    segSpy.mockResolvedValueOnce({
      originalCanvas: dummyCanvas,
      alphaMask: new Uint8ClampedArray(16).fill(200),
      width: 4,
      height: 4,
    });

    vi.spyOn(bgLogic, 'composeSegmentedPngBlob').mockResolvedValue(
      new Blob(['PNG'], { type: 'image/png' }),
    );

    render(<BackgroundRemover />);

    const input = document.getElementById('bg-remover-input') as HTMLInputElement;
    await user.upload(input, new File([VALID_PNG_BYTES], 'portrait.png', { type: 'image/png' }));

    await waitFor(() => {
      expect(screen.getByTestId('bg-source-meta')).toHaveTextContent('200 × 200 px');
    });

    // Failure case
    await user.click(screen.getByRole('button', { name: 'Remove Background' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 503');

    // Success case + background fill switch + reset
    await user.click(screen.getByRole('button', { name: 'Remove Background' }));
    expect(await screen.findByTestId('bg-output-summary')).toHaveTextContent(
      'portrait-no-bg.png',
    );

    await user.click(screen.getByRole('button', { name: 'White' }));
    expect(bgLogic.composeSegmentedPngBlob).toHaveBeenCalledWith(
      dummyCanvas,
      expect.any(Uint8ClampedArray),
      '#ffffff',
    );

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('bg-output-summary')).not.toBeInTheDocument();
  });
});
