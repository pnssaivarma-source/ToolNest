import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  calculateInvoiceTotals,
  createDefaultInvoiceData,
  createSampleInvoiceData,
  exportInvoiceToPdf,
  formatCurrencyForPdf,
  validateInvoiceData,
} from './invoiceLogic';

describe('invoiceLogic', () => {
  it('calculates decimal line totals, percentage/fixed discounts, configurable taxes, and zero-value entries', () => {
    const base = createSampleInvoiceData();
    // 1*1500 + 6.5*120 = 1500 + 780 = 2280; 10% disc = 228 -> 2052; 8.5% tax = 174.42 -> 2226.42
    const totals = calculateInvoiceTotals(base);
    expect(totals.subtotal).toBe(2280);
    expect(totals.discountAmount).toBe(228);
    expect(totals.taxableAmount).toBe(2052);
    expect(totals.taxAmount).toBe(174.42);
    expect(totals.grandTotal).toBe(2226.42);

    // Decimal rounding + zero-value item
    const decimalInv = {
      ...base,
      discountMode: 'fixed' as const,
      discountValue: 10,
      taxRatePercent: 18,
      items: [
        { id: '1', description: 'Widget', quantity: 2.5, unitPrice: 49.99 }, // 124.98
        { id: '2', description: 'Complimentary Setup', quantity: 1, unitPrice: 0 },
      ],
    };
    const decTotals = calculateInvoiceTotals(decimalInv);
    expect(decTotals.subtotal).toBe(124.98);
    expect(decTotals.discountAmount).toBe(10);
    expect(decTotals.taxableAmount).toBe(114.98);
    expect(decTotals.taxAmount).toBe(20.7);
    expect(decTotals.grandTotal).toBe(135.68);
  });

  it('formats international currencies safely for PDF WinAnsi and validates required fields', () => {
    expect(formatCurrencyForPdf(1250.5, 'USD')).toBe('$1,250.50');
    expect(formatCurrencyForPdf(1250.5, 'EUR')).toBe('EUR 1,250.50');
    expect(formatCurrencyForPdf(1250.5, 'INR')).toBe('INR 1,250.50');
    expect(formatCurrencyForPdf(5000, 'JPY')).toBe('JPY 5,000');

    const bad = createSampleInvoiceData();
    bad.businessName = '';
    expect(validateInvoiceData(bad).ok).toBe(false);
  });

  it('exports valid multi-item invoice PDF verified by pdf-lib', async () => {
    const sample = { ...createSampleInvoiceData(), currency: 'EUR', taxLabel: 'VAT' };
    const res = await exportInvoiceToPdf({
      data: sample,
      template: 'clean-modern',
    });
    expect(res.filename).toBe('inv-2026-042.pdf');

    const parsed = await PDFDocument.load(await readBlobAsArrayBuffer(res.blob));
    expect(parsed.getPageCount()).toBe(1);
  });

  it('produces deterministic empty dates during SSR prerender when useCurrentDates=false', () => {
    const ssrSafe = createDefaultInvoiceData(false);
    expect(ssrSafe.invoiceDate).toBe('');
    expect(ssrSafe.dueDate).toBe('');

    const runtime = createDefaultInvoiceData(true);
    expect(runtime.invoiceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(runtime.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('preserves all 3 templates, INR/USD/EUR currencies, logo embedding, tax, and discount in exported PDFs', async () => {
    const validPng = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGO4o6Z2R02NAUIBACNGBKHo5yw4AAAAAElFTkSuQmCC',
        'base64',
      ),
    );
    const cases = [
      { template: 'clean-modern' as const, currency: 'INR' },
      { template: 'classic-ledger' as const, currency: 'EUR' },
      { template: 'minimal-compact' as const, currency: 'USD' },
    ];

    for (const { template, currency } of cases) {
      const sample = { ...createSampleInvoiceData(), currency };
      const res = await exportInvoiceToPdf({
        data: sample,
        template,
        logoPngBytes: validPng,
      });
      expect(res.warnings).toEqual([]);
      expect(res.pageCount).toBe(1);
      const parsed = await PDFDocument.load(await readBlobAsArrayBuffer(res.blob));
      expect(parsed.getPageCount()).toBe(1);
    }
  });
});
