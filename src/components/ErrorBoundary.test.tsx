import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('catches rendering errors cleanly and recovers on Try Again or route change', async () => {
    const user = userEvent.setup();
    let explode = true;

    function DynamicChild() {
      if (explode) {
        throw new Error('Simulated tool failure');
      }
      return <div>Tool loaded cleanly</div>;
    }

    function Wrapper({ resetKey }: { resetKey: string }) {
      return (
        <MemoryRouter>
          <ErrorBoundary resetKey={resetKey}>
            <DynamicChild />
          </ErrorBoundary>
        </MemoryRouter>
      );
    }

    const { rerender } = render(<Wrapper resetKey="/broken" />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong while loading this tool',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Simulated tool failure');

    explode = false;
    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(screen.getByText('Tool loaded cleanly')).toBeInTheDocument();

    explode = true;
    rerender(<Wrapper resetKey="/broken-again" />);
    expect(screen.getByRole('alert')).toBeInTheDocument();

    explode = false;
    rerender(<Wrapper resetKey="/recovered-route" />);
    expect(screen.getByText('Tool loaded cleanly')).toBeInTheDocument();
  });
});
