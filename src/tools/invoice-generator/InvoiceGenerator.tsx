import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob } from '../../utils/download';
import { assertSafeCanvasDimensions, releaseCanvasMemory, readBlobAsArrayBuffer } from '../../utils/fileValidation';
import { validateImageFile } from '../image-converter/imageLogic';
import {
  calculateInvoiceTotals,
  calculateLineTotal,
  createDefaultInvoiceData,
  createSampleInvoiceData,
  exportInvoiceToPdf,
  formatCurrencyDisplay,
  getCurrencyConfig,
  SUPPORTED_CURRENCIES,
  validateInvoiceData,
  type DiscountMode,
  type InvoiceData,
  type InvoiceTemplateId,
} from './invoiceLogic';

interface InvoicePdfOutput {
  blob: Blob;
  filename: string;
  pageCount: number;
}

export function InvoiceGenerator() {
  const [data, setData] = useState<InvoiceData>(() => createDefaultInvoiceData(false));
  const [template, setTemplate] = useState<InvoiceTemplateId>('clean-modern');
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [logoPngBytes, setLogoPngBytes] = useState<Uint8Array | null>(null);
  const [output, setOutput] = useState<InvoicePdfOutput | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const invMorphState = useMorphStatus({
    isProcessing: isExporting,
    hasResult: Boolean(output),
    error,
  });
  const logoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const { invoiceDate, dueDate } = createDefaultInvoiceData(true);
    setData((prev) =>
      prev.invoiceDate && prev.dueDate
        ? prev
        : {
            ...prev,
            invoiceDate: prev.invoiceDate || invoiceDate,
            dueDate: prev.dueDate || dueDate,
          },
    );
    return () => {
      if (logoUrlRef.current) {
        URL.revokeObjectURL(logoUrlRef.current);
      }
    };
  }, []);

  function updateField<K extends keyof InvoiceData>(key: K, value: InvoiceData[K]) {
    setData((prev) => ({ ...prev, [key]: value }));
    setOutput(null);
  }

  async function convertImageFileToPngBytes(file: File): Promise<Uint8Array> {
    const tempUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Unable to decode logo image.'));
        el.src = tempUrl;
      });
      assertSafeCanvasDimensions(
        Math.max(1, img.naturalWidth),
        Math.max(1, img.naturalHeight),
        'Invoice logo',
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, img.naturalWidth);
      canvas.height = Math.max(1, img.naturalHeight);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        releaseCanvasMemory(canvas);
        throw new Error('Canvas 2D context unavailable.');
      }
      try {
        ctx.drawImage(img, 0, 0);

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => {
            if (!b) reject(new Error('Failed to encode logo PNG.'));
            else resolve(b);
          }, 'image/png');
        });
        return new Uint8Array(await readBlobAsArrayBuffer(blob));
      } finally {
        releaseCanvasMemory(canvas);
      }
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  }

  async function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    const valid = await validateImageFile(file);
    if (!valid.ok) {
      setError(valid.error);
      return;
    }

    try {
      const pngBytes = await convertImageFileToPngBytes(file);
      const previewUrl = URL.createObjectURL(file);
      if (logoUrlRef.current) {
        URL.revokeObjectURL(logoUrlRef.current);
      }
      logoUrlRef.current = previewUrl;
      setLogoPreviewUrl(previewUrl);
      setLogoPngBytes(pngBytes);
      setOutput(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load logo image.');
    }
  }

  function addItem() {
    updateField('items', [
      ...data.items,
      {
        id: `item-${Date.now()}-${Math.random()}`,
        description: '',
        quantity: 1,
        unitPrice: 0,
      },
    ]);
  }

  async function handleExportPdf() {
    if (isExporting) return;
    setError(null);
    trackToolProcessingStarted();
    const check = validateInvoiceData(data);
    if (!check.ok) {
      setError(check.error);
      trackToolProcessingFailed(check.error);
      return;
    }

    setIsExporting(true);
    try {
      const res = await exportInvoiceToPdf({
        data,
        template,
        logoPngBytes,
      });
      setOutput(res);
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to generate invoice PDF.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsExporting(false);
    }
  }

  function handleReset() {
    if (logoUrlRef.current) {
      URL.revokeObjectURL(logoUrlRef.current);
      logoUrlRef.current = null;
    }
    setLogoPreviewUrl(null);
    setLogoPngBytes(null);
    setData(createDefaultInvoiceData());
    setTemplate('clean-modern');
    setOutput(null);
    setError(null);
    if (logoInputRef.current) logoInputRef.current.value = '';
  }

  const totals = calculateInvoiceTotals(data);
  const currencyDecimals = getCurrencyConfig(data.currency).decimals;

  return (
    <div>
      <div className="section-toolbar no-print">
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ minWidth: '200px' }}>
            <label htmlFor="inv-template-select" className="field-label">
              Invoice Template
            </label>
            <select
              id="inv-template-select"
              className="select"
              value={template}
              onChange={(e) => {
                setTemplate(e.target.value as InvoiceTemplateId);
                setOutput(null);
              }}
            >
              <option value="clean-modern">Clean Modern</option>
              <option value="classic-ledger">Classic Ledger</option>
              <option value="minimal-compact">Minimal Compact</option>
            </select>
          </div>

          <div className="field" style={{ minWidth: '220px' }}>
            <label htmlFor="inv-currency-select" className="field-label">
              Currency
            </label>
            <select
              id="inv-currency-select"
              className="select"
              value={data.currency}
              onChange={(e) => updateField('currency', e.target.value)}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setData(createSampleInvoiceData());
              setOutput(null);
              setError(null);
            }}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Load Sample Invoice</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => window.print()}
          >
            <Printer size={14} aria-hidden="true" />
            <span>Print</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleReset}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="builder-split">
        {/* Left: Invoice Form */}
        <div className="builder-form-col no-print">
          <div className="builder-card">
            <h2 className="builder-card-title">Business &amp; Logo</h2>
            <input
              ref={logoInputRef}
              id="inv-logo-input"
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              onChange={handleLogoChange}
              style={{ display: 'none' }}
            />
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => logoInputRef.current?.click()}
              >
                <Upload size={14} aria-hidden="true" />
                <span>{logoPreviewUrl ? 'Change Logo' : 'Upload Business Logo'}</span>
              </button>
              {logoPreviewUrl && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
                    logoUrlRef.current = null;
                    setLogoPreviewUrl(null);
                    setLogoPngBytes(null);
                  }}
                >
                  Remove Logo
                </button>
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="inv-biz-name" className="field-label">
                  Business Name *
                </label>
                <input
                  id="inv-biz-name"
                  type="text"
                  className="input"
                  placeholder="Your Company LLC"
                  value={data.businessName}
                  onChange={(e) => updateField('businessName', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-biz-email" className="field-label">
                  Business Email
                </label>
                <input
                  id="inv-biz-email"
                  type="email"
                  className="input"
                  placeholder="billing@company.com"
                  value={data.businessEmail}
                  onChange={(e) => updateField('businessEmail', e.target.value)}
                />
              </div>
            </div>
            <div className="field" style={{ marginTop: '10px' }}>
              <label htmlFor="inv-biz-addr" className="field-label">
                Business Address
              </label>
              <textarea
                id="inv-biz-addr"
                className="textarea"
                style={{ minHeight: '60px', fontFamily: 'var(--font-sans)' }}
                value={data.businessAddress}
                onChange={(e) => updateField('businessAddress', e.target.value)}
              />
            </div>
          </div>

          <div className="builder-card">
            <h2 className="builder-card-title">Customer &amp; Invoice Metadata</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="inv-client-name" className="field-label">
                  Customer Name *
                </label>
                <input
                  id="inv-client-name"
                  type="text"
                  className="input"
                  placeholder="Client or Company Name"
                  value={data.clientName}
                  onChange={(e) => updateField('clientName', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-client-email" className="field-label">
                  Customer Email
                </label>
                <input
                  id="inv-client-email"
                  type="email"
                  className="input"
                  placeholder="client@example.com"
                  value={data.clientEmail}
                  onChange={(e) => updateField('clientEmail', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-number" className="field-label">
                  Invoice Number *
                </label>
                <input
                  id="inv-number"
                  type="text"
                  className="input"
                  value={data.invoiceNumber}
                  onChange={(e) => updateField('invoiceNumber', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-date" className="field-label">
                  Invoice Date
                </label>
                <input
                  id="inv-date"
                  type="date"
                  className="input"
                  value={data.invoiceDate}
                  onChange={(e) => updateField('invoiceDate', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-due-date" className="field-label">
                  Due Date
                </label>
                <input
                  id="inv-due-date"
                  type="date"
                  className="input"
                  value={data.dueDate}
                  onChange={(e) => updateField('dueDate', e.target.value)}
                />
              </div>
            </div>
            <div className="field" style={{ marginTop: '10px' }}>
              <label htmlFor="inv-client-addr" className="field-label">
                Customer Address
              </label>
              <textarea
                id="inv-client-addr"
                className="textarea"
                style={{ minHeight: '60px', fontFamily: 'var(--font-sans)' }}
                value={data.clientAddress}
                onChange={(e) => updateField('clientAddress', e.target.value)}
              />
            </div>
          </div>

          <div className="builder-card">
            <div className="section-toolbar" style={{ marginBottom: '10px' }}>
              <h2 className="builder-card-title" style={{ margin: 0 }}>Products &amp; Services</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addItem}>
                <Plus size={14} />
                <span>Add Item</span>
              </button>
            </div>
            {data.items.map((item, idx) => (
              <div key={item.id} className="builder-subitem">
                <div className="form-grid">
                  <div className="field">
                    <label className="field-label" htmlFor={`inv-item-desc-${idx}`}>
                      Description *
                    </label>
                    <input
                      id={`inv-item-desc-${idx}`}
                      type="text"
                      className="input"
                      placeholder="Service or product description"
                      value={item.description}
                      onChange={(e) => {
                        const next = [...data.items];
                        next[idx] = { ...item, description: e.target.value };
                        updateField('items', next);
                      }}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`inv-item-qty-${idx}`}>
                      Quantity
                    </label>
                    <input
                      id={`inv-item-qty-${idx}`}
                      type="number"
                      min={0}
                      step="any"
                      className="input"
                      value={item.quantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const next = [...data.items];
                        next[idx] = { ...item, quantity: Number.isFinite(val) ? val : 0 };
                        updateField('items', next);
                      }}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`inv-item-price-${idx}`}>
                      Unit Price
                    </label>
                    <input
                      id={`inv-item-price-${idx}`}
                      type="number"
                      min={0}
                      step="any"
                      className="input"
                      value={item.unitPrice}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const next = [...data.items];
                        next[idx] = { ...item, unitPrice: Number.isFinite(val) ? val : 0 };
                        updateField('items', next);
                      }}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                  <span className="field-hint">
                    Line Total:{' '}
                    {formatCurrencyDisplay(
                      calculateLineTotal(item.quantity, item.unitPrice, currencyDecimals),
                      data.currency,
                    )}
                  </span>
                  {data.items.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() =>
                        updateField(
                          'items',
                          data.items.filter((x) => x.id !== item.id),
                        )
                      }
                      aria-label={`Remove item ${idx + 1}`}
                    >
                      <Trash2 size={13} />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="builder-card">
            <h2 className="builder-card-title">Tax, Discount &amp; Payment</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="inv-disc-mode" className="field-label">
                  Discount Type
                </label>
                <select
                  id="inv-disc-mode"
                  className="select"
                  value={data.discountMode}
                  onChange={(e) => updateField('discountMode', e.target.value as DiscountMode)}
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="fixed">Fixed Amount ({data.currency})</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="inv-disc-val" className="field-label">
                  Discount Value
                </label>
                <input
                  id="inv-disc-val"
                  type="number"
                  min={0}
                  step="any"
                  className="input"
                  value={data.discountValue}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateField('discountValue', Number.isFinite(val) ? val : 0);
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-tax-label" className="field-label">
                  Tax Label (VAT / GST / Sales Tax)
                </label>
                <input
                  id="inv-tax-label"
                  type="text"
                  className="input"
                  value={data.taxLabel}
                  onChange={(e) => updateField('taxLabel', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="inv-tax-rate" className="field-label">
                  Tax Rate (%)
                </label>
                <input
                  id="inv-tax-rate"
                  type="number"
                  min={0}
                  step="any"
                  className="input"
                  value={data.taxRatePercent}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateField('taxRatePercent', Number.isFinite(val) ? val : 0);
                  }}
                />
              </div>
            </div>
            <div className="field" style={{ marginTop: '10px' }}>
              <label htmlFor="inv-payment" className="field-label">
                Payment Details
              </label>
              <textarea
                id="inv-payment"
                className="textarea"
                style={{ minHeight: '60px', fontFamily: 'var(--font-sans)' }}
                placeholder="Bank IBAN, ACH, UPI, or payment instructions..."
                value={data.paymentDetails}
                onChange={(e) => updateField('paymentDetails', e.target.value)}
              />
            </div>
            <div className="field" style={{ marginTop: '10px' }}>
              <label htmlFor="inv-notes" className="field-label">
                Notes &amp; Terms
              </label>
              <textarea
                id="inv-notes"
                className="textarea"
                style={{ minHeight: '60px', fontFamily: 'var(--font-sans)' }}
                value={data.notes}
                onChange={(e) => updateField('notes', e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Right: Live Printable Invoice Preview */}
        <div className="builder-preview-col">
          <div
            className={`paper-preview invoice-template-${template}`}
            data-testid="invoice-live-preview"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', borderBottom: '1px solid #cbd5e1', paddingBottom: '12px' }}>
              <div>
                {logoPreviewUrl && (
                  <img
                    src={logoPreviewUrl}
                    alt="Business logo"
                    style={{ maxHeight: '46px', maxWidth: '140px', marginBottom: '6px', display: 'block' }}
                  />
                )}
                <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>
                  {data.businessName.trim() || 'Your Business Name'}
                </div>
                {data.businessEmail && <div className="paper-meta">{data.businessEmail}</div>}
                {data.businessAddress && (
                  <div className="paper-meta" style={{ whiteSpace: 'pre-line' }}>
                    {data.businessAddress}
                  </div>
                )}
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, fontSize: '1.4rem', letterSpacing: '0.04em' }}>
                  INVOICE
                </div>
                <div className="paper-meta">#{data.invoiceNumber || 'INV-1001'}</div>
                {data.invoiceDate && <div className="paper-meta">Issued: {data.invoiceDate}</div>}
                {data.dueDate && <div className="paper-meta">Due: {data.dueDate}</div>}
              </div>
            </div>

            <div style={{ margin: '14px 0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
                Bill To
              </div>
              <div style={{ fontWeight: 700 }}>
                {data.clientName.trim() || 'Customer Name'}
              </div>
              {data.clientEmail && <div className="paper-meta">{data.clientEmail}</div>}
              {data.clientAddress && (
                <div className="paper-meta" style={{ whiteSpace: 'pre-line' }}>
                  {data.clientAddress}
                </div>
              )}
            </div>

            <table className="preview-table" style={{ marginTop: '12px' }}>
              <tbody>
                <tr>
                  <td>Description</td>
                  <td style={{ textAlign: 'right' }}>Qty</td>
                  <td style={{ textAlign: 'right' }}>Price</td>
                  <td style={{ textAlign: 'right' }}>Total</td>
                </tr>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.description.trim() || '(Item description)'}</td>
                    <td style={{ textAlign: 'right' }}>{item.quantity}</td>
                    <td style={{ textAlign: 'right' }}>
                      {formatCurrencyDisplay(item.unitPrice, data.currency)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {formatCurrencyDisplay(
                        calculateLineTotal(item.quantity, item.unitPrice, currencyDecimals),
                        data.currency,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ marginTop: '14px', marginLeft: 'auto', maxWidth: '260px', fontSize: '0.88rem' }}>
              <div className="inv-total-row">
                <span>Subtotal</span>
                <span data-testid="inv-subtotal">
                  {formatCurrencyDisplay(totals.subtotal, data.currency)}
                </span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="inv-total-row">
                  <span>
                    Discount {data.discountMode === 'percent' ? `(${data.discountValue}%)` : ''}
                  </span>
                  <span data-testid="inv-discount">
                    -{formatCurrencyDisplay(totals.discountAmount, data.currency)}
                  </span>
                </div>
              )}
              {(data.taxRatePercent > 0 || totals.taxAmount > 0) && (
                <div className="inv-total-row">
                  <span>
                    {data.taxLabel || 'Tax'} ({data.taxRatePercent}%)
                  </span>
                  <span data-testid="inv-tax">
                    {formatCurrencyDisplay(totals.taxAmount, data.currency)}
                  </span>
                </div>
              )}
              <div className="inv-total-row inv-grand-total">
                <span>Grand Total</span>
                <span data-testid="inv-grand-total">
                  {formatCurrencyDisplay(totals.grandTotal, data.currency)}
                </span>
              </div>
            </div>

            {data.paymentDetails.trim() && (
              <div style={{ marginTop: '16px', fontSize: '0.82rem' }}>
                <strong>Payment Details:</strong>
                <div style={{ whiteSpace: 'pre-line', color: '#475569' }}>{data.paymentDetails}</div>
              </div>
            )}
            {data.notes.trim() && (
              <div style={{ marginTop: '10px', fontSize: '0.82rem' }}>
                <strong>Notes &amp; Terms:</strong>
                <div style={{ whiteSpace: 'pre-line', color: '#475569' }}>{data.notes}</div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="actions-row no-print">
        <MorphButton
          idleLabel="Generate Invoice PDF"
          loadingLabel="Generating"
          successLabel="Invoice Ready"
          errorLabel="Check Fields"
          state={invMorphState}
          icon={<FileText size={16} aria-hidden="true" />}
          onClick={() => void handleExportPdf()}
        />
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {output && (
        <div className="result-box no-print" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Invoice PDF Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="inv-output-summary">
                {output.filename} • {output.pageCount} page(s)
              </div>
            </div>
            <MorphDownloadButton
              label="Download Invoice PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(output.blob, output.filename)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
