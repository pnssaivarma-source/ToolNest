import { Document, Packer, Paragraph, TextRun } from 'docx';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { WordToPdf } from './WordToPdf';

async function makeDocxFile(name: string): Promise<File> {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [new TextRun({ text: 'Hello Word to PDF', bold: true })],
          }),
        ],
      },
    ],
  });
  const buf = await Packer.toBuffer(doc);
  return new File([new Uint8Array(buf)], name, {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

describe('WordToPdf component', () => {
  it('validates empty submissions and rejects corrupted/legacy files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<WordToPdf />);

    await user.click(screen.getByRole('button', { name: 'Convert Word to PDF' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please upload a valid .docx Word document first.',
    );

    const input = document.getElementById('word-to-pdf-input') as HTMLInputElement;
    await user.upload(input, new File(['bad'], 'bad.docx'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'missing ZIP/OOXML signature',
    );
  });

  it('parses a real DOCX, converts it to PDF, and resets cleanly', async () => {
    const user = userEvent.setup();
    render(<WordToPdf />);

    const input = document.getElementById('word-to-pdf-input') as HTMLInputElement;
    await user.upload(input, await makeDocxFile('handout.docx'));

    await waitFor(
      () => {
        expect(screen.getByTestId('w2p-source-meta')).toHaveTextContent('1 content block(s)');
      },
      { timeout: 10000 },
    );

    await user.click(screen.getByRole('button', { name: 'Convert Word to PDF' }));
    expect(
      await screen.findByTestId('w2p-output-summary', {}, { timeout: 10000 }),
    ).toHaveTextContent('handout.pdf • 1 page(s)');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByTestId('w2p-output-summary')).not.toBeInTheDocument();
  });
});
