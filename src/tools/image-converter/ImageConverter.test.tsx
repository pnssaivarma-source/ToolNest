import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ImageConverter } from './ImageConverter';

describe('ImageConverter component', () => {
  it('shows validation error when clicking convert with no file selected', async () => {
    const user = userEvent.setup();
    render(<ImageConverter />);

    await user.click(screen.getByRole('button', { name: 'Convert & Compress' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please select a valid PNG, JPEG, or WebP image first.',
    );
  });

  it('rejects spoofed/corrupted image files cleanly', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<ImageConverter />);

    const input = document.getElementById('image-file-input') as HTMLInputElement;
    const spoofed = new File(['not really an image'], 'fake.png', { type: 'image/png' });
    await user.upload(input, spoofed);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unsupported or corrupted image file',
    );
  });

  it('loads valid image, converts, revokes object URLs on reset', async () => {
    const user = userEvent.setup();
    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock-url');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL');

    const originalImage = globalThis.Image;
    class MockImage {
      naturalWidth = 100;
      naturalHeight = 50;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', MockImage);

    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({
        fillStyle: '',
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb) => {
        cb(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }));
      });

    try {
      render(<ImageConverter />);
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const validFile = new File([pngBytes], 'test.png', { type: 'image/png' });
      const input = document.getElementById('image-file-input') as HTMLInputElement;
      await user.upload(input, validFile);

      await waitFor(() => {
        expect(screen.getByLabelText('Width (px)')).toHaveValue('100');
        expect(screen.getByLabelText('Height (px)')).toHaveValue('50');
      });

      await user.click(screen.getByRole('button', { name: 'Convert & Compress' }));
      expect(await screen.findByTestId('image-output-summary')).toHaveTextContent('100 × 50 px');

      await user.click(screen.getByRole('button', { name: 'Reset' }));
      expect(revokeObjectURLSpy).toHaveBeenCalled();
      expect(screen.queryByTestId('image-output-summary')).not.toBeInTheDocument();
      cleanup();
    } finally {
      vi.stubGlobal('Image', originalImage);
      createObjectURLSpy.mockRestore();
      revokeObjectURLSpy.mockRestore();
      getContextSpy.mockRestore();
      toBlobSpy.mockRestore();
    }
  });
});
