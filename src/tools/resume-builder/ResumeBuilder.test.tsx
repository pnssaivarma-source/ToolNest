import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ResumeBuilder } from './ResumeBuilder';

describe('ResumeBuilder component', () => {
  it('validates required personal fields, reorders sections, previews live, and exports PDF', async () => {
    const user = userEvent.setup();
    render(<ResumeBuilder />);

    await user.click(screen.getByRole('button', { name: 'Export Resume PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Full Name is required');

    await user.click(screen.getByRole('button', { name: 'Load Sample Resume' }));
    expect(screen.getByTestId('resume-live-preview')).toHaveTextContent('Jordan Taylor');

    await user.click(screen.getByRole('button', { name: 'Move Education up' }));
    await user.selectOptions(screen.getByLabelText('ATS Resume Template'), 'executive-serif');

    await user.click(screen.getByRole('button', { name: 'Export Resume PDF' }));
    expect(await screen.findByTestId('resume-output-summary')).toHaveTextContent(
      'jordan-taylor-resume.pdf • 1 page(s)',
    );

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('resume-output-summary')).not.toBeInTheDocument();
  });
});
