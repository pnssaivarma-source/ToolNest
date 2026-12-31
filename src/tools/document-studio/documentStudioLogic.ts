import type { DocxBlock } from '../../utils/docxExport';
import { roundToPrecision } from '../../utils/numbers';

// ---------- 1. CERTIFICATE GENERATOR ----------

export type CertificateTemplate = 'classic' | 'modern' | 'academic';

export interface CertificateData {
  recipientName: string;
  achievementTitle: string;
  subtitle: string;
  issuerOrganization: string;
  issueDate: string;
  signatoryName: string;
  signatoryRole: string;
  certificateId: string;
  accentHex: string;
  template: CertificateTemplate;
}

export function validateCertificateData(data: CertificateData): string | null {
  if (!data.recipientName.trim()) return 'Recipient Name is required.';
  if (!data.achievementTitle.trim()) return 'Course or Achievement Title is required.';
  if (!data.issuerOrganization.trim()) return 'Issuing Organization is required.';
  return null;
}

function parseHexRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }
  return [0.15, 0.39, 0.92];
}

export async function generateCertificatePdf(data: CertificateData): Promise<Uint8Array> {
  const err = validateCertificateData(data);
  if (err) throw new Error(err);

  const [
    { PDFDocument, rgb },
    { drawPdfUnicodeText, measurePdfTextWidth, preparePdfFontBundle },
  ] = await Promise.all([import('pdf-lib'), import('../../utils/pdfFonts')]);

  const doc = await PDFDocument.create();
  // A4 Landscape: 841.89 x 595.28
  const width = 841.89;
  const height = 595.28;
  const page = doc.addPage([width, height]);
  const [ar, ag, ab] = parseHexRgbTuple(data.accentHex);
  const accent = rgb(ar, ag, ab);

  const combinedText = [
    data.issuerOrganization,
    data.recipientName,
    data.achievementTitle,
    data.subtitle,
    data.signatoryName,
    data.signatoryRole,
    data.issueDate,
    data.certificateId,
  ].join('\n');
  const fonts = await preparePdfFontBundle(doc, combinedText, data.template !== 'modern');

  // Outer & inner decorative borders
  page.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    borderColor: accent,
    borderWidth: data.template === 'modern' ? 6 : 3,
    color: rgb(1, 1, 1),
  });

  if (data.template !== 'modern') {
    page.drawRectangle({
      x: 34,
      y: 34,
      width: width - 68,
      height: height - 68,
      borderColor: rgb(0.75, 0.78, 0.84),
      borderWidth: 1,
    });
  } else {
    page.drawRectangle({
      x: 24,
      y: height - 56,
      width: width - 48,
      height: 32,
      color: accent,
    });
  }

  const centerText = (
    text: string,
    y: number,
    size: number,
    style: 'regular' | 'bold' | 'italic',
    color = rgb(0.08, 0.12, 0.2),
  ) => {
    const styleOpts = { bold: style === 'bold', italic: style === 'italic' };
    const tw = measurePdfTextWidth(fonts, text, size, styleOpts);
    drawPdfUnicodeText(page, fonts, text, {
      x: Math.max(50, (width - tw) / 2),
      y,
      size,
      color,
      ...styleOpts,
    });
  };

  centerText(data.issuerOrganization.toUpperCase(), height - 96, 13, 'bold', accent);
  centerText('CERTIFICATE OF ACHIEVEMENT', height - 144, 30, 'bold');
  centerText('This certificate is proudly presented to', height - 196, 14, 'italic', rgb(0.32, 0.38, 0.48));
  centerText(data.recipientName, height - 254, 36, 'bold', accent);

  // Divider line under recipient
  page.drawLine({
    start: { x: 180, y: height - 270 },
    end: { x: width - 180, y: height - 270 },
    thickness: 1.2,
    color: rgb(0.75, 0.8, 0.88),
  });

  centerText(data.achievementTitle, height - 314, 20, 'bold');
  if (data.subtitle.trim()) {
    centerText(data.subtitle.trim(), height - 346, 13, 'regular', rgb(0.28, 0.34, 0.44));
  }

  // Seal badge bottom center
  page.drawCircle({
    x: width / 2,
    y: 122,
    size: 32,
    borderColor: accent,
    borderWidth: 2,
    color: rgb(0.96, 0.98, 1),
  });
  centerText('VERIFIED', 118, 8.5, 'bold', accent);

  // Left signature block & right date/ID block
  page.drawLine({
    start: { x: 96, y: 120 },
    end: { x: 296, y: 120 },
    thickness: 1,
    color: rgb(0.3, 0.35, 0.45),
  });
  drawPdfUnicodeText(page, fonts, data.signatoryName || 'Authorized Signatory', {
    x: 96,
    y: 102,
    size: 12,
    bold: true,
    color: rgb(0.1, 0.14, 0.22),
  });
  drawPdfUnicodeText(page, fonts, data.signatoryRole || 'Director', {
    x: 96,
    y: 86,
    size: 10,
    color: rgb(0.4, 0.45, 0.54),
  });

  page.drawLine({
    start: { x: width - 296, y: 120 },
    end: { x: width - 96, y: 120 },
    thickness: 1,
    color: rgb(0.3, 0.35, 0.45),
  });
  drawPdfUnicodeText(page, fonts, `Issued: ${data.issueDate || 'Today'}`, {
    x: width - 296,
    y: 102,
    size: 11,
    bold: true,
    color: rgb(0.1, 0.14, 0.22),
  });
  if (data.certificateId.trim()) {
    drawPdfUnicodeText(page, fonts, `ID: ${data.certificateId}`, {
      x: width - 296,
      y: 86,
      size: 10,
      color: rgb(0.4, 0.45, 0.54),
    });
  }

  return doc.save();
}

// ---------- 2. DOCUMENT COMPARISON (LCS LINE DIFF) ----------

export interface DiffLineEntry {
  kind: 'equal' | 'added' | 'removed';
  text: string;
  leftLineNumber: number | null;
  rightLineNumber: number | null;
}

export interface DocumentDiffReport {
  entries: DiffLineEntry[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
  similarityPercent: number;
}

const MAX_DIFF_DP_CELLS = 2_500_000;
const LARGE_DIFF_LOOKAHEAD = 64;

export function computeDocumentDiff(originalText: string, revisedText: string): DocumentDiffReport {
  const linesA = originalText.replace(/\r\n/g, '\n').split('\n');
  const linesB = revisedText.replace(/\r\n/g, '\n').split('\n');

  const n = linesA.length;
  const m = linesB.length;

  let prefixLen = 0;
  while (prefixLen < n && prefixLen < m && linesA[prefixLen] === linesB[prefixLen]) {
    prefixLen++;
  }

  let suffixLen = 0;
  while (
    suffixLen < n - prefixLen &&
    suffixLen < m - prefixLen &&
    linesA[n - 1 - suffixLen] === linesB[m - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  const entries: DiffLineEntry[] = [];
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  for (let p = 0; p < prefixLen; p++) {
    entries.push({
      kind: 'equal',
      text: linesA[p],
      leftLineNumber: p + 1,
      rightLineNumber: p + 1,
    });
    unchangedCount++;
  }

  const midAEnd = n - suffixLen;
  const midBEnd = m - suffixLen;
  const midN = midAEnd - prefixLen;
  const midM = midBEnd - prefixLen;

  if (midN > 0 || midM > 0) {
    if (midN * midM <= MAX_DIFF_DP_CELLS) {
      const dp: Uint32Array[] = Array.from({ length: midN + 1 }, () => new Uint32Array(midM + 1));

      for (let i = midN - 1; i >= 0; i--) {
        for (let j = midM - 1; j >= 0; j--) {
          if (linesA[prefixLen + i] === linesB[prefixLen + j]) {
            dp[i][j] = 1 + dp[i + 1][j + 1];
          } else {
            dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
          }
        }
      }

      let i = 0;
      let j = 0;
      while (i < midN && j < midM) {
        if (linesA[prefixLen + i] === linesB[prefixLen + j]) {
          entries.push({
            kind: 'equal',
            text: linesA[prefixLen + i],
            leftLineNumber: prefixLen + i + 1,
            rightLineNumber: prefixLen + j + 1,
          });
          unchangedCount++;
          i++;
          j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          entries.push({
            kind: 'removed',
            text: linesA[prefixLen + i],
            leftLineNumber: prefixLen + i + 1,
            rightLineNumber: null,
          });
          removedCount++;
          i++;
        } else {
          entries.push({
            kind: 'added',
            text: linesB[prefixLen + j],
            leftLineNumber: null,
            rightLineNumber: prefixLen + j + 1,
          });
          addedCount++;
          j++;
        }
      }

      while (i < midN) {
        entries.push({
          kind: 'removed',
          text: linesA[prefixLen + i],
          leftLineNumber: prefixLen + i + 1,
          rightLineNumber: null,
        });
        removedCount++;
        i++;
      }

      while (j < midM) {
        entries.push({
          kind: 'added',
          text: linesB[prefixLen + j],
          leftLineNumber: null,
          rightLineNumber: prefixLen + j + 1,
        });
        addedCount++;
        j++;
      }
    } else {
      // Bounded O(N + M) lookahead diff when middle slice exceeds DP cell budget
      let i = prefixLen;
      let j = prefixLen;
      while (i < midAEnd && j < midBEnd) {
        if (linesA[i] === linesB[j]) {
          entries.push({
            kind: 'equal',
            text: linesA[i],
            leftLineNumber: i + 1,
            rightLineNumber: j + 1,
          });
          unchangedCount++;
          i++;
          j++;
          continue;
        }

        let matchOffsetA = -1;
        let matchOffsetB = -1;
        const maxLookA = Math.min(LARGE_DIFF_LOOKAHEAD, midAEnd - i);
        const maxLookB = Math.min(LARGE_DIFF_LOOKAHEAD, midBEnd - j);

        for (let k = 1; k < Math.max(maxLookA, maxLookB); k++) {
          if (k < maxLookB && linesA[i] === linesB[j + k]) {
            matchOffsetB = k;
            break;
          }
          if (k < maxLookA && linesA[i + k] === linesB[j]) {
            matchOffsetA = k;
            break;
          }
        }

        if (matchOffsetB > 0) {
          for (let k = 0; k < matchOffsetB; k++) {
            entries.push({
              kind: 'added',
              text: linesB[j + k],
              leftLineNumber: null,
              rightLineNumber: j + k + 1,
            });
            addedCount++;
          }
          j += matchOffsetB;
        } else if (matchOffsetA > 0) {
          for (let k = 0; k < matchOffsetA; k++) {
            entries.push({
              kind: 'removed',
              text: linesA[i + k],
              leftLineNumber: i + k + 1,
              rightLineNumber: null,
            });
            removedCount++;
          }
          i += matchOffsetA;
        } else {
          entries.push({
            kind: 'removed',
            text: linesA[i],
            leftLineNumber: i + 1,
            rightLineNumber: null,
          });
          entries.push({
            kind: 'added',
            text: linesB[j],
            leftLineNumber: null,
            rightLineNumber: j + 1,
          });
          removedCount++;
          addedCount++;
          i++;
          j++;
        }
      }

      while (i < midAEnd) {
        entries.push({
          kind: 'removed',
          text: linesA[i],
          leftLineNumber: i + 1,
          rightLineNumber: null,
        });
        removedCount++;
        i++;
      }

      while (j < midBEnd) {
        entries.push({
          kind: 'added',
          text: linesB[j],
          leftLineNumber: null,
          rightLineNumber: j + 1,
        });
        addedCount++;
        j++;
      }
    }
  }

  for (let s = 0; s < suffixLen; s++) {
    const idxA = midAEnd + s;
    const idxB = midBEnd + s;
    entries.push({
      kind: 'equal',
      text: linesA[idxA],
      leftLineNumber: idxA + 1,
      rightLineNumber: idxB + 1,
    });
    unchangedCount++;
  }

  const totalUnique = unchangedCount + addedCount + removedCount;
  const similarityPercent =
    totalUnique === 0 ? 100 : roundToPrecision((unchangedCount / totalUnique) * 100, 1);

  return {
    entries,
    addedCount,
    removedCount,
    unchangedCount,
    similarityPercent,
  };
}

// ---------- 3. MEETING MINUTES MAKER ----------

export interface MeetingActionItem {
  id: string;
  task: string;
  owner: string;
  dueDate: string;
}

export interface MeetingMinutesData {
  title: string;
  dateTime: string;
  location: string;
  facilitator: string;
  attendeesRaw: string;
  agendaNotes: string;
  decisionsRaw: string;
  actionItems: MeetingActionItem[];
}

export function formatMeetingMinutesMarkdown(data: MeetingMinutesData): string {
  const attendees = data.attendeesRaw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const decisions = data.decisionsRaw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const lines: string[] = [
    `# ${data.title.trim() || 'Meeting Minutes'}`,
    '',
    `- **Date & Time:** ${data.dateTime || 'Not specified'}`,
    `- **Location / Link:** ${data.location || 'Not specified'}`,
    `- **Facilitator:** ${data.facilitator || 'Not specified'}`,
    '',
    '## Attendees',
    ...(attendees.length > 0 ? attendees.map((a) => `- ${a}`) : ['- None listed']),
    '',
    '## Agenda & Discussion',
    data.agendaNotes.trim() || 'No notes recorded.',
    '',
    '## Key Decisions',
    ...(decisions.length > 0 ? decisions.map((d) => `- ${d}`) : ['- No formal decisions recorded']),
    '',
    '## Action Items',
  ];

  if (data.actionItems.some((a) => a.task.trim())) {
    lines.push('| Task | Owner | Due Date |');
    lines.push('| --- | --- | --- |');
    for (const item of data.actionItems) {
      if (!item.task.trim()) continue;
      lines.push(`| ${item.task.trim()} | ${item.owner.trim() || 'Unassigned'} | ${item.dueDate.trim() || 'TBD'} |`);
    }
  } else {
    lines.push('- No action items assigned.');
  }

  return lines.join('\n');
}

export async function buildMeetingMinutesDocx(data: MeetingMinutesData): Promise<Blob> {
  const blocks: DocxBlock[] = [
    { type: 'heading', level: 1, text: data.title.trim() || 'Meeting Minutes' },
    {
      type: 'paragraph',
      text: `Date: ${data.dateTime || '—'} | Location: ${data.location || '—'} | Facilitator: ${data.facilitator || '—'}`,
    },
    { type: 'heading', level: 2, text: 'Attendees' },
    { type: 'paragraph', text: data.attendeesRaw.trim() || 'None listed' },
    { type: 'heading', level: 2, text: 'Agenda & Discussion' },
    { type: 'paragraph', text: data.agendaNotes.trim() || 'No notes recorded.' },
    { type: 'heading', level: 2, text: 'Key Decisions' },
    { type: 'paragraph', text: data.decisionsRaw.trim() || 'No decisions recorded.' },
    { type: 'heading', level: 2, text: 'Action Items' },
  ];

  const validActions = data.actionItems.filter((a) => a.task.trim());
  if (validActions.length > 0) {
    blocks.push({
      type: 'table',
      rows: [
        ['Task', 'Owner', 'Due Date'],
        ...validActions.map((a) => [a.task.trim(), a.owner.trim() || 'Unassigned', a.dueDate.trim() || 'TBD']),
      ],
    });
  } else {
    blocks.push({ type: 'paragraph', text: 'No action items assigned.' });
  }

  const { buildDocxBlobFromBlocks } = await import('../../utils/docxExport');
  return buildDocxBlobFromBlocks(blocks);
}

export async function buildMeetingMinutesPdf(data: MeetingMinutesData): Promise<Uint8Array> {
  const [{ PDFDocument, rgb }, { drawPdfUnicodeText, preparePdfFontBundle, wrapPdfUnicodeText }] =
    await Promise.all([import('pdf-lib'), import('../../utils/pdfFonts')]);
  const doc = await PDFDocument.create();
  const combinedText = [
    data.title,
    data.dateTime,
    data.location,
    data.facilitator,
    data.attendeesRaw,
    data.agendaNotes,
    data.decisionsRaw,
    ...data.actionItems.flatMap((a) => [a.task, a.owner, a.dueDate]),
  ].join('\n');
  const fonts = await preparePdfFontBundle(doc, combinedText, false);

  let page = doc.addPage([595.28, 841.89]);
  const margin = 48;
  const maxWidth = 595.28 - margin * 2;
  let y = 792;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = doc.addPage([595.28, 841.89]);
      y = 792;
    }
  };

  const drawWrapped = (text: string, size: number, useBold = false, color = rgb(0.12, 0.16, 0.24)) => {
    const lines = wrapPdfUnicodeText(fonts, text, size, maxWidth, {
      bold: useBold,
      preserveBlankLines: true,
    });
    for (const line of lines) {
      if (!line) {
        y -= size * 0.8;
        continue;
      }
      ensureSpace(size * 1.45);
      drawPdfUnicodeText(page, fonts, line, { x: margin, y, size, bold: useBold, color });
      y -= size * 1.45;
    }
  };

  drawWrapped(data.title.trim() || 'Meeting Minutes', 18, true, rgb(0.08, 0.2, 0.45));
  drawWrapped(`Date & Time: ${data.dateTime || '—'}   |   Location: ${data.location || '—'}`, 10);
  drawWrapped(`Facilitator: ${data.facilitator || '—'}`, 10);
  y -= 8;

  drawWrapped('Attendees', 13, true);
  drawWrapped(data.attendeesRaw.trim() || 'None listed', 10.5);
  y -= 6;

  drawWrapped('Agenda & Discussion', 13, true);
  for (const para of (data.agendaNotes.trim() || 'No notes recorded.').split('\n')) {
    drawWrapped(para, 10.5);
  }
  y -= 6;

  drawWrapped('Key Decisions', 13, true);
  for (const dec of (data.decisionsRaw.trim() || 'None recorded.').split('\n')) {
    drawWrapped(`• ${dec}`, 10.5);
  }
  y -= 6;

  drawWrapped('Action Items', 13, true);
  const validActions = data.actionItems.filter((a) => a.task.trim());
  if (validActions.length === 0) {
    drawWrapped('No action items assigned.', 10.5);
  } else {
    for (const act of validActions) {
      drawWrapped(
        `• ${act.task.trim()} — Owner: ${act.owner.trim() || 'Unassigned'} (Due: ${act.dueDate.trim() || 'TBD'})`,
        10.5,
      );
    }
  }

  return doc.save();
}

// ---------- 4. DOCUMENT STATISTICS ----------

export interface DocumentStatisticsReport {
  words: number;
  charactersWithSpaces: number;
  charactersWithoutSpaces: number;
  sentences: number;
  paragraphs: number;
  readingTimeMinutes: number;
  speakingTimeMinutes: number;
  avgWordLength: number;
  avgWordsPerSentence: number;
  fleschReadingEase: number | null;
  readabilityLabel: string;
  topKeywords: Array<{ word: string; count: number }>;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'they', 'their', 'into',
  'will', 'would', 'could', 'should', 'can', 'about', 'which', 'when', 'there',
]);

function countWordSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (clean.length <= 3) return Math.max(1, clean.length ? 1 : 0);
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function analyzeDocumentStatistics(text: string): DocumentStatisticsReport {
  const normalized = text.replace(/\r\n/g, '\n');
  const charactersWithSpaces = normalized.length;
  const charactersWithoutSpaces = normalized.replace(/\s+/g, '').length;

  const wordMatches = normalized.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];
  const words = wordMatches.length;

  const paragraphs = normalized
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean).length || (normalized.trim() ? 1 : 0);

  const sentenceMatches = normalized
    .split(/[.!?]+(?:\s+|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentences = sentenceMatches.length || (words > 0 ? 1 : 0);

  const totalWordChars = wordMatches.reduce((sum, w) => sum + w.length, 0);
  const avgWordLength = words > 0 ? roundToPrecision(totalWordChars / words, 2) : 0;
  const avgWordsPerSentence = sentences > 0 && words > 0 ? roundToPrecision(words / sentences, 1) : 0;

  const readingTimeMinutes = roundToPrecision(words / 200, 1);
  const speakingTimeMinutes = roundToPrecision(words / 130, 1);

  let fleschReadingEase: number | null = null;
  let readabilityLabel = 'Add sentences to compute readability';
  if (words > 0 && sentences > 0) {
    const syllables = wordMatches.reduce((sum, w) => sum + countWordSyllables(w), 0);
    const score = roundToPrecision(
      206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words),
      1,
    );
    fleschReadingEase = score;
    readabilityLabel =
      score >= 80
        ? 'Very Easy / Conversational'
        : score >= 60
          ? 'Standard / Plain English'
          : score >= 40
            ? 'Academic / Technical'
            : 'Dense / Complex Prose';
  }

  const freq = new Map<string, number>();
  for (const w of wordMatches) {
    const lower = w.toLowerCase();
    if (lower.length < 3 || STOP_WORDS.has(lower)) continue;
    freq.set(lower, (freq.get(lower) ?? 0) + 1);
  }
  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));

  return {
    words,
    charactersWithSpaces,
    charactersWithoutSpaces,
    sentences,
    paragraphs,
    readingTimeMinutes,
    speakingTimeMinutes,
    avgWordLength,
    avgWordsPerSentence,
    fleschReadingEase,
    readabilityLabel,
    topKeywords,
  };
}
