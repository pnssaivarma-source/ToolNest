import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  Archive,
  CheckSquare,
  Download,
  FileImage,
  RotateCcw,
  Square,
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
import { formatFileSize } from '../../utils/fileValidation';
import type { LoadedPdfFile } from '../pdf-tools/pdfLogic';
import {
  buildZipFilename,
  convertSelectedPdfPages,
  createImagesZip,
  loadAndRenderPdfThumbnails,
  RESOLUTION_OPTIONS,
  type ConvertedPdfPageImage,
  type PdfImageOutputFormat,
  type PdfResolutionPreset,
  type PdfToImagePageItem,
} from './pdfToImageLogic';

export function PdfToImage() {
  const [pdfs, setPdfs] = useState<LoadedPdfFile[]>([]);
  const [pages, setPages] = useState<PdfToImagePageItem[]>([]);
  const [convertedImages, setConvertedImages] = useState<ConvertedPdfPageImage[]>([]);
  const [format, setFormat] = useState<PdfImageOutputFormat>('image/png');
  const [resolution, setResolution] = useState<PdfResolutionPreset>('150');
  const [quality, setQuality] = useState<number>(90);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isLoadingPdfs, setIsLoadingPdfs] = useState<boolean>(false);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());
  const p2iMorphState = useMorphStatus({
    isProcessing: isConverting,
    hasResult: convertedImages.length > 0,
    error,
  });

  function trackUrls(urls: string[]) {
    for (const url of urls) {
      activeUrlsRef.current.add(url);
    }
  }

  function revokeUrls(urls: string[]) {
    for (const url of urls) {
      URL.revokeObjectURL(url);
      activeUrlsRef.current.delete(url);
    }
  }

  useEffect(() => {
    const urls = activeUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const isBusy = isLoadingPdfs || isConverting || isZipping;

  const selectedPages = useMemo(
    () => pages.filter((p) => p.selected),
    [pages],
  );

  const pdfsById = useMemo(() => {
    const map = new Map<string, LoadedPdfFile>();
    for (const pdf of pdfs) {
      map.set(pdf.id, pdf);
    }
    return map;
  }, [pdfs]);

  async function ingestFiles(files: File[]) {
    if (files.length === 0 || isBusy) {
      return;
    }

    setError(null);
    setIsLoadingPdfs(true);
    setProgress(5);
    setStatusMessage('Validating and rendering PDF page previews...');

    const newPdfs: LoadedPdfFile[] = [];
    const newPages: PdfToImagePageItem[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setStatusMessage(`Rendering previews for "${file.name}" (${i + 1}/${files.length})...`);
        const result = await loadAndRenderPdfThumbnails(file, (done, total) => {
          const basePct = (i / files.length) * 100;
          const filePct = (done / Math.max(1, total)) * (100 / files.length);
          setProgress(Math.min(99, Math.round(basePct + filePct)));
        });

        if (!result.ok) {
          revokeUrls(newPages.map((p) => p.thumbnailUrl));
          setError(result.error);
          return;
        }

        trackUrls(result.pages.map((p) => p.thumbnailUrl));
        newPdfs.push(result.pdf);
        newPages.push(...result.pages);
      }

      revokeUrls(convertedImages.map((img) => img.previewUrl));
      setConvertedImages([]);
      setPdfs((prev) => [...prev, ...newPdfs]);
      setPages((prev) => [...prev, ...newPages]);
      setProgress(100);
    } finally {
      setIsLoadingPdfs(false);
      setStatusMessage('');
      setTimeout(() => setProgress(0), 150);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    await ingestFiles(files);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    await ingestFiles(files);
  }

  function removePdf(fileId: string) {
    if (isBusy) return;
    const removedPageUrls = pages
      .filter((p) => p.fileId === fileId)
      .map((p) => p.thumbnailUrl);
    revokeUrls(removedPageUrls);
    revokeUrls(convertedImages.map((img) => img.previewUrl));

    setPdfs((prev) => prev.filter((pdf) => pdf.id !== fileId));
    setPages((prev) => prev.filter((p) => p.fileId !== fileId));
    setConvertedImages([]);
    setError(null);
  }

  function togglePageSelection(pageId: string) {
    setPages((prev) =>
      prev.map((page) =>
        page.id === pageId ? { ...page, selected: !page.selected } : page,
      ),
    );
  }

  function setAllPagesSelected(selected: boolean) {
    setPages((prev) => prev.map((page) => ({ ...page, selected })));
  }

  async function handleConvert() {
    if (isBusy) {
      return;
    }
    if (pdfs.length === 0 || pages.length === 0) {
      setError('Please upload at least one PDF file first.');
      return;
    }
    if (selectedPages.length === 0) {
      setError('Please select at least one page to convert.');
      return;
    }

    setError(null);
    setIsConverting(true);
    setProgress(5);
    setStatusMessage(`Converting ${selectedPages.length} page(s)...`);
    trackToolProcessingStarted();

    try {
      const results = await convertSelectedPdfPages({
        pdfsById,
        selectedPages,
        format,
        resolution,
        qualityPercent: quality,
        onProgress: (pct) => {
          setProgress(pct);
        },
      });

      trackUrls(results.map((r) => r.previewUrl));
      revokeUrls(convertedImages.map((img) => img.previewUrl));
      setConvertedImages(results);
      trackToolProcessingSucceeded(results.length > 1 ? 'zip' : format);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to convert PDF pages to images.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsConverting(false);
      setStatusMessage('');
    }
  }

  function handleDownloadSingle(image: ConvertedPdfPageImage) {
    downloadBlob(image.blob, image.outputFilename);
  }

  async function handleDownloadAllZip() {
    if (isBusy || convertedImages.length === 0) {
      return;
    }

    setError(null);
    setIsZipping(true);
    setProgress(10);
    setStatusMessage('Packaging converted images into ZIP archive...');

    try {
      const zipBlob = await createImagesZip(convertedImages, setProgress);
      const zipFilename = buildZipFilename(pdfs.map((p) => p.file.name));
      downloadBlob(zipBlob, zipFilename);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to create ZIP archive.',
      );
    } finally {
      setIsZipping(false);
      setStatusMessage('');
      setProgress(0);
    }
  }

  function handleReset() {
    if (isBusy) return;
    revokeUrls(pages.map((p) => p.thumbnailUrl));
    revokeUrls(convertedImages.map((img) => img.previewUrl));
    setPdfs([]);
    setPages([]);
    setConvertedImages([]);
    setFormat('image/png');
    setResolution('150');
    setQuality(90);
    setProgress(0);
    setStatusMessage('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  const totalConvertedBytes = convertedImages.reduce((acc, item) => acc + item.blob.size, 0);

  return (
    <div>
      <input
        ref={fileInputRef}
        id="pdf-to-image-input"
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div
        role="button"
        tabIndex={0}
        className={`dropzone ${isDragging ? 'dragging' : ''}`}
        onClick={() => !isBusy && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isBusy) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        aria-label="Upload PDF files to convert to images"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop PDF files here to preview &amp; convert pages
        </div>
        <div className="field-hint">
          Rendered 100% locally in your browser (max 50 MB per PDF). Supports PNG &amp; JPG export with ZIP download.
        </div>
      </div>

      {pdfs.length > 0 && (
        <div className="file-list" aria-label="Uploaded PDF files">
          {pdfs.map((pdf) => (
            <div key={pdf.id} className="file-row">
              <div className="file-meta">
                <span className="file-name">{pdf.file.name}</span>
                <span className="file-sub">
                  {pdf.pageCount} page(s) • {formatFileSize(pdf.file.size)}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => removePdf(pdf.id)}
                disabled={isBusy}
                aria-label={`Remove ${pdf.file.name}`}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="form-grid" style={{ marginTop: '18px' }}>
        <div className="field">
          <label htmlFor="p2i-format-select" className="field-label">
            Image Format
          </label>
          <select
            id="p2i-format-select"
            className="select"
            value={format}
            disabled={isBusy}
            onChange={(e) => setFormat(e.target.value as PdfImageOutputFormat)}
          >
            <option value="image/png">PNG (.png — lossless)</option>
            <option value="image/jpeg">JPEG (.jpg — smaller size)</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="p2i-resolution-select" className="field-label">
            Resolution (DPI)
          </label>
          <select
            id="p2i-resolution-select"
            className="select"
            value={resolution}
            disabled={isBusy}
            onChange={(e) => setResolution(e.target.value as PdfResolutionPreset)}
          >
            {RESOLUTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="p2i-quality-range" className="field-label">
            JPEG Quality ({format === 'image/png' ? 'Lossless PNG' : `${quality}%`})
          </label>
          <input
            id="p2i-quality-range"
            type="range"
            min={50}
            max={100}
            step={5}
            value={quality}
            disabled={format === 'image/png' || isBusy}
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </div>
      </div>

      {pages.length > 0 && (
        <div style={{ marginTop: '22px' }}>
          <div className="section-toolbar">
            <div>
              <span className="field-label">Page Previews</span>
              <span className="field-hint" style={{ marginLeft: '10px' }} data-testid="p2i-selection-count">
                {selectedPages.length} of {pages.length} page(s) selected
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAllPagesSelected(true)}
                disabled={isBusy}
              >
                <CheckSquare size={14} aria-hidden="true" />
                <span>Select All</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAllPagesSelected(false)}
                disabled={isBusy}
              >
                <Square size={14} aria-hidden="true" />
                <span>Deselect All</span>
              </button>
            </div>
          </div>

          <div className="thumb-grid" aria-label="PDF page previews">
            {pages.map((page) => (
              <label
                key={page.id}
                className={`thumb-card ${page.selected ? 'selected' : ''}`}
              >
                <div className="thumb-card-header">
                  <input
                    type="checkbox"
                    checked={page.selected}
                    onChange={() => togglePageSelection(page.id)}
                    aria-label={`Select ${pdfs.length > 1 ? `${page.fileName} ` : ''}Page ${page.pageNumber}`}
                  />
                  <span className="thumb-title">
                    {pdfs.length > 1
                      ? `${page.fileName} • P${page.pageNumber}`
                      : `Page ${page.pageNumber}`}
                  </span>
                </div>
                <div className="thumb-img-wrap">
                  <img
                    src={page.thumbnailUrl}
                    alt={`Preview of ${page.fileName} page ${page.pageNumber}`}
                    className="thumb-img"
                  />
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="actions-row">
        <MorphButton
          idleLabel="Convert Selected Pages"
          loadingLabel="Converting"
          successLabel="Images Ready"
          errorLabel="Check PDF"
          state={p2iMorphState}
          disabled={isBusy}
          icon={<FileImage size={16} aria-hidden="true" />}
          onClick={handleConvert}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={isBusy}
        >
          <RotateCcw size={16} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {isBusy && (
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

      {convertedImages.length > 0 && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Converted Images Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="p2i-output-summary">
                {convertedImages.length} image(s) • {formatFileSize(totalConvertedBytes)} total
              </div>
            </div>
            <MorphDownloadButton
              label="Download All as ZIP"
              downloadedLabel="ZIP Downloaded"
              disabled={isBusy}
              icon={<Archive size={16} aria-hidden="true" />}
              onDownload={handleDownloadAllZip}
            />
          </div>

          <div className="thumb-grid" style={{ marginTop: '14px' }} aria-label="Converted image outputs">
            {convertedImages.map((img) => (
              <div key={img.id} className="output-image-card">
                <div className="thumb-img-wrap">
                  <img
                    src={img.previewUrl}
                    alt={`Converted ${img.outputFilename}`}
                    className="thumb-img"
                  />
                </div>
                <div className="file-meta" style={{ marginTop: '8px' }}>
                  <span className="file-name" title={img.outputFilename}>
                    {img.outputFilename}
                  </span>
                  <span className="file-sub">
                    {img.width} × {img.height} px • {formatFileSize(img.blob.size)}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ width: '100%', marginTop: '8px' }}
                  onClick={() => handleDownloadSingle(img)}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download {img.format === 'image/png' ? 'PNG' : 'JPG'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
