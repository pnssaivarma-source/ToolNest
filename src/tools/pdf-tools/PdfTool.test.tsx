import { PDFDocument } from 'pdf-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PdfTool } from './PdfTool';

async function createSamplePdf(name: string, pages: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([200, 200]);
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('PdfTool component', () => {
  it('validates minimum 2 files on merge and merges two valid PDFs cleanly', async () => {
    const user = userEvent.setup();
    render(<PdfTool />);

    await user.click(screen.getByRole('button', { name: 'Merge PDFs' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload at least 2 PDF files to merge.',
    );

    const file1 = await createSamplePdf('one.pdf', 2);
    const file2 = await createSamplePdf('two.pdf', 3);
    const mergeInput = document.getElementById('pdf-merge-input') as HTMLInputElement;
    await user.upload(mergeInput, [file1, file2]);

    await waitFor(() => {
      expect(screen.getByText('1. one.pdf')).toBeInTheDocument();
      expect(screen.getByText('2. two.pdf')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Merge PDFs' }));
    expect(await screen.findByTestId('pdf-output-summary')).toHaveTextContent(
      'toolspear-merged.pdf • 5 page(s)',
    );

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('pdf-output-summary')).not.toBeInTheDocument();
  });

  it('rejects corrupted PDFs and invalid page ranges in Split mode', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PdfTool />);

    await user.click(screen.getByRole('tab', { name: 'Split / Extract Pages' }));
    const splitInput = document.getElementById('pdf-split-input') as HTMLInputElement;

    const fakePdf = new File(['not a pdf'], 'fake.pdf', { type: 'application/pdf' });
    await user.upload(splitInput, fakePdf);
    expect(await screen.findByRole('alert')).toHaveTextContent('missing %PDF- signature');

    const validPdf = await createSamplePdf('report.pdf', 4);
    await user.upload(splitInput, validPdf);
    await waitFor(() => {
      expect(screen.getByTestId('split-source-meta')).toHaveTextContent('4 page(s)');
    });

    const rangeInput = screen.getByLabelText('Pages to Extract');
    await user.clear(rangeInput);
    await user.type(rangeInput, '1-9');
    await user.click(screen.getByRole('button', { name: 'Extract Pages' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Page 9 exceeds total document pages (4).',
    );
  });
});
