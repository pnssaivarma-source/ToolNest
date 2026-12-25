import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { inspectPdfProtection, validateProtectPasswords } from './pdfProtectLogic';

describe('pdfProtectLogic', () => {
  it('validates password presence, minimum length, and confirmation matching', () => {
    expect(validateProtectPasswords('', '')).toEqual({
      ok: false,
      error: 'Please enter a password to protect the PDF.',
    });
    expect(validateProtectPasswords('123', '123')).toEqual({
      ok: false,
      error: 'Password must be at least 4 characters long.',
    });
    expect(validateProtectPasswords('secret1', 'secret2')).toEqual({
      ok: false,
      error: 'Passwords do not match. Please re-enter and confirm.',
    });
    expect(validateProtectPasswords('secret1', 'secret1')).toEqual({ ok: true });
  });

  it('inspects valid unprotected PDFs and rejects empty or corrupted PDFs', async () => {
    const empty = await inspectPdfProtection(new File([], 'empty.pdf'));
    expect(empty.ok).toBe(false);

    const corrupt = await inspectPdfProtection(new File(['bad'], 'bad.pdf'));
    expect(corrupt.ok).toBe(false);

    const doc = await PDFDocument.create();
    doc.addPage([300, 400]);
    const bytes = new Uint8Array(await doc.save());
    const valid = await inspectPdfProtection(
      new File([bytes], 'plain.pdf', { type: 'application/pdf' }),
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.pdf.status).toBe('unprotected');
      expect(valid.pdf.pageCount).toBe(1);
    }
  });
});
