import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Upload,
} from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { NextStepSuggestions } from '../../components/NextStepSuggestions';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import {
  inspectPdfProtection,
  protectPdfWithPassword,
  unlockPdfWithPassword,
  validateProtectPasswords,
  type InspectedPdf,
  type ProtectMode,
} from './pdfProtectLogic';

interface ProtectOutputState {
  blob: Blob;
  filename: string;
  mode: ProtectMode;
  pageCount: number | null;
}

export function PdfProtectTool({ lockedMode }: { lockedMode?: ProtectMode } = {}) {
  const [mode, setMode] = useState<ProtectMode>(lockedMode ?? 'protect');
  const [pdf, setPdf] = useState<InspectedPdf | null>(null);
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPasswords, setShowPasswords] = useState<boolean>(false);
  const [allowPrint, setAllowPrint] = useState<boolean>(true);
  const [allowExtract, setAllowExtract] = useState<boolean>(true);
  const [authorizedConfirm, setAuthorizedConfirm] = useState<boolean>(false);
  const [output, setOutput] = useState<ProtectOutputState | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const protectMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(output),
    error,
  });

  // Never retain passwords across unmount
  useEffect(() => {
    return () => {
      setPassword('');
      setConfirmPassword('');
    };
  }, []);

  function clearPasswords() {
    setPassword('');
    setConfirmPassword('');
  }

  function handleModeChange(nextMode: ProtectMode) {
    if (isProcessing) return;
    setMode(nextMode);
    clearPasswords();
    setAuthorizedConfirm(false);
    setOutput(null);
    setError(null);
  }

  async function ingestPdf(file: File) {
    if (isProcessing) return;
    setError(null);
    setOutput(null);
    clearPasswords();
    setAuthorizedConfirm(false);
    setIsProcessing(true);

    try {
      const res = await inspectPdfProtection(file);
      if (!res.ok) {
        setError(res.error);
        return;
      }

      setPdf(res.pdf);
      // Automatically switch tab to match detected status when unlocked mode switcher is shown
      if (!lockedMode && res.pdf.status === 'encrypted') {
        setMode('unlock');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect uploaded PDF.');
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      await ingestPdf(file);
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      await ingestPdf(file);
    }
  }

  async function handleSubmit() {
    if (isProcessing) return;
    if (!pdf) {
      setError('Please upload a PDF file first.');
      return;
    }

    setError(null);

    if (mode === 'protect') {
      const check = validateProtectPasswords(password, confirmPassword);
      if (!check.ok) {
        setError(check.error);
        return;
      }

      setIsProcessing(true);
      setProgress(10);
      trackToolProcessingStarted();
      try {
        const res = await protectPdfWithPassword(
          pdf,
          password,
          { allowPrint, allowExtract },
          setProgress,
        );
        clearPasswords();
        setOutput({
          blob: res.blob,
          filename: res.filename,
          mode: 'protect',
          pageCount: pdf.pageCount,
        });
        trackToolProcessingSucceeded('pdf');
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Failed to protect PDF file.';
        setError(errMsg);
        setProgress(0);
        trackToolProcessingFailed(errMsg);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // Unlock mode
    if (!authorizedConfirm) {
      setError(
        'Please confirm that you own this document or have authorization to remove its password.',
      );
      return;
    }
    if (password.length === 0) {
      setError('Please enter the PDF password to unlock it.');
      return;
    }

    setIsProcessing(true);
    setProgress(10);
    trackToolProcessingStarted();
    try {
      const res = await unlockPdfWithPassword(pdf, password, setProgress);
      clearPasswords();
      setOutput({
        blob: res.blob,
        filename: res.filename,
        mode: 'unlock',
        pageCount: res.pageCount,
      });
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to unlock PDF file.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReset() {
    if (isProcessing) return;
    setPdf(null);
    clearPasswords();
    setAuthorizedConfirm(false);
    setOutput(null);
    setProgress(0);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div>
      {!lockedMode && (
        <div className="tabs" role="tablist" aria-label="PDF security mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'protect'}
            className={`tab-btn ${mode === 'protect' ? 'active' : ''}`}
            onClick={() => handleModeChange('protect')}
          >
            <Lock size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} aria-hidden="true" />
            Protect PDF (AES-256)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'unlock'}
            className={`tab-btn ${mode === 'unlock' ? 'active' : ''}`}
            onClick={() => handleModeChange('unlock')}
          >
            <Unlock size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} aria-hidden="true" />
            Unlock PDF (Authorized)
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        id="pdf-protect-input"
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div
        role="button"
        tabIndex={0}
        className={`dropzone ${isDragging ? 'dragging' : ''}`}
        onClick={() => !isProcessing && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        aria-label="Upload PDF file to protect or unlock"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop a PDF file here to inspect protection &amp; {mode === 'protect' ? 'encrypt' : 'unlock'}
        </div>
        <div className="field-hint">
          Runs 100% locally in WebAssembly (QPDF). Passwords are never stored, logged, or transmitted.
        </div>
      </div>

      {pdf && (
        <div className="file-list">
          <div className="file-row">
            <div className="file-meta">
              <span className="file-name">{pdf.file.name}</span>
              <span className="file-sub" data-testid="protect-source-meta">
                {pdf.pageCount !== null ? `${pdf.pageCount} page(s) • ` : ''}
                {formatFileSize(pdf.file.size)}
              </span>
            </div>
            <span
              data-testid="protect-status-badge"
              className="tool-card-category"
              style={{
                backgroundColor:
                  pdf.status === 'encrypted' ? 'var(--warning-soft)' : 'var(--success-soft)',
                color: pdf.status === 'encrypted' ? 'var(--warning)' : 'var(--success)',
              }}
            >
              {pdf.status === 'encrypted' ? 'Password-Protected' : 'Unprotected'}
            </span>
          </div>
        </div>
      )}

      <div className="form-grid" style={{ marginTop: '18px', maxWidth: '640px' }}>
        <div className="field">
          <label htmlFor="pdf-protect-password" className="field-label">
            {mode === 'protect' ? 'Set Password' : 'Document Password'}
          </label>
          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              id="pdf-protect-password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              className="input"
              placeholder={mode === 'protect' ? 'Minimum 4 characters' : 'Enter authorized password'}
              value={password}
              disabled={isProcessing}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowPasswords((p) => !p)}
              aria-label={showPasswords ? 'Hide password' : 'Show password'}
            >
              {showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        {mode === 'protect' && (
          <div className="field">
            <label htmlFor="pdf-protect-confirm" className="field-label">
              Confirm Password
            </label>
            <input
              id="pdf-protect-confirm"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              className="input"
              placeholder="Re-enter password"
              value={confirmPassword}
              disabled={isProcessing}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        )}
      </div>

      {mode === 'protect' ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', marginTop: '14px' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={allowPrint}
              disabled={isProcessing}
              onChange={(e) => setAllowPrint(e.target.checked)}
            />
            <span className="field-label">Allow printing</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={allowExtract}
              disabled={isProcessing}
              onChange={(e) => setAllowExtract(e.target.checked)}
            />
            <span className="field-label">Allow copying text &amp; graphics</span>
          </label>
        </div>
      ) : (
        <div style={{ marginTop: '14px' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={authorizedConfirm}
              disabled={isProcessing}
              onChange={(e) => setAuthorizedConfirm(e.target.checked)}
            />
            <span className="field-label">
              I confirm I own this document or have authorization to remove its password protection.
            </span>
          </label>
        </div>
      )}

      <div className="alert" style={{ backgroundColor: 'var(--accent-soft)', border: '1px solid var(--border-strong)', color: 'var(--text-secondary)' }}>
        <AlertTriangle size={18} style={{ color: 'var(--accent-text)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
        <div className="alert-content">
          <strong>Encryption scope:</strong> Uses standard PDF 256-bit AES encryption via QPDF WASM. Forgotten passwords cannot be recovered, and DRM/proprietary certificate encryption is not supported.
        </div>
      </div>

      <div className="actions-row">
        <MorphButton
          idleLabel={mode === 'protect' ? 'Protect PDF' : 'Unlock PDF'}
          loadingLabel="Processing"
          successLabel={mode === 'protect' ? 'Encrypted' : 'Unlocked'}
          errorLabel="Check Inputs"
          state={protectMorphState}
          icon={
            mode === 'protect' ? (
              <Lock size={16} aria-hidden="true" />
            ) : (
              <Unlock size={16} aria-hidden="true" />
            )
          }
          onClick={handleSubmit}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={isProcessing}
        >
          <RotateCcw size={16} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {isProcessing && (
        <div
          className="progress-bar-track"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
        </div>
      )}

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {output && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">
                {output.mode === 'protect' ? 'Protected PDF Ready' : 'Unlocked PDF Ready'}
              </span>
              <div style={{ fontWeight: 700, marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }} data-testid="protect-output-summary">
                <ShieldCheck size={16} style={{ color: 'var(--success)' }} aria-hidden="true" />
                <span>
                  {output.filename} • {output.mode === 'protect' ? 'AES-256 Encrypted' : 'Decrypted'}
                  {output.pageCount !== null ? ` • ${output.pageCount} page(s)` : ''} •{' '}
                  {formatFileSize(output.blob.size)}
                </span>
              </div>
            </div>
            <MorphDownloadButton
              label="Download PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(output.blob, output.filename)}
            />
          </div>
          <NextStepSuggestions
            links={
              output.mode === 'protect'
                ? [{ to: '/pdf-unlock', label: 'Test Unlock Flow' }]
                : [
                    { to: '/pdf-merge', label: 'Merge PDFs' },
                    { to: '/pdf-split', label: 'Split Pages' },
                    { to: '/pdf-compressor', label: 'Compress PDF' },
                  ]
            }
          />
        </div>
      )}
    </div>
  );
}
