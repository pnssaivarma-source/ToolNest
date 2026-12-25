import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

describe('Hero document card interactions', () => {
  it('renders PDF, JPG, and DOCX cards as independently focusable and touch-interactive', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    const pdfCard = screen.getByRole('img', { name: 'PDF document illustration' });
    const jpgCard = screen.getByRole('img', { name: 'JPG image illustration' });
    const docxCard = screen.getByRole('img', { name: 'DOCX document illustration' });

    expect(pdfCard).toHaveAttribute('tabindex', '0');
    expect(jpgCard).toHaveAttribute('tabindex', '0');
    expect(docxCard).toHaveAttribute('tabindex', '0');

    // Touching PDF card activates only PDF card
    fireEvent.touchStart(pdfCard);
    expect(pdfCard.className).toContain('hero-file-card--touched');
    expect(jpgCard.className).not.toContain('hero-file-card--touched');
    expect(docxCard.className).not.toContain('hero-file-card--touched');

    // Ending touch restores PDF card
    fireEvent.touchEnd(pdfCard);
    expect(pdfCard.className).not.toContain('hero-file-card--touched');

    // Touching JPG card activates only JPG card
    fireEvent.touchStart(jpgCard);
    expect(jpgCard.className).toContain('hero-file-card--touched');
    expect(pdfCard.className).not.toContain('hero-file-card--touched');
    expect(docxCard.className).not.toContain('hero-file-card--touched');

    fireEvent.touchCancel(jpgCard);
    expect(jpgCard.className).not.toContain('hero-file-card--touched');

    // Touching DOCX card activates only DOCX card
    fireEvent.touchStart(docxCard);
    expect(docxCard.className).toContain('hero-file-card--touched');
    expect(pdfCard.className).not.toContain('hero-file-card--touched');
    expect(jpgCard.className).not.toContain('hero-file-card--touched');

    fireEvent.touchEnd(docxCard);
    expect(docxCard.className).not.toContain('hero-file-card--touched');
  });
});
