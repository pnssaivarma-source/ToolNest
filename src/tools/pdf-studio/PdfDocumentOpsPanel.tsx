import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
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
import { formatFileSize, readBlobAsArrayBuffer, releaseCanvasMemory } from '../../utils/fileValidation';
import { openPdfDocument, renderPdfPage } from '../../utils/pdfRenderer';
import { validateImageFile } from '../image-converter/imageLogic';
import { validateAndLoadPdf, type LoadedPdfFile } from '../pdf-tools/pdfLogic';
import {
  applyPdfPageNumbers,
  applyPdfWatermark,
  buildPdfBooklet,
  buildPdfStudioFilename,
  compressPdfDocument,
  computeBookletSpreads,
  fillPdfFormFields,
  inspectPdfFormFields,
  readPdfMetadata,
  updatePdfMetadata,
  type FlatTextStamp,
  type InspectedFormField,
  type PageNumberFormat,
  type PageNumberPosition,
  type PdfMetadataFields,
} from './pdfStudioLogic';

export type PdfDocumentOpId =
  | 'pdf-compressor'
  | 'pdf-watermark'
  | 'pdf-page-numbers'
  | 'pdf-metadata'
  | 'pdf-booklet'
  | 'pdf-form-filler';

interface PdfDocumentOpsPanelProps {
  operationId: PdfDocumentOpId;
}

export function PdfDocumentOpsPanel({ operationId }: PdfDocumentOpsPanelProps) {
  const [pdf, setPdf] = useState<LoadedPdfFile | null>(null);
  const [previewThumbUrls, setPreviewThumbUrls] = useState<string[]>([]);
  const [finalPreviewUrl, setFinalPreviewUrl] = useState<string | null>(null);
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputFilename, setOutputFilename] = useState('');
  const [outputSummary, setOutputSummary] = useState('');

  // Compressor
  const [compressMode, setCompressMode] = useState<'lossless' | 'resample'>('lossless');
  const [compressDpi, setCompressDpi] = useState(110);
  const [compressQuality, setCompressQuality] = useState(72);

  // Watermark
  const [wmMode, setWmMode] = useState<'text' | 'image'>('text');
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmFontSize, setWmFontSize] = useState(44);
  const [wmColor, setWmColor] = useState('#2563eb');
  const [wmOpacity, setWmOpacity] = useState(0.35);
  const [wmRotation, setWmRotation] = useState(35);
  const [wmPosition, setWmPosition] = useState<'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'>('center');
  const [wmRange, setWmRange] = useState('all');
  const [wmLogoBytes, setWmLogoBytes] = useState<Uint8Array | null>(null);
  const [wmLogoMime, setWmLogoMime] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [wmLogoName, setWmLogoName] = useState('');

  // Page numbers
  const [pnPosition, setPnPosition] = useState<PageNumberPosition>('bottom-center');
  const [pnFormat, setPnFormat] = useState<PageNumberFormat>('page-of');
  const [pnStart, setPnStart] = useState(1);
  const [pnSkipFirst, setPnSkipFirst] = useState(false);
  const [pnFontSize, setPnFontSize] = useState(11);

  // Metadata
  const [meta, setMeta] = useState<PdfMetadataFields>({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
    pageCount: 0,
  });

  // Booklet
  const [bookletSheet, setBookletSheet] = useState<'a4' | 'letter'>('a4');
  const [bookletFoldLine, setBookletFoldLine] = useState(true);

  // Form filler
  const [formFields, setFormFields] = useState<InspectedFormField[]>([]);
  const [flattenForm, setFlattenForm] = useState(false);
  const [flatStamps, setFlatStamps] = useState<FlatTextStamp[]>([]);

  const [isDragging, setIsDragging] = useState(false);
  const [isValidatingFile, setIsValidatingFile] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const pdfDocMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(outputBlob),
    error,
  });

  useEffect(() => {
    setPdf(null);
    setPreviewThumbUrls([]);
    setFormFields([]);
    setFlatStamps([]);
    setOutputBlob(null);
    setOutputFilename('');
    setOutputSummary('');
    setFinalPreviewUrl(null);
    setIsValidatingFile(false);
    setError(null);
    setProgress(null);
    setStatusMessage('');
  }, [operationId]);

  async function renderFirstPagesPreview(bytes: Uint8Array): Promise<string[]> {
    const opened = await openPdfDocument(bytes);
    try {
      const count = Math.min(4, opened.doc.numPages);
      const urls: string[] = [];
      for (let i = 1; i <= count; i++) {
        const rendered = await renderPdfPage(opened.doc, i, { targetWidth: 160, background: '#ffffff' });
        urls.push(rendered.canvas.toDataURL('image/png'));
        releaseCanvasMemory(rendered.canvas);
      }
      return urls;
    } finally {
      await opened.destroy();
    }
  }

  async function ingestPdf(file: File) {
    setError(null);
    setOutputBlob(null);
    setOutputSummary('');
    setFinalPreviewUrl(null);
    setPreviewThumbUrls([]);
    setIsValidatingFile(true);
    setStatusMessage('Validating PDF structure locally...');

    try {
      const valid = await validateAndLoadPdf(file);
      if (!valid.ok) {
        setError(valid.error);
        return;
      }

      if (operationId === 'pdf-metadata') {
        const loadedMeta = await readPdfMetadata(valid.pdf.bytes);
        setMeta(loadedMeta);
      }

      setPdf(valid.pdf);
      if (operationId === 'pdf-form-filler') {
        const inspected = await inspectPdfFormFields(valid.pdf.bytes);
        setFormFields(inspected.fields);
        if (inspected.fields.length === 0) {
          setFlatStamps([
            { id: 'stamp-1', pageNumber: 1, text: '', xPercent: 15, yPercent: 20, fontSize: 12 },
          ]);
        } else {
          setFlatStamps([]);
        }
      }

      // Release validation lock before optional thumbnail rendering so slow preview decoding never blocks action buttons.
      setIsValidatingFile(false);
      setStatusMessage('');

      try {
        const thumbs = await renderFirstPagesPreview(valid.pdf.bytes);
        setPreviewThumbUrls(thumbs);
      } catch {
        setPreviewThumbUrls([]);
      }
    } catch (err) {
      setPdf(null);
      setPreviewThumbUrls([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to inspect the uploaded PDF structure.',
      );
    } finally {
      setIsValidatingFile(false);
      setStatusMessage('');
    }
  }

  async function handleLogoUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const f = files[0];
    try {
      const check = await validateImageFile(f);
      if (!check.ok || (check.info.detectedFormat !== 'image/png' && check.info.detectedFormat !== 'image/jpeg')) {
        setError('Watermark logo must be a valid PNG or JPEG image.');
        return;
      }
      const bytes = new Uint8Array(await readBlobAsArrayBuffer(f));
      setWmLogoBytes(bytes);
      setWmLogoMime(check.info.detectedFormat);
      setWmLogoName(f.name);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read watermark logo file.');
    }
  }

  async function handleRun() {
    if (isProcessing) return;
    setError(null);
    if (!pdf) {
      setError('Please upload a valid PDF document first.');
      return;
    }

    setIsProcessing(true);
    setProgress(operationId === 'pdf-compressor' && compressMode === 'resample' ? 10 : null);
    setStatusMessage(
      operationId === 'pdf-compressor'
        ? 'Compressing PDF locally...'
        : operationId === 'pdf-watermark'
          ? 'Applying watermark to PDF pages...'
          : operationId === 'pdf-page-numbers'
            ? 'Adding page numbers...'
            : operationId === 'pdf-metadata'
              ? 'Updating PDF metadata...'
              : operationId === 'pdf-booklet'
                ? 'Imposing 2-up booklet spreads...'
                : 'Updating PDF form fields...',
    );
    trackToolProcessingStarted();
    try {
      let outBytes: Uint8Array;
      let suffix = 'processed';
      let summary = '';

      if (operationId === 'pdf-compressor') {
        const res = await compressPdfDocument(
          pdf.bytes,
          compressMode,
          compressDpi,
          compressQuality,
          compressMode === 'resample' ? setProgress : undefined,
        );
        outBytes = res.bytes;
        suffix = 'compressed';
        summary = `${formatFileSize(res.originalBytes)} -> ${formatFileSize(res.compressedBytes)} (${res.savingsPercent > 0 ? `${res.savingsPercent}% saved` : 'optimized'}) • ${res.pageCount} page(s)`;
      } else if (operationId === 'pdf-watermark') {
        outBytes = await applyPdfWatermark(pdf.bytes, {
          mode: wmMode,
          text: wmText,
          fontSize: wmFontSize,
          colorHex: wmColor,
          opacity: wmOpacity,
          rotationDeg: wmRotation,
          position: wmPosition,
          pageRangeRaw: wmRange,
          logoBytes: wmLogoBytes ?? undefined,
          logoMime: wmLogoMime,
          logoScalePercent: 25,
        });
        suffix = 'watermarked';
        summary = `Watermark applied cleanly across ${pdf.pageCount} page(s).`;
      } else if (operationId === 'pdf-page-numbers') {
        outBytes = await applyPdfPageNumbers(pdf.bytes, {
          position: pnPosition,
          format: pnFormat,
          startNumber: pnStart,
          skipFirstPage: pnSkipFirst,
          fontSize: pnFontSize,
          marginPt: 26,
        });
        suffix = 'numbered';
        summary = `Page numbers added (${pnFormat}) cleanly.`;
      } else if (operationId === 'pdf-metadata') {
        outBytes = await updatePdfMetadata(pdf.bytes, meta);
        suffix = 'metadata-updated';
        summary = `Metadata updated (${meta.pageCount} page(s)).`;
      } else if (operationId === 'pdf-booklet') {
        const res = await buildPdfBooklet(pdf.bytes, bookletSheet, bookletFoldLine);
        outBytes = res.bytes;
        suffix = 'booklet';
        summary = `Created ${res.spreads.length} saddle-stitch 2-up spread(s) on ${bookletSheet.toUpperCase()} Landscape.`;
      } else {
        if (
          formFields.length === 0 &&
          flatStamps.every((s) => !s.text.trim())
        ) {
          setError('Add at least one text overlay on a page before exporting.');
          setIsProcessing(false);
          setStatusMessage('');
          return;
        }
        outBytes = await fillPdfFormFields(pdf.bytes, formFields, flattenForm, flatStamps);
        suffix = flattenForm ? 'filled-flattened' : 'filled';
        summary =
          formFields.length > 0
            ? `Updated ${formFields.length} AcroForm field(s)${flattenForm ? ' and flattened' : ''}.`
            : `Applied ${flatStamps.filter((s) => s.text.trim()).length} text overlay(s).`;
      }

      setStatusMessage('Rendering output preview...');
      try {
        const finalThumbs = await renderFirstPagesPreview(outBytes);
        setFinalPreviewUrl(finalThumbs[0] ?? null);
      } catch {
        setFinalPreviewUrl(null);
      }

      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const fname = buildPdfStudioFilename(pdf.file.name, suffix);
      setOutputBlob(blob);
      setOutputFilename(fname);
      setOutputSummary(summary);
      setProgress(null);
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'PDF processing failed.';
      setError(errMsg);
      setProgress(null);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  function handleReset() {
    setPdf(null);
    setPreviewThumbUrls([]);
    setFinalPreviewUrl(null);
    setOutputBlob(null);
    setOutputFilename('');
    setOutputSummary('');
    setFormFields([]);
    setFlatStamps([]);
    setMeta({
      title: '',
      author: '',
      subject: '',
      keywords: '',
      creator: '',
      producer: '',
      pageCount: 0,
    });
    setWmLogoBytes(null);
    setWmLogoName('');
    setError(null);
    setProgress(null);
    setStatusMessage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (logoInputRef.current) logoInputRef.current.value = '';
  }

  const bookletSpreads = pdf && operationId === 'pdf-booklet' ? computeBookletSpreads(pdf.pageCount) : [];

  return (
    <div className="tool-section">
      <div
        className={`upload-zone ${isDragging ? 'dragging' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={`Upload PDF for ${operationId}`}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void ingestPdf(f);
        }}
      >
        <Upload size={28} aria-hidden="true" style={{ marginBottom: '8px' }} />
        <div className="upload-title">Click or drop a PDF file (.pdf)</div>
        <div className="upload-hint">100% browser processing (max 50 MB).</div>
        <input
          ref={fileInputRef}
          id={`pdf-studio-input-${operationId}`}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void ingestPdf(f);
          }}
        />
      </div>

      {pdf && (
        <div className="panel-card" style={{ marginTop: '14px' }}>
          <div className="section-toolbar" style={{ marginBottom: 0 }}>
            <div>
              <strong>{pdf.file.name}</strong>
              <div className="field-sub">
                {pdf.pageCount} page(s) • {formatFileSize(pdf.file.size)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OPERATION CONTROLS */}
      <div className="panel-card" style={{ marginTop: '16px' }}>
        {operationId === 'pdf-compressor' && (
          <div className="form-grid-3">
            <div className="field-group">
              <label className="field-label" htmlFor="pdf-compress-mode">
                Compression Mode
              </label>
              <select
                id="pdf-compress-mode"
                className="select-field"
                value={compressMode}
                onChange={(e) => setCompressMode(e.target.value as 'lossless' | 'resample')}
              >
                <option value="lossless">Lossless Stream Optimization (Keep Vectors)</option>
                <option value="resample">Strong Image Resampling (Smallest Scan Size)</option>
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="pdf-compress-dpi">
                Resample DPI ({compressDpi})
              </label>
              <input
                id="pdf-compress-dpi"
                type="number"
                min={72}
                max={200}
                disabled={compressMode === 'lossless'}
                className="input-field"
                value={compressDpi}
                onChange={(e) => setCompressDpi(Number(e.target.value) || 110)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="pdf-compress-quality">
                JPEG Quality ({compressQuality}%)
              </label>
              <input
                id="pdf-compress-quality"
                type="range"
                min={30}
                max={95}
                disabled={compressMode === 'lossless'}
                value={compressQuality}
                onChange={(e) => setCompressQuality(Number(e.target.value))}
              />
            </div>
          </div>
        )}

        {operationId === 'pdf-watermark' && (
          <div>
            <div className="tabs" role="tablist" aria-label="PDF watermark mode">
              <button
                type="button"
                role="tab"
                aria-selected={wmMode === 'text'}
                className={`tab-btn ${wmMode === 'text' ? 'active' : ''}`}
                onClick={() => setWmMode('text')}
              >
                Text Watermark
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={wmMode === 'image'}
                className={`tab-btn ${wmMode === 'image' ? 'active' : ''}`}
                onClick={() => setWmMode('image')}
              >
                Logo Image
              </button>
            </div>

            {wmMode === 'text' ? (
              <div className="form-grid-3">
                <div className="field-group">
                  <label className="field-label" htmlFor="pdf-wm-text">
                    Watermark Text
                  </label>
                  <input
                    id="pdf-wm-text"
                    type="text"
                    className="input-field"
                    value={wmText}
                    onChange={(e) => setWmText(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="pdf-wm-size">
                    Font Size ({wmFontSize}pt)
                  </label>
                  <input
                    id="pdf-wm-size"
                    type="number"
                    min={8}
                    max={160}
                    className="input-field"
                    value={wmFontSize}
                    onChange={(e) => setWmFontSize(Number(e.target.value) || 36)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="pdf-wm-color">
                    Color
                  </label>
                  <input
                    id="pdf-wm-color"
                    type="color"
                    className="input-field"
                    style={{ padding: '4px', height: '40px' }}
                    value={wmColor}
                    onChange={(e) => setWmColor(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => logoInputRef.current?.click()}
                >
                  {wmLogoName ? `Logo: ${wmLogoName}` : 'Upload Logo (PNG/JPEG)'}
                </button>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  hidden
                  onChange={(e) => {
                    void handleLogoUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>
            )}

            <div className="form-grid-3" style={{ marginTop: '12px' }}>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-wm-pos">
                  Position
                </label>
                <select
                  id="pdf-wm-pos"
                  className="select-field"
                  value={wmPosition}
                  onChange={(e) =>
                    setWmPosition(
                      e.target.value as 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
                    )
                  }
                >
                  <option value="center">Center</option>
                  <option value="top-left">Top Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-wm-opacity">
                  Opacity ({Math.round(wmOpacity * 100)}%)
                </label>
                <input
                  id="pdf-wm-opacity"
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(wmOpacity * 100)}
                  onChange={(e) => setWmOpacity(Number(e.target.value) / 100)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-wm-range">
                  Pages (&ldquo;all&rdquo; or e.g. 1-3)
                </label>
                <input
                  id="pdf-wm-range"
                  type="text"
                  className="input-field"
                  value={wmRange}
                  onChange={(e) => setWmRange(e.target.value)}
                />
              </div>
            </div>
            <div className="field-group" style={{ marginTop: '10px', maxWidth: '280px' }}>
              <label className="field-label" htmlFor="pdf-wm-rotation">
                Rotation ({wmRotation}°)
              </label>
              <input
                id="pdf-wm-rotation"
                type="range"
                min={-90}
                max={90}
                value={wmRotation}
                onChange={(e) => setWmRotation(Number(e.target.value))}
              />
            </div>
          </div>
        )}

        {operationId === 'pdf-page-numbers' && (
          <div className="form-grid-3">
            <div className="field-group">
              <label className="field-label" htmlFor="pn-pos">
                Position
              </label>
              <select
                id="pn-pos"
                className="select-field"
                value={pnPosition}
                onChange={(e) => setPnPosition(e.target.value as PageNumberPosition)}
              >
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-center">Top Center</option>
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="pn-format">
                Number Format
              </label>
              <select
                id="pn-format"
                className="select-field"
                value={pnFormat}
                onChange={(e) => setPnFormat(e.target.value as PageNumberFormat)}
              >
                <option value="page-of">Page 1 of N</option>
                <option value="slash">1 / N</option>
                <option value="number">1, 2, 3...</option>
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="pn-start">
                Starting Number
              </label>
              <input
                id="pn-start"
                type="number"
                min={1}
                className="input-field"
                value={pnStart}
                onChange={(e) => setPnStart(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="pn-size">
                Font Size ({pnFontSize}pt)
              </label>
              <input
                id="pn-size"
                type="number"
                min={7}
                max={24}
                className="input-field"
                value={pnFontSize}
                onChange={(e) => setPnFontSize(Number(e.target.value) || 11)}
              />
            </div>
            <div className="field-group" style={{ justifyContent: 'flex-end' }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={pnSkipFirst}
                  onChange={(e) => setPnSkipFirst(e.target.checked)}
                />
                <span>Skip Cover Page (Page 1)</span>
              </label>
            </div>
          </div>
        )}

        {operationId === 'pdf-metadata' && (
          <div>
            <div className="section-toolbar">
              <strong>PDF Properties</strong>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  setMeta((prev) => ({
                    ...prev,
                    title: '',
                    author: '',
                    subject: '',
                    keywords: '',
                    creator: '',
                    producer: '',
                  }))
                }
              >
                Clear All Metadata Fields
              </button>
            </div>
            <div className="form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-meta-title">
                  Title
                </label>
                <input
                  id="pdf-meta-title"
                  type="text"
                  className="input-field"
                  disabled={isValidatingFile || isProcessing}
                  value={meta.title}
                  onChange={(e) => setMeta((p) => ({ ...p, title: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-meta-author">
                  Author
                </label>
                <input
                  id="pdf-meta-author"
                  type="text"
                  className="input-field"
                  disabled={isValidatingFile || isProcessing}
                  value={meta.author}
                  onChange={(e) => setMeta((p) => ({ ...p, author: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-meta-subject">
                  Subject
                </label>
                <input
                  id="pdf-meta-subject"
                  type="text"
                  className="input-field"
                  disabled={isValidatingFile || isProcessing}
                  value={meta.subject}
                  onChange={(e) => setMeta((p) => ({ ...p, subject: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-meta-keywords">
                  Keywords (comma-separated)
                </label>
                <input
                  id="pdf-meta-keywords"
                  type="text"
                  className="input-field"
                  disabled={isValidatingFile || isProcessing}
                  value={meta.keywords}
                  onChange={(e) => setMeta((p) => ({ ...p, keywords: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-meta-creator">
                  Creator Application
                </label>
                <input
                  id="pdf-meta-creator"
                  type="text"
                  className="input-field"
                  disabled={isValidatingFile || isProcessing}
                  value={meta.creator}
                  onChange={(e) => setMeta((p) => ({ ...p, creator: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="pdf-meta-producer">
                  Producer
                </label>
                <input
                  id="pdf-meta-producer"
                  type="text"
                  className="input-field"
                  disabled={isValidatingFile || isProcessing}
                  value={meta.producer}
                  onChange={(e) => setMeta((p) => ({ ...p, producer: e.target.value }))}
                />
              </div>
            </div>
          </div>
        )}

        {operationId === 'pdf-booklet' && (
          <div>
            <div className="form-grid" style={{ alignItems: 'end' }}>
              <div className="field-group">
                <label className="field-label" htmlFor="booklet-sheet">
                  Print Sheet Size (2-Up Landscape)
                </label>
                <select
                  id="booklet-sheet"
                  className="select-field"
                  value={bookletSheet}
                  onChange={(e) => setBookletSheet(e.target.value as 'a4' | 'letter')}
                >
                  <option value="a4">A4 Landscape (297 × 210 mm)</option>
                  <option value="letter">US Letter Landscape (11 × 8.5 in)</option>
                </select>
              </div>
              <div className="field-group">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={bookletFoldLine}
                    onChange={(e) => setBookletFoldLine(e.target.checked)}
                  />
                  <span>Draw Dashed Center Fold Guide</span>
                </label>
              </div>
            </div>
            {bookletSpreads.length > 0 && (
              <div className="field-hint" style={{ marginTop: '10px' }} data-testid="booklet-spreads">
                Imposition order ({bookletSpreads.length} spreads):{' '}
                {bookletSpreads
                  .map((s) => `[${s.leftPage ?? 'Blank'} | ${s.rightPage ?? 'Blank'}]`)
                  .join(' , ')}
              </div>
            )}
          </div>
        )}

        {operationId === 'pdf-form-filler' && (
          <div>
            {!pdf ? (
              <div className="field-hint">
                Upload a PDF to inspect interactive AcroForm fields or add flat text overlays.
              </div>
            ) : formFields.length > 0 ? (
              <div>
                <div className="section-toolbar">
                  <strong>Detected AcroForm Fields ({formFields.length})</strong>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={flattenForm}
                      onChange={(e) => setFlattenForm(e.target.checked)}
                    />
                    <span>Flatten Form After Saving</span>
                  </label>
                </div>
                <div className="form-grid">
                  {formFields.map((f, idx) => (
                    <div key={f.name} className="field-group">
                      <label className="field-label" htmlFor={`form-field-${idx}`}>
                        {f.name} ({f.kind})
                      </label>
                      {f.kind === 'checkbox' ? (
                        <div className="checkbox-row">
                          <input
                            id={`form-field-${idx}`}
                            type="checkbox"
                            disabled={isValidatingFile || isProcessing}
                            checked={f.checkedValue}
                            onChange={(e) =>
                              setFormFields((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, checkedValue: e.target.checked } : it,
                                ),
                              )
                            }
                          />
                          <span>Checked</span>
                        </div>
                      ) : f.kind === 'dropdown' || f.kind === 'radio' ? (
                        <select
                          id={`form-field-${idx}`}
                          className="select-field"
                          value={f.textValue}
                          onChange={(e) =>
                            setFormFields((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, textValue: e.target.value } : it,
                              ),
                            )
                          }
                        >
                          <option value="">-- Select --</option>
                          {f.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={`form-field-${idx}`}
                          type="text"
                          className="input-field"
                          value={f.textValue}
                          onChange={(e) =>
                            setFormFields((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, textValue: e.target.value } : it,
                              ),
                            )
                          }
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <div className="section-toolbar">
                  <div>
                    <strong>No interactive AcroForm fields found — Flat PDF Text Overlay</strong>
                    <div className="field-hint">
                      Stamp text entries onto any page at percentage X/Y coordinates.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      setFlatStamps((prev) => [
                        ...prev,
                        {
                          id: `stamp-${Date.now()}`,
                          pageNumber: 1,
                          text: '',
                          xPercent: 15,
                          yPercent: 25,
                          fontSize: 12,
                        },
                      ])
                    }
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Add Text Stamp</span>
                  </button>
                </div>

                {flatStamps.map((stamp, idx) => (
                  <div key={stamp.id} className="form-grid-3" style={{ marginBottom: '10px', alignItems: 'end' }}>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`stamp-text-${idx}`}>
                        Text Value
                      </label>
                      <input
                        id={`stamp-text-${idx}`}
                        type="text"
                        className="input-field"
                        placeholder="Type text to stamp..."
                        value={stamp.text}
                        onChange={(e) =>
                          setFlatStamps((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, text: e.target.value } : s)),
                          )
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`stamp-page-${idx}`}>
                        Page / X% / Y%
                      </label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <input
                          id={`stamp-page-${idx}`}
                          type="number"
                          min={1}
                          max={pdf.pageCount}
                          className="input-field"
                          value={stamp.pageNumber}
                          onChange={(e) =>
                            setFlatStamps((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, pageNumber: Number(e.target.value) || 1 } : s,
                              ),
                            )
                          }
                        />
                        <input
                          type="number"
                          min={0}
                          max={95}
                          className="input-field"
                          aria-label="X percentage"
                          value={stamp.xPercent}
                          onChange={(e) =>
                            setFlatStamps((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, xPercent: Number(e.target.value) || 0 } : s,
                              ),
                            )
                          }
                        />
                        <input
                          type="number"
                          min={5}
                          max={95}
                          className="input-field"
                          aria-label="Y percentage"
                          value={stamp.yPercent}
                          onChange={(e) =>
                            setFlatStamps((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, yPercent: Number(e.target.value) || 10 } : s,
                              ),
                            )
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setFlatStamps((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="actions-row" style={{ marginTop: '16px' }}>
        <MorphButton
          idleLabel={
            operationId === 'pdf-compressor'
              ? 'Compress PDF'
              : operationId === 'pdf-watermark'
                ? 'Apply Watermark'
                : operationId === 'pdf-page-numbers'
                  ? 'Add Page Numbers'
                  : operationId === 'pdf-metadata'
                    ? 'Save Updated Metadata'
                    : operationId === 'pdf-booklet'
                      ? 'Create Booklet PDF'
                      : 'Apply Form & Export PDF'
          }
          loadingLabel="Processing"
          successLabel="PDF Ready"
          errorLabel="Check PDF"
          state={pdfDocMorphState}
          disabled={isValidatingFile || isProcessing}
          onClick={() => void handleRun()}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={isValidatingFile || isProcessing}
        >
          Reset
        </button>
      </div>

      {!isProcessing && statusMessage && (
        <div className="field-hint" role="status" aria-live="polite" style={{ marginTop: '12px' }}>
          {statusMessage}
        </div>
      )}

      {isProcessing && (
        <div style={{ marginTop: '12px' }}>
          {statusMessage && <div className="field-hint">{statusMessage}</div>}
          <div
            className="progress-bar-track"
            role="progressbar"
            aria-valuetext={statusMessage || 'Processing PDF...'}
            aria-valuenow={progress ?? undefined}
            aria-valuemin={progress !== null ? 0 : undefined}
            aria-valuemax={progress !== null ? 100 : undefined}
          >
            <div
              className={`progress-bar-fill${progress === null ? ' indeterminate' : ''}`}
              style={progress !== null ? { width: `${progress}%` } : undefined}
            />
          </div>
        </div>
      )}

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {pdf && previewThumbUrls.length > 0 && (
        <div className="panel-card" style={{ marginTop: '16px' }} data-testid={`pdf-op-previews-${operationId}`}>
          <div className="field-label" style={{ marginBottom: '10px' }}>
            Source Page Previews
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {previewThumbUrls.map((url, idx) => (
              <div key={idx} style={{ textAlign: 'center' }}>
                <img
                  src={url}
                  alt={`Page ${idx + 1} preview`}
                  style={{
                    width: '96px',
                    border: '1px solid var(--border-color)',
                    borderRadius: '6px',
                    background: '#fff',
                  }}
                />
                <div className="field-sub">Page {idx + 1}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {outputBlob && (
        <div className="panel-card" style={{ marginTop: '18px' }} data-testid={`pdf-op-output-${operationId}`}>
          <div className="section-toolbar">
            <div>
              <strong>{outputFilename}</strong>
              <div className="field-sub">
                {outputSummary} • {formatFileSize(outputBlob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(outputBlob, outputFilename)}
            />
          </div>
          {finalPreviewUrl && (
            <div>
              <div className="field-hint" style={{ marginBottom: '6px' }}>
                Final Output Preview (Page 1)
              </div>
              <img src={finalPreviewUrl} alt="Processed PDF page 1 preview" className="preview-img" />
            </div>
          )}
          <NextStepSuggestions
            links={
              operationId === 'pdf-compressor'
                ? [
                    { to: '/pdf-protect', label: 'Protect PDF' },
                    { to: '/pdf-merge', label: 'Merge PDFs' },
                  ]
                : [
                    { to: '/pdf-compressor', label: 'Compress PDF' },
                    { to: '/pdf-protect', label: 'Protect PDF' },
                  ]
            }
          />
        </div>
      )}
    </div>
  );
}
