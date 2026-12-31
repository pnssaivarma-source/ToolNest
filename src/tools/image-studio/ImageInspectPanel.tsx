import { useEffect, useRef, useState } from 'react';
import { Archive, ArrowDown, ArrowUp, Copy, Download } from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { StudioWorkGrid } from '../../components/StudioWorkGrid';
import { UnifiedImageWorkspace } from '../../components/UnifiedImageWorkspace';
import { copyToClipboard } from '../../utils/clipboard';
import { downloadBlob } from '../../utils/download';
import {
  formatFileSize,
  readBlobAsArrayBuffer,
  sanitizeZipEntryName,
  stripFileExtension,
} from '../../utils/fileValidation';
import { loadImageDimensions, validateImageFile } from '../image-converter/imageLogic';
import {
  buildContactSheetBlob,
  buildPaletteCardPng,
  convertHeicFile,
  extractPaletteFromImageUrl,
  formatPaletteAsCss,
  stripImageMetadataClean,
  validateHeicFile,
  type ContactSheetItem,
  type PaletteSwatch,
} from './imageStudioLogic';
import {
  computePrintDimensions,
  inspectImageMetadata,
  rewriteImageDpiBytes,
  type ImageMetadataReport,
} from './metadataDpiLogic';

export type InspectImageOpId =
  | 'image-metadata'
  | 'image-dpi'
  | 'color-palette'
  | 'heic-converter'
  | 'contact-sheet';

interface ImageInspectPanelProps {
  operationId: InspectImageOpId;
}

export function ImageInspectPanel({ operationId }: ImageInspectPanelProps) {
  const [singleFile, setSingleFile] = useState<File | null>(null);
  const [singleUrl, setSingleUrl] = useState<string | null>(null);
  const [report, setReport] = useState<ImageMetadataReport | null>(null);
  const [targetDpi, setTargetDpi] = useState(300);

  // Palette state
  const [paletteCount, setPaletteCount] = useState(6);
  const [palette, setPalette] = useState<PaletteSwatch[]>([]);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // HEIC state
  const [heicFiles, setHeicFiles] = useState<File[]>([]);
  const [heicTargetFormat, setHeicTargetFormat] = useState<'image/png' | 'image/jpeg'>('image/jpeg');
  const [heicQuality, setHeicQuality] = useState(90);
  const [heicResults, setHeicResults] = useState<
    Array<{ id: string; sourceName: string; filename: string; blob: Blob; url: string }>
  >([]);

  // Contact sheet state
  const [sheetItems, setSheetItems] = useState<ContactSheetItem[]>([]);
  const [sheetCols, setSheetCols] = useState(3);
  const [sheetThumbW, setSheetThumbW] = useState(240);
  const [sheetThumbH, setSheetThumbH] = useState(180);
  const [sheetBg, setSheetBg] = useState('#ffffff');
  const [sheetLabels, setSheetLabels] = useState(true);
  const [sheetTitle, setSheetTitle] = useState('ToolSpear Contact Sheet');
  const [sheetOutputBlob, setSheetOutputBlob] = useState<Blob | null>(null);
  const [sheetOutputType, setSheetOutputType] = useState<'png' | 'pdf'>('png');
  const [sheetPreviewUrl, setSheetPreviewUrl] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const inspectMorphState = useMorphStatus({
    isProcessing,
    hasResult: heicResults.length > 0 || palette.length > 0 || Boolean(sheetOutputBlob),
    error,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const singleUrlRef = useRef<string | null>(null);
  const heicResultsRef = useRef(heicResults);
  const sheetItemsRef = useRef(sheetItems);
  const sheetPreviewRef = useRef<string | null>(null);

  singleUrlRef.current = singleUrl;
  heicResultsRef.current = heicResults;
  sheetItemsRef.current = sheetItems;
  sheetPreviewRef.current = sheetPreviewUrl;

  useEffect(() => {
    setError(null);
    setProgress(0);
  }, [operationId]);

  useEffect(() => {
    return () => {
      if (singleUrlRef.current) URL.revokeObjectURL(singleUrlRef.current);
      heicResultsRef.current.forEach((r) => URL.revokeObjectURL(r.url));
      sheetItemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      if (sheetPreviewRef.current) URL.revokeObjectURL(sheetPreviewRef.current);
    };
  }, []);

  async function handleFilesUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);

    if (operationId === 'heic-converter') {
      const validFiles: File[] = [];
      for (const f of Array.from(fileList)) {
        const res = await validateHeicFile(f);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        validFiles.push(f);
      }
      setHeicResults((prev) => {
        prev.forEach((r) => URL.revokeObjectURL(r.url));
        return [];
      });
      setHeicFiles((prev) => [...prev, ...validFiles]);
      return;
    }

    if (operationId === 'contact-sheet') {
      const nextItems: ContactSheetItem[] = [];
      try {
        for (const f of Array.from(fileList)) {
          const valid = await validateImageFile(f);
          if (!valid.ok) {
            throw new Error(valid.error);
          }
          const meta = await loadImageDimensions(f);
          nextItems.push({
            name: f.name,
            previewUrl: meta.previewUrl,
            width: meta.width,
            height: meta.height,
          });
        }
      } catch (err) {
        nextItems.forEach((it) => URL.revokeObjectURL(it.previewUrl));
        setError(err instanceof Error ? err.message : 'Unable to load contact sheet image.');
        return;
      }
      setSheetOutputBlob(null);
      setSheetPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setSheetItems((prev) => [...prev, ...nextItems]);
      return;
    }

    const file = fileList[0];
    if (file.size === 0) {
      setError(`${file.name} is empty (0 bytes).`);
      return;
    }

    if (operationId === 'color-palette') {
      const check = await validateImageFile(file);
      if (!check.ok) {
        setError(check.error);
        return;
      }
    }

    setIsProcessing(true);
    try {
      const metaReport = await inspectImageMetadata(file);
      if (metaReport.containerFormat === 'Unknown') {
        throw new Error(`Unsupported or unrecognized image format for ${file.name}.`);
      }

      let previewUrl: string | null = null;
      if (
        metaReport.containerFormat === 'PNG' ||
        metaReport.containerFormat === 'JPEG' ||
        metaReport.containerFormat === 'WebP'
      ) {
        const loaded = await loadImageDimensions(file);
        previewUrl = loaded.previewUrl;
        if (!metaReport.width) metaReport.width = loaded.width;
        if (!metaReport.height) metaReport.height = loaded.height;
      }

      setSingleUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return previewUrl;
      });
      setSingleFile(file);
      setReport(metaReport);
      setPalette([]);
      if (metaReport.dpiX) {
        setTargetDpi(Math.round(metaReport.dpiX));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect image.');
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleStripMetadataDownload() {
    if (!singleFile) return;
    setError(null);
    setIsProcessing(true);
    trackToolProcessingStarted();
    try {
      const cleanFmt: 'image/png' | 'image/jpeg' | 'image/webp' =
        report?.containerFormat === 'JPEG'
          ? 'image/jpeg'
          : report?.containerFormat === 'WebP'
            ? 'image/webp'
            : 'image/png';
      const cleanBlob = await stripImageMetadataClean(singleFile, cleanFmt);
      const ext = cleanFmt === 'image/jpeg' ? 'jpg' : cleanFmt === 'image/webp' ? 'webp' : 'png';
      const name = `${stripFileExtension(singleFile.name) || 'image'}-no-metadata.${ext}`;
      trackToolProcessingSucceeded(ext);
      downloadBlob(cleanBlob, name);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to strip metadata.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleUpdateAndDownloadDpi() {
    if (!singleFile || !report) return;
    if (report.containerFormat !== 'PNG' && report.containerFormat !== 'JPEG') {
      const msg = 'Embedding DPI metadata directly is supported for PNG and JPEG images.';
      setError(msg);
      trackToolProcessingFailed(msg);
      return;
    }
    setError(null);
    setIsProcessing(true);
    trackToolProcessingStarted();
    try {
      const rawBytes = new Uint8Array(await readBlobAsArrayBuffer(singleFile));
      const updated = rewriteImageDpiBytes(
        rawBytes,
        report.containerFormat,
        targetDpi,
      );
      const mime = report.containerFormat === 'PNG' ? 'image/png' : 'image/jpeg';
      const ext = report.containerFormat === 'PNG' ? 'png' : 'jpg';
      const blob = new Blob([updated], { type: mime });
      trackToolProcessingSucceeded(ext);
      downloadBlob(blob, `${stripFileExtension(singleFile.name) || 'image'}-${targetDpi}dpi.${ext}`);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to update image DPI.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleExtractPalette() {
    setError(null);
    if (!singleUrl) {
      setError('Please upload a PNG, JPEG, or WebP image first.');
      return;
    }
    setIsProcessing(true);
    trackToolProcessingStarted();
    try {
      const colors = await extractPaletteFromImageUrl(singleUrl, paletteCount);
      if (colors.length === 0) {
        throw new Error('Could not extract colors from this image (transparent or empty pixels).');
      }
      setPalette(colors);
      trackToolProcessingSucceeded('json');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Palette extraction failed.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleConvertHeic() {
    setError(null);
    if (heicFiles.length === 0) {
      setError('Please upload at least one .heic or .heif file first.');
      return;
    }
    setIsProcessing(true);
    setProgress(10);
    trackToolProcessingStarted();
    setHeicResults((prev) => {
      prev.forEach((r) => URL.revokeObjectURL(r.url));
      return [];
    });

    const next: Array<{ id: string; sourceName: string; filename: string; blob: Blob; url: string }> = [];
    try {
      for (let i = 0; i < heicFiles.length; i++) {
        const f = heicFiles[i];
        const out = await convertHeicFile(f, heicTargetFormat, heicQuality);
        next.push({
          id: `${f.name}-${i}`,
          sourceName: f.name,
          filename: out.filename,
          blob: out.blob,
          url: URL.createObjectURL(out.blob),
        });
        setProgress(Math.round(((i + 1) / heicFiles.length) * 100));
      }
      setHeicResults(next);
      trackToolProcessingSucceeded(next.length > 1 ? 'zip' : heicTargetFormat === 'image/png' ? 'png' : 'jpg');
    } catch (err) {
      next.forEach((r) => URL.revokeObjectURL(r.url));
      const errMsg = err instanceof Error ? err.message : 'HEIC conversion failed.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleBuildContactSheet(exportAs: 'png' | 'pdf') {
    setError(null);
    if (sheetItems.length === 0) {
      setError('Please upload at least one image to generate a contact sheet.');
      return;
    }
    setIsProcessing(true);
    trackToolProcessingStarted();
    try {
      const blob = await buildContactSheetBlob(
        sheetItems,
        {
          columns: sheetCols,
          thumbWidth: sheetThumbW,
          thumbHeight: sheetThumbH,
          paddingPx: 20,
          backgroundColor: sheetBg,
          showLabels: sheetLabels,
          title: sheetTitle,
        },
        exportAs,
      );
      setSheetOutputBlob(blob);
      setSheetOutputType(exportAs);
      trackToolProcessingSucceeded(exportAs);
      if (exportAs === 'png') {
        const url = URL.createObjectURL(blob);
        setSheetPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } else {
        const pngPreviewBlob = await buildContactSheetBlob(
          sheetItems,
          {
            columns: sheetCols,
            thumbWidth: sheetThumbW,
            thumbHeight: sheetThumbH,
            paddingPx: 20,
            backgroundColor: sheetBg,
            showLabels: sheetLabels,
            title: sheetTitle,
          },
          'png',
        );
        const url = URL.createObjectURL(pngPreviewBlob);
        setSheetPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to build contact sheet.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReset() {
    setSingleFile(null);
    setReport(null);
    setPalette([]);
    setHeicFiles([]);
    setHeicResults((prev) => {
      prev.forEach((r) => URL.revokeObjectURL(r.url));
      return [];
    });
    setSheetItems((prev) => {
      prev.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      return [];
    });
    setSheetOutputBlob(null);
    setSheetPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSingleUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setError(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const acceptAttr =
    operationId === 'heic-converter'
      ? '.heic,.heif,image/heic,image/heif'
      : operationId === 'color-palette' || operationId === 'contact-sheet'
        ? 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp'
        : 'image/png,image/jpeg,image/webp,image/bmp,image/tiff,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff';

  const isMulti = operationId === 'heic-converter' || operationId === 'contact-sheet';
  const hasAnyUpload =
    operationId === 'heic-converter'
      ? heicFiles.length > 0
      : operationId === 'contact-sheet'
        ? sheetItems.length > 0
        : Boolean(singleFile);

  const hasProcessedResult =
    operationId === 'heic-converter'
      ? heicResults.length > 0
      : operationId === 'contact-sheet'
        ? Boolean(sheetPreviewUrl && sheetOutputBlob)
        : false;

  const inspectFormatsHint =
    operationId === 'heic-converter'
      ? 'Supports .heic and .heif iPhone photos • Converts locally to PNG or JPEG.'
      : operationId === 'contact-sheet'
        ? 'Supports multiple PNG, JPEG, and WebP images • Max 25 MB per file.'
        : operationId === 'color-palette'
          ? 'Supports PNG, JPEG, and WebP • Up to 25 MB locally in your browser.'
          : 'Supports PNG, JPEG, WebP, BMP, and TIFF • Up to 25 MB locally.';

  const unifiedSourceFilename =
    operationId === 'heic-converter'
      ? heicResults.length > 0
        ? heicResults[0].filename
        : heicFiles.length === 1
          ? heicFiles[0].name
          : `${heicFiles.length} HEIC file(s) queued`
      : operationId === 'contact-sheet'
        ? sheetItems.length === 1
          ? sheetItems[0].name
          : `${sheetItems.length} image(s) in contact sheet`
        : singleFile?.name;

  const unifiedSourceMeta =
    operationId === 'heic-converter'
      ? heicResults.length > 0
        ? `${heicResults.length} file(s) converted`
        : heicFiles.length > 0
          ? `${heicFiles.length} file(s) ready to convert`
          : undefined
      : operationId === 'contact-sheet'
        ? sheetOutputBlob
          ? `Contact Sheet Ready (${sheetOutputType.toUpperCase()} • ${formatFileSize(sheetOutputBlob.size)})`
          : sheetItems.length > 0
            ? `${sheetItems.length} thumbnail(s) arranged (${sheetCols} columns)`
            : undefined
        : report?.width && report?.height
          ? `${report.containerFormat} • ${report.width} × ${report.height} px • ${formatFileSize(report.fileSizeBytes)}`
          : singleFile
            ? `${formatFileSize(singleFile.size)}`
            : undefined;

  function moveSheetItem(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= sheetItems.length) return;
    setSheetOutputBlob(null);
    setSheetPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSheetItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      if (moved) next.splice(toIndex, 0, moved);
      return next;
    });
  }

  async function handleHeicDownloadAllZip() {
    if (heicResults.length === 0) return;
    setError(null);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const used = new Set<string>();
      heicResults.forEach((r) => {
        const safeName = sanitizeZipEntryName(r.filename, 'image.png');
        let name = safeName;
        let idx = 2;
        while (used.has(name)) {
          const dot = safeName.lastIndexOf('.');
          name =
            dot > 0
              ? `${safeName.slice(0, dot)}-${idx}${safeName.slice(dot)}`
              : `${safeName}-${idx}`;
          idx++;
        }
        used.add(name);
        zip.file(name, r.blob);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, 'heic-converted-images.zip');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to package converted HEIC ZIP.');
    }
  }

  const centerPane = (
    <UnifiedImageWorkspace
      hasSource={hasAnyUpload}
      hasResult={hasProcessedResult}
      isProcessing={isProcessing}
      isDragging={isDragging}
      onTriggerUpload={() => fileInputRef.current?.click()}
      onDropFiles={(files) => void handleFilesUpload(files)}
      onDragStateChange={setIsDragging}
      uploadAriaLabel={`Upload files for ${operationId}`}
      supportedFormatsText={inspectFormatsHint}
      allowMultiple={isMulti}
      fileInput={
        <input
          ref={fileInputRef}
          id={`studio-inspect-input-${operationId}`}
          type="file"
          accept={acceptAttr}
          multiple={isMulti}
          hidden
          onChange={(e) => {
            void handleFilesUpload(e.target.files);
            e.target.value = '';
          }}
        />
      }
      sourceFilename={unifiedSourceFilename}
      sourceMeta={unifiedSourceMeta}
      queueContent={
        operationId === 'heic-converter' && heicFiles.length > 0 ? (
          <div className="file-list">
            {heicFiles.map((f, idx) => (
              <div key={`${f.name}-${idx}`} className="file-row">
                <div className="file-meta">
                  <span className="file-name">{f.name}</span>
                  <span className="file-sub">{formatFileSize(f.size)}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setHeicResults((prev) => {
                      prev.forEach((r) => URL.revokeObjectURL(r.url));
                      return [];
                    });
                    setHeicFiles((prev) => prev.filter((_, i) => i !== idx));
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : operationId === 'contact-sheet' && sheetItems.length > 0 ? (
          <div className="file-list" aria-label="Contact sheet images">
            {sheetItems.map((it, idx) => (
              <div key={`${it.name}-${idx}`} className="file-row">
                <div className="file-meta">
                  <span className="file-name">
                    #{idx + 1} {it.name}
                  </span>
                  <span className="file-sub">
                    {it.width} × {it.height} px
                  </span>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={idx === 0 || isProcessing}
                    aria-label={`Move ${it.name} earlier in contact sheet`}
                    title="Move earlier"
                    onClick={() => moveSheetItem(idx, idx - 1)}
                  >
                    <ArrowUp size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={idx === sheetItems.length - 1 || isProcessing}
                    aria-label={`Move ${it.name} later in contact sheet`}
                    title="Move later"
                    onClick={() => moveSheetItem(idx, idx + 1)}
                  >
                    <ArrowDown size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-label={`Remove ${it.name} from contact sheet`}
                    onClick={() => {
                      URL.revokeObjectURL(it.previewUrl);
                      setSheetOutputBlob(null);
                      setSheetPreviewUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return null;
                      });
                      setSheetItems((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : undefined
      }
      errorBanner={
        error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : undefined
      }
      beforeUrl={operationId !== 'contact-sheet' && operationId !== 'heic-converter' ? singleUrl : undefined}
      afterUrl={
        operationId === 'heic-converter'
          ? heicResults[0]?.url
          : operationId === 'contact-sheet'
            ? sheetPreviewUrl
            : undefined
      }
      supplementalResultContent={
        <>
          {operationId === 'image-metadata' && report && (
            <div data-testid="metadata-report">
              <div className="field-sub" style={{ marginBottom: '10px' }}>
                <strong>{report.fileName}</strong> • {report.containerFormat} •{' '}
                {formatFileSize(report.fileSizeBytes)}
                {report.width && report.height ? ` • ${report.width} × ${report.height} px` : ''}
              </div>
              {report.hasGpsTag && (
                <div className="warning-banner" style={{ marginBottom: '12px' }}>
                  Location GPS metadata was detected in this EXIF block. Strip metadata before sharing publicly.
                </div>
              )}

              <div className="stats-row" style={{ marginBottom: '12px' }}>
                <div className="stat-pill">Format: {report.containerFormat}</div>
                <div className="stat-pill">
                  Resolution: {report.width ?? '—'} × {report.height ?? '—'} px
                </div>
                <div className="stat-pill">
                  DPI: {report.dpiX ? `${report.dpiX} × ${report.dpiY ?? report.dpiX}` : 'Not embedded'}
                </div>
                <div className="stat-pill">
                  Alpha: {report.hasAlpha === null ? 'Unknown' : report.hasAlpha ? 'Yes' : 'No'}
                </div>
                <div className="stat-pill">EXIF: {report.hasExif ? 'Yes' : 'No'}</div>
              </div>

              {report.entries.length > 0 ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Metadata Tag</th>
                        <th>Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.entries.map((entry, idx) => (
                        <tr key={`${entry.key}-${idx}`}>
                          <td>{entry.key}</td>
                          <td>{entry.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="field-hint">
                  No optional EXIF or text metadata tags were found inside this image.
                </div>
              )}
            </div>
          )}

          {operationId === 'image-dpi' && report && (
            <div data-testid="dpi-report">
              <div className="stats-row" style={{ marginBottom: '12px' }}>
                <div className="stat-pill">
                  Detected DPI:{' '}
                  {report.dpiX ? `${report.dpiX} × ${report.dpiY ?? report.dpiX} DPI` : 'Not set (default 72/96)'}
                </div>
                <div className="stat-pill">Source: {report.dpiSource}</div>
                <div className="stat-pill">
                  Pixels: {report.width ?? '—'} × {report.height ?? '—'}
                </div>
              </div>

              {report.width && report.height && (
                <div className="split-panes">
                  <div className="result-card">
                    <div className="result-label">
                      Print Size at Current DPI ({report.dpiX ?? 96} DPI)
                    </div>
                    {(() => {
                      const p = computePrintDimensions(report.width, report.height, report.dpiX ?? 96);
                      return (
                        <div className="field-hint">
                          {p.widthInches}&Prime; × {p.heightInches}&Prime; ({p.widthCm} × {p.heightCm} cm) •{' '}
                          {p.megapixels} MP
                        </div>
                      );
                    })()}
                  </div>
                  <div className="result-card">
                    <div className="result-label">Target Print Size ({targetDpi} DPI)</div>
                    {(() => {
                      const p = computePrintDimensions(report.width, report.height, targetDpi);
                      return (
                        <div className="field-hint">
                          {p.widthInches}&Prime; × {p.heightInches}&Prime; ({p.widthCm} × {p.heightCm} cm)
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {operationId === 'color-palette' && palette.length > 0 && (
            <div data-testid="palette-swatches">
              <div className="field-label" style={{ marginBottom: '10px' }}>
                Extracted Color Swatches ({palette.length})
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                  gap: '12px',
                }}
              >
                {palette.map((sw) => (
                  <div
                    key={sw.hex}
                    style={{
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-sm)',
                      overflow: 'hidden',
                      background: 'var(--bg-surface)',
                    }}
                  >
                    <div style={{ height: '64px', background: sw.hex }} />
                    <div style={{ padding: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{sw.hex}</strong>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 7px', fontSize: '0.75rem' }}
                          onClick={async () => {
                            await copyToClipboard(sw.hex);
                            setCopiedHex(sw.hex);
                          }}
                        >
                          <Copy size={12} aria-hidden="true" />
                          <span>{copiedHex === sw.hex ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <div className="field-sub">
                        rgb({sw.r}, {sw.g}, {sw.b}) • {sw.percentage}%
                      </div>
                      <div className="field-sub">{sw.hsl}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {operationId === 'heic-converter' && heicResults.length > 1 && (
            <div className="file-list" data-testid="heic-results">
              {heicResults.map((r) => (
                <div key={r.id} className="file-row">
                  <div className="file-meta">
                    <span className="file-name">{r.filename}</span>
                    <span className="file-sub">
                      From {r.sourceName} • {formatFileSize(r.blob.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => downloadBlob(r.blob, r.filename)}
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>Download Image</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      }
      resultSummary={
        operationId === 'contact-sheet' && sheetOutputBlob
          ? `Contact Sheet Ready (${sheetOutputType.toUpperCase()} • ${formatFileSize(sheetOutputBlob.size)})`
          : operationId === 'heic-converter' && heicResults.length === 1
            ? `${heicResults[0].filename} • ${formatFileSize(heicResults[0].blob.size)}`
            : operationId === 'heic-converter' && heicResults.length > 1
              ? `${heicResults.length} converted HEIC image(s) ready`
              : undefined
      }
      resultPanelTestId={
        operationId === 'contact-sheet'
          ? 'contact-sheet-output'
          : operationId === 'heic-converter' && heicResults.length === 1
            ? 'heic-results'
            : undefined
      }
      onDownload={
        operationId === 'contact-sheet' && sheetOutputBlob
          ? () => downloadBlob(sheetOutputBlob, `contact-sheet.${sheetOutputType}`)
          : operationId === 'heic-converter' && heicResults.length === 1
            ? () => downloadBlob(heicResults[0].blob, heicResults[0].filename)
            : operationId === 'heic-converter' && heicResults.length > 1
              ? () => void handleHeicDownloadAllZip()
              : undefined
      }
      downloadLabel={
        operationId === 'contact-sheet'
          ? sheetOutputType === 'pdf'
            ? 'Download PDF'
            : 'Download Image'
          : operationId === 'heic-converter' && heicResults.length > 1
            ? 'Download All (ZIP)'
            : 'Download Image'
      }
    />
  );

  const settingsPane = (
    <>
      {operationId === 'image-metadata' && (
        <div className="settings-group">
          <div className="settings-group-title">Privacy Actions</div>
          <p className="field-hint" style={{ margin: 0 }}>
            Inspect EXIF/GPS tags on the canvas, or re-encode pixels cleanly with all metadata stripped.
          </p>
          <div className="settings-actions-stack">
            {(report?.containerFormat === 'PNG' ||
              report?.containerFormat === 'JPEG' ||
              report?.containerFormat === 'WebP') && (
              <MorphDownloadButton
                label="Strip Metadata & Download Clean"
                downloadedLabel="Clean File Ready"
                fullWidth
                disabled={isProcessing}
                onDownload={handleStripMetadataDownload}
              />
            )}
            <button type="button" className="btn btn-secondary" onClick={handleReset}>
              Reset
            </button>
          </div>
        </div>
      )}

      {operationId === 'image-dpi' && (
        <div className="settings-group">
          <div className="settings-group-title">Print DPI Target</div>
          <div className="field-group">
            <label className="field-label" htmlFor="target-dpi-input">
              Embed / Update DPI ({report?.containerFormat === 'JPEG' ? 'JPEG' : 'PNG'})
            </label>
            <input
              id="target-dpi-input"
              type="number"
              min={1}
              max={2400}
              className="input-field"
              value={targetDpi}
              onChange={(e) => setTargetDpi(Math.max(1, Number(e.target.value) || 72))}
            />
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setTargetDpi(300)}
          >
            300 DPI (Print)
          </button>
          <div className="settings-actions-stack">
            <MorphDownloadButton
              label="Write DPI & Download"
              downloadedLabel="DPI Saved"
              fullWidth
              disabled={!report || (report.containerFormat !== 'PNG' && report.containerFormat !== 'JPEG')}
              onDownload={handleUpdateAndDownloadDpi}
            />
            <button type="button" className="btn btn-secondary" onClick={handleReset}>
              Reset
            </button>
          </div>
        </div>
      )}

      {operationId === 'color-palette' && (
        <>
          <div className="settings-group">
            <div className="settings-group-title">Quantization</div>
            <div className="field-group">
              <label className="field-label" htmlFor="palette-count">
                Colors to Extract ({paletteCount})
              </label>
              <input
                id="palette-count"
                type="range"
                className="range-slider"
                min={3}
                max={12}
                value={paletteCount}
                onChange={(e) => setPaletteCount(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="settings-group">
            <div className="settings-actions-stack">
              <MorphButton
                idleLabel="Extract Palette"
                loadingLabel="Extracting"
                successLabel="Palette Ready"
                errorLabel="Check Image"
                state={inspectMorphState}
                fullWidth
                onClick={() => void handleExtractPalette()}
              />
              {palette.length > 0 && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      try {
                        const blob = await buildPaletteCardPng(palette, singleFile?.name ?? 'Image');
                        downloadBlob(blob, 'color-palette.png');
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to export swatch PNG.');
                      }
                    }}
                  >
                    <Download size={15} aria-hidden="true" />
                    <span>Download Swatch PNG</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      const blob = new Blob([formatPaletteAsCss(palette)], { type: 'text/css' });
                      downloadBlob(blob, 'color-palette.css');
                    }}
                  >
                    Download CSS Variables
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(palette, null, 2)], {
                        type: 'application/json',
                      });
                      downloadBlob(blob, 'color-palette.json');
                    }}
                  >
                    Download JSON
                  </button>
                </>
              )}
              <button type="button" className="btn btn-secondary" onClick={handleReset}>
                Reset
              </button>
            </div>
          </div>
        </>
      )}

      {operationId === 'heic-converter' && (
        <>
          <div className="settings-group">
            <div className="settings-group-title">Conversion Output</div>
            <div className="field-group">
              <label className="field-label" htmlFor="heic-target-format">
                Target Format
              </label>
              <select
                id="heic-target-format"
                className="select-field"
                value={heicTargetFormat}
                onChange={(e) => setHeicTargetFormat(e.target.value as 'image/png' | 'image/jpeg')}
              >
                <option value="image/jpeg">JPEG (.jpg)</option>
                <option value="image/png">PNG (.png)</option>
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="heic-quality">
                JPEG Quality ({heicQuality}%)
              </label>
              <input
                id="heic-quality"
                type="range"
                className="range-slider"
                min={30}
                max={100}
                disabled={heicTargetFormat === 'image/png'}
                value={heicQuality}
                onChange={(e) => setHeicQuality(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="settings-group">
            <div className="settings-actions-stack">
              <MorphButton
                idleLabel="Convert HEIC Images"
                loadingLabel="Converting"
                successLabel="Converted"
                errorLabel="Check HEIC"
                state={inspectMorphState}
                fullWidth
                onClick={() => void handleConvertHeic()}
              />
              {heicResults.length > 1 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleHeicDownloadAllZip()}
                >
                  <Archive size={16} aria-hidden="true" />
                  <span>Download All ZIP</span>
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={handleReset}>
                Reset
              </button>
            </div>
            {isProcessing && (
              <div className="progress-bar-track" role="progressbar" aria-valuenow={progress}>
                <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
        </>
      )}

      {operationId === 'contact-sheet' && (
        <>
          <div className="settings-group">
            <div className="settings-group-title">Sheet Layout</div>
            <div className="field-group">
              <label className="field-label" htmlFor="sheet-title">
                Sheet Title
              </label>
              <input
                id="sheet-title"
                type="text"
                className="input-field"
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
              />
            </div>
            <div className="form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor="sheet-cols">
                  Columns
                </label>
                <input
                  id="sheet-cols"
                  type="number"
                  min={1}
                  max={6}
                  className="input-field"
                  value={sheetCols}
                  onChange={(e) => setSheetCols(Math.max(1, Math.min(6, Number(e.target.value) || 3)))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="sheet-bg">
                  Backdrop
                </label>
                <input
                  id="sheet-bg"
                  type="color"
                  className="input-field"
                  style={{ padding: '4px', height: '40px' }}
                  value={sheetBg}
                  onChange={(e) => setSheetBg(e.target.value)}
                />
              </div>
            </div>
            <div className="form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor="sheet-thumb-w">
                  Cell Width
                </label>
                <input
                  id="sheet-thumb-w"
                  type="number"
                  min={100}
                  max={500}
                  className="input-field"
                  value={sheetThumbW}
                  onChange={(e) => setSheetThumbW(Number(e.target.value) || 240)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="sheet-thumb-h">
                  Cell Height
                </label>
                <input
                  id="sheet-thumb-h"
                  type="number"
                  min={80}
                  max={500}
                  className="input-field"
                  value={sheetThumbH}
                  onChange={(e) => setSheetThumbH(Number(e.target.value) || 180)}
                />
              </div>
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={sheetLabels}
                onChange={(e) => setSheetLabels(e.target.checked)}
              />
              <span>Show Filename &amp; Size Captions</span>
            </label>
          </div>

          <div className="settings-group">
            <div className="settings-actions-stack">
              <MorphButton
                idleLabel="Generate PNG Contact Sheet"
                loadingLabel="Generating"
                successLabel="Sheet Ready"
                errorLabel="Check Images"
                state={inspectMorphState}
                fullWidth
                onClick={() => void handleBuildContactSheet('png')}
              />
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isProcessing}
                onClick={() => void handleBuildContactSheet('pdf')}
              >
                Generate PDF Contact Sheet
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleReset}>
                Reset
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );

  return <StudioWorkGrid settingsTitle="Tool Controls" center={centerPane} settings={settingsPane} />;
}
