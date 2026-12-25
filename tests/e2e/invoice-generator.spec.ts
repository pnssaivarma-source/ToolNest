import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { expect, test } from '@playwright/test';

const PNG_2X2_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGO4o6Z2R02NAUIBACNGBKHo5yw4AAAAAElFTkSuQmCC';

test.describe('Invoice Generator E2E', () => {
  test('validates fields, computes decimals/discount/tax/currencies, embeds logo, and exports verified PDF', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=invoice-generator');
    await expect(
      page.getByRole('heading', { name: 'Invoice Generator', exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Generate Invoice PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('Business Name is required');

    // Upload logo & enter invoice with decimal qty/price, zero-value item, GST tax & INR currency
    await page.locator('#inv-logo-input').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(PNG_2X2_BASE64, 'base64'),
    });

    await page.getByLabel('Business Name *').fill('Northwind Consultancy');
    await page.getByLabel('Customer Name *').fill('Acme Global Ltd');
    await page.getByLabel('Invoice Number *').fill('INV-8890');
    await page.getByLabel('Currency').selectOption('INR');
    await page.getByLabel('Tax Label (VAT / GST / Sales Tax)').fill('GST');
    await page.getByLabel('Tax Rate (%)').fill('18');
    await page.getByLabel('Discount Value').fill('10');

    await page.locator('#inv-item-desc-0').fill('Architecture Audit');
    await page.locator('#inv-item-qty-0').fill('2.5');
    await page.locator('#inv-item-price-0').fill('1000');

    await page.getByRole('button', { name: 'Add Item' }).click();
    await page.locator('#inv-item-desc-1').fill('Zero-cost onboarding');
    await page.locator('#inv-item-qty-1').fill('1');
    await page.locator('#inv-item-price-1').fill('0');

    // Subtotal = 2500; 10% discount = 250 -> 2250; 18% GST = 405 -> Grand total = 2655
    await expect(page.getByTestId('inv-subtotal')).toContainText('2,500.00');
    await expect(page.getByTestId('inv-discount')).toContainText('250.00');
    await expect(page.getByTestId('inv-tax')).toContainText('405.00');
    await expect(page.getByTestId('inv-grand-total')).toContainText('2,655.00');

    await page.getByRole('button', { name: 'Generate Invoice PDF' }).click();
    await expect(page.getByTestId('inv-output-summary')).toContainText(
      'inv-8890.pdf • 1 page(s)',
    );

    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Invoice PDF' }).click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('inv-8890.pdf');
    const path = await dl.path();
    expect(path).toBeTruthy();
    if (path) {
      const bytes = await readFile(path);
      const parsed = await PDFDocument.load(bytes);
      expect(parsed.getPageCount()).toBe(1);
    }

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
