type DocxModule = typeof import('docx');
let docxPromise: Promise<DocxModule> | null = null;
function getDocx(): Promise<DocxModule> {
  if (!docxPromise) {
    docxPromise = import('docx');
  }
  return docxPromise;
}

export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export type DocxBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string; bold?: boolean; italic?: boolean }
  | { type: 'table'; rows: string[][] }
  | { type: 'pageBreak' };

export async function buildDocxBlobFromBlocks(
  blocks: DocxBlock[],
  title = 'ToolSpear Document',
): Promise<Blob> {
  const {
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    PageBreak,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await getDocx();

  const headingLevelFor = (level: 1 | 2 | 3) => {
    if (level === 1) return HeadingLevel.HEADING_1;
    if (level === 2) return HeadingLevel.HEADING_2;
    return HeadingLevel.HEADING_3;
  };

  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];

  for (const block of blocks) {
    if (block.type === 'heading') {
      children.push(
        new Paragraph({
          heading: headingLevelFor(block.level),
          spacing: { before: 200, after: 100 },
          children: [new TextRun({ text: block.text, bold: true })],
        }),
      );
    } else if (block.type === 'paragraph') {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: block.text,
              bold: block.bold,
              italics: block.italic,
            }),
          ],
        }),
      );
    } else if (block.type === 'table') {
      if (block.rows.length === 0) continue;
      const colCount = Math.max(...block.rows.map((r) => r.length), 1);
      const colWidthPct = Math.floor(100 / colCount);

      const tableRows = block.rows.map(
        (row, rowIdx) =>
          new TableRow({
            children: Array.from({ length: colCount }, (_, colIdx) => {
              const cellText = row[colIdx] ?? '';
              return new TableCell({
                width: { size: colWidthPct, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                  left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                  right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: cellText,
                        bold: rowIdx === 0,
                      }),
                    ],
                  }),
                ],
              });
            }),
          }),
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: tableRows,
        }),
      );
      children.push(new Paragraph({ text: '' }));
    } else if (block.type === 'pageBreak') {
      children.push(
        new Paragraph({
          children: [new PageBreak()],
        }),
      );
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({ text: '' }));
  }

  const doc = new Document({
    title,
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  if (blob.type === DOCX_MIME_TYPE) {
    return blob;
  }
  return new Blob([blob], { type: DOCX_MIME_TYPE });
}

export async function buildDocxBlobFromPlainText(
  text: string,
  title = 'Extracted Text',
): Promise<Blob> {
  const normalized = text.replace(/\r\n/g, '\n');
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const blocks: DocxBlock[] = [];
  for (const para of paragraphs) {
    const lines = para.split('\n');
    blocks.push({
      type: 'paragraph',
      text: lines.join(' '),
    });
  }

  return buildDocxBlobFromBlocks(blocks, title);
}
