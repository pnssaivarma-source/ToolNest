import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as imageLogic from '../image-converter/imageLogic';
import { ImageCropStudio } from './ImageCropStudio';

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('ImageCropStudio component', () => {
  it('validates empty submissions and rejects spoofed/corrupted images', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<ImageCropStudio />);

    await user.click(screen.getByRole('button', { name: 'Apply Crop & Preview' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload a PNG, JPEG, or WebP image first.',
    );

    const input = document.getElementById('crop-studio-file-input') as HTMLInputElement;
    const spoof = new File(['fake-data'], 'bad.png', { type: 'image/png' });
    await user.upload(input, spoof);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unsupported or corrupted image file',
    );
  });

  it('loads valid image, applies aspect presets, rotates dimensions, and resets', async () => {
    const user = userEvent.setup();
    vi.spyOn(imageLogic, 'loadImageDimensions').mockResolvedValueOnce({
      width: 800,
      height: 600,
      previewUrl: 'blob:crop-test',
    });

    render(<ImageCropStudio />);

    const input = document.getElementById('crop-studio-file-input') as HTMLInputElement;
    const validPng = new File([VALID_PNG_BYTES], 'banner.png', { type: 'image/png' });
    await user.upload(input, validPng);

    expect(await screen.findByTestId('crop-source-meta')).toHaveTextContent(
      'Oriented 800 × 600 px',
    );

    // 1:1 preset -> 600x600 centered at x=100, y=0
    await user.click(screen.getByRole('button', { name: '1:1' }));
    expect(screen.getByLabelText('Crop Width (px)')).toHaveValue(600);
    expect(screen.getByLabelText('Crop Height (px)')).toHaveValue(600);
    expect(screen.getByLabelText('Crop X (px)')).toHaveValue(100);

    // Rotate +90° -> oriented becomes 600x800
    await user.click(screen.getByRole('button', { name: 'Rotate Left 90°' }));
    expect(screen.getByTestId('crop-source-meta')).toHaveTextContent(
      'Oriented 600 × 800 px',
    );

    // Reset clears source stage
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('crop-stage')).not.toBeInTheDocument();
  });
});
