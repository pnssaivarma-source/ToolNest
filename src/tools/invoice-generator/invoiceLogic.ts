import type { PDFPage } from 'pdf-lib';
import {
  drawPdfUnicodeText,
  measurePdfTextWidth,
  preparePdfFontBundle,
  wrapPdfUnicodeText,
} from '../../utils/pdfFonts';
import { roundToPrecision } from '../../utils/numbers';

export type InvoiceTemplateId = 'clean-modern' | 'classic-ledger' | 'minimal-compact';
export type DiscountMode = 'percent' | 'fixed';

export interface CurrencyConfig {
  code: string;
  label: string;
  locale: string;
  decimals: number;
  pdfPrefix: string;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', label: 'USD ($) — US Dollar', locale: 'en-US', decimals: 2, pdfPrefix: '$' },
  { code: 'EUR', label: 'EUR (€) — Euro', locale: 'en-IE', decimals: 2, pdfPrefix: 'EUR ' },
  { code: 'GBP', label: 'GBP (£) — British Pound', locale: 'en-GB', decimals: 2, pdfPrefix: '£' },
  { code: 'INR', label: 'INR (₹) — Indian Rupee', locale: 'en-IN', decimals: 2, pdfPrefix: 'INR ' },
  { code: 'JPY', label: 'JPY (¥) — Japanese Yen', locale: 'ja-JP', decimals: 0, pdfPrefix: 'JPY ' },
  { code: 'CAD', label: 'CAD (CA$) — Canadian Dollar', locale: 'en-CA', decimals: 2, pdfPrefix: 'CAD ' },
  { code: 'AUD', label: 'AUD (A$) — Australian Dollar', locale: 'en-AU', decimals: 2, pdfPrefix: 'AUD ' },
  { code: 'CHF', label: 'CHF — Swiss Franc', locale: 'de-CH', decimals: 2, pdfPrefix: 'CHF ' },
  { code: 'SGD', label: 'SGD (S$) — Singapore Dollar', locale: 'en-SG', decimals: 2, pdfPrefix: 'SGD ' },
  { code: 'AED', label: 'AED — UAE Dirham', locale: 'en-AE', decimals: 2, pdfPrefix: 'AED ' },
];

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceData {
  businessName: string;
  businessAddress: string;
  businessEmail: string;
  clientName: string;
  clientAddress: string;
  clientEmail: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  discountMode: DiscountMode;
  discountValue: number;
  taxLabel: string;
  taxRatePercent: number;
  paymentDetails: string;
  notes: string;
  items: InvoiceLineItem[];
}

export interface InvoiceTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  grandTotal: number;
}

export function getCurrencyConfig(code: string): CurrencyConfig {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0];
}

export function formatCurrencyDisplay(amount: number, currencyCode: string): string {
  const cfg = getCurrencyConfig(currencyCode);
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.code,
      minimumFractionDigits: cfg.decimals,
      maximumFractionDigits: cfg.decimals,
    }).format(amount);
  } catch {
    return `${cfg.code} ${amount.toFixed(cfg.decimals)}`;
  }
}

export function formatCurrencyForPdf(
  amount: number,
  currencyCode: string,
  useUnicodeSymbol = false,
): string {
  const cfg = getCurrencyConfig(currencyCode);
  const formattedNum = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  }).format(roundToPrecision(amount, cfg.decimals));
  const unicodePrefix =
    currencyCode === 'INR'
      ? '₹'
      : currencyCode === 'EUR'
        ? '€'
        : currencyCode === 'JPY'
          ? '¥'
          : cfg.pdfPrefix;
  const prefix = useUnicodeSymbol ? unicodePrefix : cfg.pdfPrefix;
  return `${prefix}${formattedNum}`;
}

export function calculateLineTotal(quantity: number, unitPrice: number, decimals = 2): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return roundToPrecision(quantity * unitPrice, decimals);
}

export function calculateInvoiceTotals(data: InvoiceData): InvoiceTotals {
  const cfg = getCurrencyConfig(data.currency);
  const dec = cfg.decimals;

  const subtotal = roundToPrecision(
    data.items.reduce(
      (sum, item) => sum + calculateLineTotal(item.quantity, item.unitPrice, dec),
      0,
    ),
    dec,
  );

  let discountAmount = 0;
  if (Number.isFinite(data.discountValue) && data.discountValue > 0) {
    if (data.discountMode === 'percent') {
      const pct = Math.min(100, Math.max(0, data.discountValue));
      discountAmount = roundToPrecision(subtotal * (pct / 100), dec);
    } else {
      discountAmount = roundToPrecision(Math.min(subtotal, Math.max(0, data.discountValue)), dec);
    }
  }

  const taxableAmount = roundToPrecision(Math.max(0, subtotal - discountAmount), dec);
  const taxRate = Number.isFinite(data.taxRatePercent) ? Math.max(0, data.taxRatePercent) : 0;
  const taxAmount = roundToPrecision(taxableAmount * (taxRate / 100), dec);
  const grandTotal = roundToPrecision(taxableAmount + taxAmount, dec);

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    grandTotal,
  };
}

export function validateInvoiceData(
  data: InvoiceData,
): { ok: true } | { ok: false; error: string } {
  if (!data.businessName.trim()) {
    return { ok: false, error: 'Business Name is required.' };
  }
  if (!data.clientName.trim()) {
    return { ok: false, error: 'Customer / Client Name is required.' };
  }
  if (!data.invoiceNumber.trim()) {
    return { ok: false, error: 'Invoice Number is required.' };
  }
  if (data.items.length === 0) {
    return { ok: false, error: 'Please add at least one product or service line item.' };
  }
  for (let i = 0; i < data.items.length; i++) {
    const item = data.items[i];
    if (!item.description.trim()) {
      return { ok: false, error: `Line item ${i + 1} requires a description.` };
    }
    if (!Number.isFinite(item.quantity) || item.quantity < 0) {
      return { ok: false, error: `Line item ${i + 1} quantity cannot be negative.` };
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      return { ok: false, error: `Line item ${i + 1} unit price cannot be negative.` };
    }
  }
  if (!Number.isFinite(data.discountValue) || data.discountValue < 0) {
    return { ok: false, error: 'Discount cannot be negative.' };
  }
  if (data.discountMode === 'percent' && data.discountValue > 100) {
    return { ok: false, error: 'Percentage discount cannot exceed 100%.' };
  }
  if (!Number.isFinite(data.taxRatePercent) || data.taxRatePercent < 0) {
    return { ok: false, error: 'Tax rate cannot be negative.' };
  }
  return { ok: true };
}

export function createDefaultInvoiceData(useCurrentDates = true): InvoiceData {
  const today = useCurrentDates ? new Date().toISOString().slice(0, 10) : '';
  const due = useCurrentDates
    ? new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10)
    : '';
  return {
    businessName: '',
    businessAddress: '',
    businessEmail: '',
    clientName: '',
    clientAddress: '',
    clientEmail: '',
    invoiceNumber: 'INV-1001',
    invoiceDate: today,
    dueDate: due,
    currency: 'USD',
    discountMode: 'percent',
    discountValue: 0,
    taxLabel: 'Tax',
    taxRatePercent: 0,
    paymentDetails: '',
    notes: 'Thank you for your business.',
    items: [
      {
        id: 'item-1',
        description: '',
        quantity: 1,
        unitPrice: 0,
      },
    ],
  };
}

export function createSampleInvoiceData(): InvoiceData {
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);
  return {
    businessName: 'Apex Creative Studio LLC',
    businessAddress: '450 Market Street, Suite 300\nSan Francisco, CA 94105',
    businessEmail: 'billing@apexcreative.example',
    clientName: 'Horizon Retail Corp',
    clientAddress: '210 King Street\nSeattle, WA 98104',
    clientEmail: 'ap@horizonretail.example',
    invoiceNumber: 'INV-2026-042',
    invoiceDate: today,
    dueDate: due,
    currency: 'USD',
    discountMode: 'percent',
    discountValue: 10,
    taxLabel: 'Sales Tax',
    taxRatePercent: 8.5,
    paymentDetails: 'Bank Transfer (ACH) • Account Ending 4812 • Net 14 Days',
    notes: 'Please include the invoice number on your payment reference.',
    items: [
      {
        id: 'item-1',
        description: 'Brand Identity & Design System',
        quantity: 1,
        unitPrice: 1500,
      },
      {
        id: 'item-2',
        description: 'Frontend Consultation (Hours)',
        quantity: 6.5,
        unitPrice: 120,
      },
    ],
  };
}

export async function exportInvoiceToPdf(params: {
  data: InvoiceData;
  template: InvoiceTemplateId;
  logoPngBytes?: Uint8Array | null;
}): Promise<{ blob: Blob; filename: string; pageCount: number; warnings: string[] }> {
  const { data, template, logoPngBytes } = params;
  const check = validateInvoiceData(data);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const { PDFDocument, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const isSerif = template === 'classic-ledger';
  const usesUnicodeCurrency =
    data.currency === 'INR' || data.currency === 'EUR' || data.currency === 'JPY';
  const combinedInputText = [
    data.businessName,
    data.businessAddress,
    data.businessEmail,
    data.clientName,
    data.clientAddress,
    data.clientEmail,
    data.invoiceNumber,
    data.taxLabel,
    data.paymentDetails,
    data.notes,
    usesUnicodeCurrency ? '₹€¥' : '',
    ...data.items.map((it) => it.description),
  ].join('\n');

  const fonts = await preparePdfFontBundle(pdfDoc, combinedInputText, isSerif);
  const useUnicodeCurrency = fonts.isUnicodeEmbedded;

  const accent =
    template === 'clean-modern'
      ? rgb(0.15, 0.39, 0.92)
      : template === 'classic-ledger'
        ? rgb(0.1, 0.14, 0.22)
        : rgb(0.2, 0.25, 0.33);
  const darkText = rgb(0.09, 0.12, 0.18);
  const mutedText = rgb(0.4, 0.45, 0.53);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 46;
  const marginTop = 48;
  const marginBottom = 48;
  const contentWidth = pageWidth - marginX * 2;

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  function ensureSpace(needed: number) {
    if (cursorY - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  }

  // Optional logo + business header
  let headerLeftY = cursorY;
  if (logoPngBytes && logoPngBytes.length > 0) {
    try {
      const embeddedLogo = await pdfDoc.embedPng(logoPngBytes);
      const scale = Math.min(1, 110 / embeddedLogo.width, 46 / embeddedLogo.height);
      const lw = embeddedLogo.width * scale;
      const lh = embeddedLogo.height * scale;
      page.drawImage(embeddedLogo, {
        x: marginX,
        y: headerLeftY - lh,
        width: lw,
        height: lh,
      });
      headerLeftY -= lh + 8;
    } catch {
      // Ignore logo if encoding failed.
    }
  }

  drawPdfUnicodeText(page, fonts, data.businessName.trim(), {
    x: marginX,
    y: headerLeftY - 15,
    size: 15,
    bold: true,
    color: accent,
  });
  headerLeftY -= 20;

  for (const line of [data.businessEmail, ...data.businessAddress.split(/\r?\n/)].filter((l) =>
    l.trim(),
  )) {
    drawPdfUnicodeText(page, fonts, line.trim(), {
      x: marginX,
      y: headerLeftY - 9.5,
      size: 9.5,
      color: mutedText,
    });
    headerLeftY -= 13;
  }

  // Right header: INVOICE + Metadata
  let headerRightY = cursorY;
  const invTitle = 'INVOICE';
  const invTitleW = measurePdfTextWidth(fonts, invTitle, 22, { bold: true });
  drawPdfUnicodeText(page, fonts, invTitle, {
    x: pageWidth - marginX - invTitleW,
    y: headerRightY - 20,
    size: 22,
    bold: true,
    color: accent,
  });
  headerRightY -= 28;

  const metaLines = [
    `Invoice #: ${data.invoiceNumber.trim()}`,
    data.invoiceDate ? `Issue Date: ${data.invoiceDate}` : '',
    data.dueDate ? `Due Date: ${data.dueDate}` : '',
    `Currency: ${data.currency}`,
  ].filter(Boolean);

  for (const mLine of metaLines) {
    const w = measurePdfTextWidth(fonts, mLine, 9.5);
    drawPdfUnicodeText(page, fonts, mLine, {
      x: pageWidth - marginX - w,
      y: headerRightY - 9.5,
      size: 9.5,
      color: darkText,
    });
    headerRightY -= 13.5;
  }

  cursorY = Math.min(headerLeftY, headerRightY) - 14;
  page.drawLine({
    start: { x: marginX, y: cursorY },
    end: { x: pageWidth - marginX, y: cursorY },
    thickness: 1,
    color: rgb(0.84, 0.87, 0.91),
  });
  cursorY -= 18;

  // Bill To block
  drawPdfUnicodeText(page, fonts, 'BILL TO', {
    x: marginX,
    y: cursorY - 9,
    size: 9,
    bold: true,
    color: mutedText,
  });
  cursorY -= 14;
  drawPdfUnicodeText(page, fonts, data.clientName.trim(), {
    x: marginX,
    y: cursorY - 11.5,
    size: 11.5,
    bold: true,
    color: darkText,
  });
  cursorY -= 16;

  for (const line of [data.clientEmail, ...data.clientAddress.split(/\r?\n/)].filter((l) =>
    l.trim(),
  )) {
    drawPdfUnicodeText(page, fonts, line.trim(), {
      x: marginX,
      y: cursorY - 9.5,
      size: 9.5,
      color: mutedText,
    });
    cursorY -= 13;
  }
  cursorY -= 14;

  // Line Items Table
  const colWidths = [contentWidth * 0.5, contentWidth * 0.12, contentWidth * 0.19, contentWidth * 0.19];
  const rowPad = 6;
  const tableFontSize = 9.5;
  const dec = getCurrencyConfig(data.currency).decimals;

  function drawTableHeader() {
    ensureSpace(26);
    const rowH = 24;
    page.drawRectangle({
      x: marginX,
      y: cursorY - rowH,
      width: contentWidth,
      height: rowH,
      color: rgb(0.95, 0.96, 0.98),
      borderColor: rgb(0.82, 0.85, 0.9),
      borderWidth: 0.75,
    });
    const headers = ['Description', 'Qty', 'Unit Price', 'Total'];
    let x = marginX;
    headers.forEach((h, i) => {
      const textX =
        i === 0
          ? x + rowPad
          : x + colWidths[i] - rowPad - measurePdfTextWidth(fonts, h, tableFontSize, { bold: true });
      drawPdfUnicodeText(page, fonts, h, {
        x: textX,
        y: cursorY - 15.5,
        size: tableFontSize,
        bold: true,
        color: darkText,
      });
      x += colWidths[i];
    });
    cursorY -= rowH;
  }

  drawTableHeader();

  for (const item of data.items) {
    const descLines = wrapPdfUnicodeText(
      fonts,
      item.description.trim(),
      tableFontSize,
      colWidths[0] - rowPad * 2,
      { preserveBlankLines: false },
    );
    const rowH = Math.max(22, descLines.length * 13 + rowPad * 2);
    if (cursorY - rowH < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
      drawTableHeader();
    }

    page.drawRectangle({
      x: marginX,
      y: cursorY - rowH,
      width: contentWidth,
      height: rowH,
      borderColor: rgb(0.88, 0.9, 0.94),
      borderWidth: 0.5,
    });

    let ty = cursorY - rowPad - tableFontSize;
    for (const line of descLines) {
      drawPdfUnicodeText(page, fonts, line, {
        x: marginX + rowPad,
        y: ty,
        size: tableFontSize,
        color: darkText,
      });
      ty -= 13;
    }

    const qtyStr = String(item.quantity);
    const unitStr = formatCurrencyForPdf(item.unitPrice, data.currency, useUnicodeCurrency);
    const lineTotStr = formatCurrencyForPdf(
      calculateLineTotal(item.quantity, item.unitPrice, dec),
      data.currency,
      useUnicodeCurrency,
    );

    const rightCols = [qtyStr, unitStr, lineTotStr];
    let cx = marginX + colWidths[0];
    rightCols.forEach((val, idx) => {
      const colW = colWidths[idx + 1];
      const w = measurePdfTextWidth(fonts, val, tableFontSize);
      drawPdfUnicodeText(page, fonts, val, {
        x: cx + colW - rowPad - w,
        y: cursorY - rowPad - tableFontSize,
        size: tableFontSize,
        color: darkText,
      });
      cx += colW;
    });

    cursorY -= rowH;
  }

  cursorY -= 16;

  // Totals summary box (right aligned)
  const totals = calculateInvoiceTotals(data);
  const summaryRows: { label: string; value: string; bold?: boolean }[] = [
    { label: 'Subtotal', value: formatCurrencyForPdf(totals.subtotal, data.currency, useUnicodeCurrency) },
  ];
  if (totals.discountAmount > 0) {
    const discLabel =
      data.discountMode === 'percent' ? `Discount (${data.discountValue}%)` : 'Discount';
    summaryRows.push({
      label: discLabel,
      value: `-${formatCurrencyForPdf(totals.discountAmount, data.currency, useUnicodeCurrency)}`,
    });
  }
  if (data.taxRatePercent > 0 || totals.taxAmount > 0) {
    const tLabel = `${data.taxLabel.trim() || 'Tax'} (${data.taxRatePercent}%)`;
    summaryRows.push({
      label: tLabel,
      value: formatCurrencyForPdf(totals.taxAmount, data.currency, useUnicodeCurrency),
    });
  }
  summaryRows.push({
    label: 'Grand Total',
    value: formatCurrencyForPdf(totals.grandTotal, data.currency, useUnicodeCurrency),
    bold: true,
  });

  ensureSpace(summaryRows.length * 18 + 20);
  const sumX = pageWidth - marginX - 220;
  for (const sRow of summaryRows) {
    const sz = sRow.bold ? 11.5 : 10;

    if (sRow.bold) {
      page.drawLine({
        start: { x: sumX, y: cursorY + 4 },
        end: { x: pageWidth - marginX, y: cursorY + 4 },
        thickness: 1,
        color: accent,
      });
      cursorY -= 6;
    }

    drawPdfUnicodeText(page, fonts, sRow.label, {
      x: sumX,
      y: cursorY - sz,
      size: sz,
      bold: sRow.bold,
      color: sRow.bold ? accent : mutedText,
    });
    const vw = measurePdfTextWidth(fonts, sRow.value, sz, { bold: sRow.bold });
    drawPdfUnicodeText(page, fonts, sRow.value, {
      x: pageWidth - marginX - vw,
      y: cursorY - sz,
      size: sz,
      bold: sRow.bold,
      color: sRow.bold ? accent : darkText,
    });
    cursorY -= sRow.bold ? 22 : 17;
  }

  // Payment details & Notes
  if (data.paymentDetails.trim() || data.notes.trim()) {
    cursorY -= 12;
    if (data.paymentDetails.trim()) {
      ensureSpace(36);
      drawPdfUnicodeText(page, fonts, 'PAYMENT DETAILS', {
        x: marginX,
        y: cursorY - 9,
        size: 9,
        bold: true,
        color: mutedText,
      });
      cursorY -= 14;
      for (const line of wrapPdfUnicodeText(fonts, data.paymentDetails, 9.5, contentWidth, {
        preserveBlankLines: false,
      })) {
        ensureSpace(13);
        drawPdfUnicodeText(page, fonts, line, {
          x: marginX,
          y: cursorY - 9.5,
          size: 9.5,
          color: darkText,
        });
        cursorY -= 13;
      }
      cursorY -= 8;
    }
    if (data.notes.trim()) {
      ensureSpace(36);
      drawPdfUnicodeText(page, fonts, 'NOTES & TERMS', {
        x: marginX,
        y: cursorY - 9,
        size: 9,
        bold: true,
        color: mutedText,
      });
      cursorY -= 14;
      for (const line of wrapPdfUnicodeText(fonts, data.notes, 9.5, contentWidth, {
        preserveBlankLines: false,
      })) {
        ensureSpace(13);
        drawPdfUnicodeText(page, fonts, line, {
          x: marginX,
          y: cursorY - 9.5,
          size: 9.5,
          color: darkText,
        });
        cursorY -= 13;
      }
    }
  }

  const outBytes = await pdfDoc.save();
  const invSlug = data.invoiceNumber
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');

  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    filename: `${invSlug || 'invoice'}.pdf`,
    pageCount: pdfDoc.getPageCount(),
    warnings: fonts.warnings,
  };
}
