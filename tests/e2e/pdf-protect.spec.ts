import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, test } from '@playwright/test';

async function buildPlainPdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p = doc.addPage([400, 400]);
  p.drawText('Confidential Test Document', { x: 40, y: 340, size: 16, font });
  return Buffer.from(await doc.save());
}

test.describe('PDF Protect & Unlock E2E', () => {
  test('protects PDF with AES-256 password, verifies encrypted output, rejects wrong password, and unlocks authorized PDF', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // QPDF WASM writes expected "invalid password" diagnostic to C++ stderr during wrong-password negative check
        if (!text.includes('invalid password')) {
          errors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=pdf-protect-unlock');
    await expect(
      page.getByRole('heading', { name: 'PDF Protect', exact: true }),
    ).toBeVisible();

    const input = page.locator('#pdf-protect-input');
    await input.setInputFiles({
      name: 'bad.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('not-a-pdf'),
    });
    await expect(page.getByRole('alert')).toContainText('missing %PDF- signature');

    await input.setInputFiles({
      name: 'contract.pdf',
      mimeType: 'application/pdf',
      buffer: await buildPlainPdfBuffer(),
    });
    await expect(page.getByTestId('protect-status-badge')).toHaveText('Unprotected');

    await page.getByLabel('Set Password').fill('ToolSpear2026!');
    await page.getByLabel('Confirm Password').fill('ToolSpear2026!');
    await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();

    await expect(page.getByTestId('protect-output-summary')).toContainText(
      'contract-protected.pdf • AES-256 Encrypted',
      { timeout: 20000 },
    );

    const encDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const encDl = await encDlPromise;
    expect(encDl.suggestedFilename()).toBe('contract-protected.pdf');
    const encPath = await encDl.path();
    expect(encPath).toBeTruthy();

    const encryptedBytes = await readFile(encPath!);
    // Confirm pdf-lib rejects loading encrypted PDF without credentials
    await expect(
      PDFDocument.load(encryptedBytes, { ignoreEncryption: false }),
    ).rejects.toThrow();

    // Switch to PDF Unlock operation via Studio navigation
    if (testInfo.project.name === 'chromium-mobile' || testInfo.project.name === 'chromium-tablet') {
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
    }
    await page.locator('.sidebar').getByRole('link', { name: /PDF Unlock/i }).click();
    await expect(page.getByRole('heading', { name: 'PDF Unlock', exact: true })).toBeVisible();

    const unlockInput = page.locator('#pdf-protect-input');
    // Now upload encrypted PDF into Unlock operation
    await unlockInput.setInputFiles({
      name: 'contract-protected.pdf',
      mimeType: 'application/pdf',
      buffer: encryptedBytes,
    });
    await expect(page.getByTestId('protect-status-badge')).toHaveText('Password-Protected');

    await page
      .getByLabel('I confirm I own this document or have authorization to remove its password protection.')
      .check();

    // Wrong password rejected safely
    await page.getByLabel('Document Password').fill('wrong-password');
    await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Incorrect password');

    // Correct password unlocks and produces valid unencrypted PDF
    await page.getByLabel('Document Password').fill('ToolSpear2026!');
    await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
    await expect(page.getByTestId('protect-output-summary')).toContainText(
      'contract-protected-unlocked.pdf • Decrypted • 1 page(s)',
    );

    const unlockDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const unlockDl = await unlockDlPromise;
    const unlockPath = await unlockDl.path();
    expect(unlockPath).toBeTruthy();

    const unlockedBytes = await readFile(unlockPath!);
    const parsedUnlocked = await PDFDocument.load(unlockedBytes, {
      ignoreEncryption: false,
    });
    expect(parsedUnlocked.getPageCount()).toBe(1);

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
