import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  FileText,
  RotateCcw,
  ScanText,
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
import type { DocxBlock } from '../../utils/docxExport';
import { downloadBlob } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import { OCR_LANGUAGES, runOcrExtraction } from '../ocr-tool/ocrLogic';
import { validateAndLoadPdf, type LoadedPdfFile } from '../pdf-tools/pdfLogic';
import {
  countWordsInBlocks,
  extractPdfToWordStructure,
  generateDocxFromExtraction,
} from './pdfToWordLogic';

interface WordOutputState {
  blob: Blob;
  filename: string;
  blocks: DocxBlock[];
  wordCount: number;
  pageCount: number;
  usedOcr: boolean;
}

export function PdfToWord() {
  const [sourcePdf, setSourcePdf] = useState<LoadedPdfFile | null>(null);
  const [ocrLanguage, setOcrLanguage] = useState<string>('eng');
  const [needsOcrPrompt, setNeedsOcrPrompt] = useState<boolean>(false);
  const [output, setOutput] = useState<WordOutputState | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      ocrAbortRef.current?.abort();
    };
  }, []);
  const p2wMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(output),
    error,
  });

  async function ingestPdf(file: File) {
    if (isProcessing) return;
    setError(null);
    setOutput(null);
    setNeedsOcrPrompt(false);

    const res = await validateAndLoadPdf(file);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    setSourcePdf(res.pdf);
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

  async function handleConvert() {
    if (isProcessing) return;
    if (!sourcePdf) {
      setError('Please upload a valid PDF document first.');
      return;
    }

    setError(null);
    setNeedsOcrPrompt(false);
    setIsProcessing(true);
    setProgress(10);
    setStatusMessage('Extracting text, headings, and tables from PDF...');
    trackToolProcessingStarted();

    try {
      const extraction = await extractPdfToWordStructure(sourcePdf, setProgress);
      if (extraction.isLikelyScanned || extraction.blocks.length === 0) {
        setNeedsOcrPrompt(true);
        setOutput(null);
        setProgress(0);
        trackToolProcessingFailed('validation_error');
        return;
      }

      setStatusMessage('Building DOCX document...');
      const generated = await generateDocxFromExtraction(
        extraction.blocks,
        sourcePdf.file.name,
      );

      setOutput({
        blob: generated.blob,
        filename: generated.filename,
        blocks: extraction.blocks,
        wordCount: extraction.wordCount,
        pageCount: extraction.pageCount,
        usedOcr: false,
      });
      trackToolProcessingSucceeded('docx');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to convert PDF to Word.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      ocrAbortRef.current = null;
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  async function handleConvertViaOcr() {
    if (isProcessing || !sourcePdf) return;

    setError(null);
    setIsProcessing(true);
    setProgress(5);
    setStatusMessage('Running OCR on scanned PDF pages...');
    trackToolProcessingStarted();

    const controller = new AbortController();
    ocrAbortRef.current = controller;

    try {
      const ocrResult = await runOcrExtraction({
        source: {
          kind: 'pdf',
          file: sourcePdf.file,
          pageCount: sourcePdf.pageCount,
          pdf: sourcePdf,
        },
        language: ocrLanguage,
        rotationDeg: 0,
        autoRotate: true,
        enhanceContrast: true,
        signal: controller.signal,
        onStatus: (msg, pct) => {
          setStatusMessage(msg);
          setProgress(pct);
        },
      });

      const blocks: DocxBlock[] = [];
      for (let i = 0; i < ocrResult.pages.length; i++) {
        if (i > 0 && blocks.length > 0) {
          blocks.push({ type: 'pageBreak' });
        }
        const page = ocrResult.pages[i];
        if (!page.isEmpty) {
          const paragraphs = page.text.split(/\n{2,}/);
          for (const para of paragraphs) {
            if (para.trim()) {
              blocks.push({ type: 'paragraph', text: para.trim() });
            }
          }
        }
      }

      if (blocks.length === 0) {
        setError(
          'OCR could not detect readable text on any page of this scanned PDF.',
        );
        return;
      }

      const generated = await generateDocxFromExtraction(
        blocks,
        sourcePdf.file.name,
      );

      setNeedsOcrPrompt(false);
      setOutput({
        blob: generated.blob,
        filename: generated.filename,
        blocks,
        wordCount: countWordsInBlocks(blocks),
        pageCount: sourcePdf.pageCount,
        usedOcr: true,
      });
      trackToolProcessingSucceeded('docx');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to run OCR on scanned PDF.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      ocrAbortRef.current = null;
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  function handleDownload() {
    if (!output) return;
    downloadBlob(output.blob, output.filename);
  }

  function handleReset() {
    if (isProcessing) return;
    setSourcePdf(null);
    setNeedsOcrPrompt(false);
    setOutput(null);
    setProgress(0);
    setStatusMessage('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div>
      <input
        ref={fileInputRef}
        id="pdf-to-word-input"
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
        aria-label="Upload PDF file to convert to Word DOCX"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop a PDF document here to convert to editable DOCX
        </div>
        <div className="field-hint">
          Extracts headings, paragraphs, and simple tables locally (max 50 MB). Offers OCR fallback for scanned PDFs.
        </div>
      </div>

      {sourcePdf && (
        <div className="file-list">
          <div className="file-row">
            <div className="file-meta">
              <span className="file-name">{sourcePdf.file.name}</span>
              <span className="file-sub" data-testid="p2w-source-meta">
                {sourcePdf.pageCount} page(s) • {formatFileSize(sourcePdf.file.size)}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="alert" style={{ backgroundColor: 'var(--accent-soft)', border: '1px solid var(--border-strong)', color: 'var(--text-secondary)' }}>
        <AlertTriangle size={18} style={{ color: 'var(--accent-text)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
        <div className="alert-content">
          <strong>Formatting note:</strong> Converts text-based PDFs into editable Word headings, paragraphs, and tables. Complex multi-column layouts, vector drawings, and custom embedded fonts are simplified for reliable editing.
        </div>
      </div>

      <div className="actions-row">
        <MorphButton
          idleLabel="Convert PDF to DOCX"
          loadingLabel="Converting"
          successLabel="DOCX Ready"
          errorLabel="Check PDF"
          state={p2wMorphState}
          icon={<FileText size={16} aria-hidden="true" />}
          onClick={handleConvert}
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

      {needsOcrPrompt && sourcePdf && (
        <div className="confirm-bar" role="region" aria-label="Scanned PDF OCR option" data-testid="p2w-scanned-notice">
          <div style={{ flex: '1 1 280px' }}>
            <strong>Scanned or image-only PDF detected:</strong> No embedded text was found in &ldquo;{sourcePdf.file.name}&rdquo;. You can run OCR directly to extract text into an editable Word document (loads Tesseract language data from CDN on first use).
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              aria-label="OCR Language for Scanned PDF"
              className="select"
              style={{ width: 'auto' }}
              value={ocrLanguage}
              disabled={isProcessing}
              onChange={(e) => setOcrLanguage(e.target.value)}
            >
              {OCR_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
            <MorphButton
              idleLabel="Run OCR & Convert to Word"
              loadingLabel="Running OCR"
              successLabel="DOCX Ready"
              errorLabel="Check PDF"
              state={p2wMorphState}
              size="sm"
              icon={<ScanText size={14} aria-hidden="true" />}
              onClick={handleConvertViaOcr}
            />
            {isProcessing && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => ocrAbortRef.current?.abort()}
              >
                Cancel OCR
              </button>
            )}
          </div>
        </div>
      )}

      {isProcessing && (
        <div style={{ marginTop: '12px' }}>
          {statusMessage && <div className="field-hint">{statusMessage}</div>}
          <div
            className="progress-bar-track"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {output && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">DOCX Document Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="p2w-output-summary">
                {output.filename} • {output.pageCount} page(s) • {output.wordCount} word(s) •{' '}
                {formatFileSize(output.blob.size)}
                {output.usedOcr ? ' (via OCR)' : ''}
              </div>
            </div>
            <MorphDownloadButton
              label="Download DOCX"
              downloadedLabel="Downloaded"
              onDownload={handleDownload}
            />
          </div>

          <div className="doc-preview-box" data-testid="p2w-preview" style={{ marginTop: '14px' }}>
            {output.blocks.map((block, idx) => {
              if (block.type === 'heading') {
                if (block.level === 1) {
                  return <h2 key={idx} style={{ margin: '10px 0 6px', fontSize: '1.15rem' }}>{block.text}</h2>;
                }
                return <h3 key={idx} style={{ margin: '8px 0 4px', fontSize: '1.02rem' }}>{block.text}</h3>;
              }
              if (block.type === 'paragraph') {
                return <p key={idx} style={{ margin: '0 0 8px' }}>{block.text}</p>;
              }
              if (block.type === 'table') {
                return (
                  <div key={idx} style={{ overflowX: 'auto', margin: '10px 0' }}>
                    <table className="preview-table">
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              return (
                <hr
                  key={idx}
                  style={{ border: 'none', borderTop: '1px dashed var(--border-strong)', margin: '12px 0' }}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
