import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MorphButton, MorphDownloadButton } from './MorphButton';
import { useMorphStatus } from './useMorphStatus';

function HookHarness(props: {
  isProcessing: boolean;
  hasResult?: boolean;
  error?: string | null;
}) {
  const state = useMorphStatus({ ...props, autoResetMs: 5000 });
  return (
    <MorphButton
      idleLabel="Compress Image"
      loadingLabel="Compressing"
      successLabel="Compressed"
      errorLabel="Check File"
      state={state}
    />
  );
}

describe('MorphButton & useMorphStatus', () => {
  it('locks clicks while loading and preserves accessible label across success/error states', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    const { rerender } = render(
      <MorphButton
        idleLabel="Compress Image"
        loadingLabel="Compressing"
        successLabel="Done"
        errorLabel="Failed"
        state="idle"
        onClick={handleClick}
      />,
    );

    const idleBtn = screen.getByRole('button', { name: 'Compress Image' });
    expect(idleBtn).toHaveAttribute('data-state', 'idle');
    await user.click(idleBtn);
    expect(handleClick).toHaveBeenCalledTimes(1);

    rerender(
      <MorphButton
        idleLabel="Compress Image"
        loadingLabel="Compressing"
        successLabel="Done"
        errorLabel="Failed"
        state="loading"
        onClick={handleClick}
      />,
    );

    const loadingBtn = screen.getByRole('button', { name: 'Compress Image' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('data-state', 'loading');
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
    await user.click(loadingBtn);
    expect(handleClick).toHaveBeenCalledTimes(1);

    rerender(
      <MorphButton
        idleLabel="Compress Image"
        loadingLabel="Compressing"
        successLabel="Done"
        errorLabel="Failed"
        state="success"
        onClick={handleClick}
      />,
    );

    const successBtn = screen.getByRole('button', { name: 'Compress Image' });
    expect(successBtn).toHaveAttribute('data-state', 'success');
    expect(successBtn).toHaveTextContent('Done');

    rerender(
      <MorphButton
        idleLabel="Compress Image"
        loadingLabel="Compressing"
        successLabel="Done"
        errorLabel="Failed"
        state="error"
        onClick={handleClick}
      />,
    );

    const errorBtn = screen.getByRole('button', { name: 'Compress Image' });
    expect(errorBtn).toHaveAttribute('data-state', 'error');
    expect(errorBtn).toHaveTextContent('Failed');
  });

  it('derives authentic loading, success, and error transitions from real processing state', () => {
    const { rerender } = render(<HookHarness isProcessing={false} hasResult={false} error={null} />);
    expect(screen.getByRole('button', { name: 'Compress Image' })).toHaveAttribute('data-state', 'idle');

    rerender(<HookHarness isProcessing={true} hasResult={false} error={null} />);
    expect(screen.getByRole('button', { name: 'Compress Image' })).toHaveAttribute('data-state', 'loading');

    rerender(<HookHarness isProcessing={false} hasResult={true} error={null} />);
    expect(screen.getByRole('button', { name: 'Compress Image' })).toHaveAttribute('data-state', 'success');

    rerender(<HookHarness isProcessing={false} hasResult={false} error="Invalid file" />);
    expect(screen.getByRole('button', { name: 'Compress Image' })).toHaveAttribute('data-state', 'error');
  });

  it('transitions MorphDownloadButton to success state when triggered', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();

    render(<MorphDownloadButton label="Download Image" downloadedLabel="Downloaded" onDownload={onDownload} />);

    const btn = screen.getByRole('button', { name: 'Download Image' });
    await user.click(btn);
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Download Image' })).toHaveAttribute('data-state', 'success');
    expect(screen.getByRole('button', { name: 'Download Image' })).toHaveTextContent('Downloaded');
  });
});
