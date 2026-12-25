# Phase 1D — Duplicate-Functionality & Overlap Report

Every proposed feature was compared against the existing 5 tools (`src/tools/*`) to avoid redundant tools, duplicated validation/upload logic, or confusing user choices.

---

## Overlap Matrix & Recommendations

### 1. `PDF Page Organizer` vs. Existing `PDF Merge & Split`
- **Existing Code Evidence:**
  - `src/tools/pdf-tools/PdfTool.tsx:31-35, 200-219` implements two tabs (`Merge PDFs` and `Split / Extract Pages`).
  - `src/tools/pdf-tools/PdfTool.tsx:94-111` already handles file-level reordering (`Move Up`, `Move Down`, `Remove`), while `src/tools/pdf-tools/pdfLogic.ts:27-88, 93-181, 186-243` handles `%PDF-` validation, `pdf-lib` page counting, page-range parsing, and `copyPages` assembly.
- **Overlap:** Both manipulate PDF page structure with `pdf-lib`. Having one separate tool for merging/splitting by page number and another separate tool for reordering/deleting/rotating pages visually creates confusion ("Which tool do I open to remove page 3 and merge another file?").
- **Recommendation:** **EXTEND the existing `PDF Merge & Split` tool** (or evolve its UI into a 3rd tab `"Organize Pages"` inside `PdfTool.tsx` / shared `pdfWorkspace` module) OR keep a single unified `"PDF Organizer, Merge & Split"` experience while keeping `"PDF Merge & Split"` alias/keywords searchable in `registry.ts`.
  - **Concrete Decision:** Add `"Organize Pages"` (visual thumbnails, rotate, delete, duplicate, drag/keyboard reorder) as a dedicated mode/tab sharing `validateAndLoadPdf` and `pdfLogic.ts` — **or** if kept as a separate card for SEO discovery, share 100% of `pdfLogic.ts`, `PdfDropzone`, and thumbnail rendering with zero duplicated `pdf-lib` code, and keep `Merge & Split` focused on quick multi-file concatenation/range extraction while `Page Organizer` handles single/multi-PDF visual page manipulation. **Recommended: Extend existing `PDF Merge & Split` first (avoiding two overlapping PDF structure tools), or route `#tool=pdf-page-organizer` / `/tools/pdf-page-organizer` cleanly to the Organize tab.**

---

### 2. `Image Crop Studio` vs. Existing `Image Converter & Compressor`
- **Existing Code Evidence:**
  - `src/tools/image-converter/ImageConverter.tsx:42-46, 288-365` provides format conversion (`WebP / JPEG / PNG`), quality compression (`10–100%`), pixel resizing (`targetWidth`, `targetHeight`), and aspect-ratio lock.
  - `src/tools/image-converter/imageLogic.ts:36-72, 183-286` already implements `validateImageFile`, `loadImageDimensions`, `MAX_CANVAS_DIMENSION` (8192px), and `convertImageViaCanvas`.
- **Overlap:** Both decode images, manipulate canvas dimensions, and export PNG/JPEG/WebP blobs.
- **Recommendation:** **BUILD A SEPARATE TOOL THAT REUSES SHARED IMAGE CORE (`imageLogic.ts` + `FileDropzone`) — do NOT duplicate format/compression controls as a full second converter.**
  - **Justification:** Interactive cropping (drag handles, aspect presets `1:1 / 16:9 / 4:5`, rotate/flip) requires a dedicated interactive canvas stage that would clutter `Image Converter & Compressor`'s fast batch/resize form. Keep `Image Crop Studio` focused on crop/rotate/flip + simple output format selection (`PNG / JPEG / WebP`) powered by an extended `convertImageViaCanvas` (adding optional `cropRect` and `rotationDeg` parameters) and shared `validateImageFile`.

---

### 3. `Image Metadata Inspector` vs. Existing `Image Converter & Compressor`
- **Existing Code Evidence:**
  - `src/tools/image-converter/imageLogic.ts:237-272` implicitly strips EXIF metadata when drawing to `<canvas>`, and `src/utils/fileValidation.ts:46-90` already reads leading header bytes (`detectImageSignature`).
- **Overlap:** Both validate image files and can produce a metadata-free image download.
- **Recommendation:** **KEEP SEPARATE, REUSE `validateImageFile` & `convertImageViaCanvas`.**
  - **Justification:** `Image Metadata Inspector` is an inspection & privacy audit tool (`exifr` tag parser showing camera/GPS/XMP data), whereas `Image Converter & Compressor` is a format/size optimization workflow. The `"Strip All Metadata & Download"` button in `Image Metadata Inspector` reuses `convertImageViaCanvas` directly instead of reimplementing canvas encoding.

---

### 4. `PDF Compressor` vs. Existing `PDF Merge & Split` & `Image Converter`
- **Existing Code Evidence:**
  - `src/tools/pdf-tools/pdfLogic.ts:27-88` (`validateAndLoadPdf`, `MAX_PDF_FILE_BYTES`) and `src/utils/fileValidation.ts:95-102` (`hasPdfMagicHeader`).
- **Overlap:** Shares PDF validation, `%PDF-` header checks, encrypted-PDF rejection, and `downloadBlob`. No functional overlap with Merge/Split (which neither downsamples images nor recompresses streams).
- **Recommendation:** **KEEP SEPARATE, REUSE `validateAndLoadPdf` & shared `PdfWorker` / `FileDropzone` / `ProgressBar`.**

---

### 5. `PDF to Image` vs. Existing `Image Converter & Compressor`
- **Existing Code Evidence:**
  - `src/tools/image-converter/imageLogic.ts:149-161` (`getExtensionForFormat`, `TargetImageFormat`) and `src/utils/download.ts:5-21` (`downloadBlob`).
- **Overlap:** Shares output image format types (`PNG / JPEG / WebP`) and `downloadBlob`. Source input is completely different (PDF page rendering via `pdfjs-dist` vs. raster image re-encoding).
- **Recommendation:** **KEEP SEPARATE, REUSE `TargetImageFormat`, `getExtensionForFormat`, `hasPdfMagicHeader`, and `downloadBlob`.**

---

### 6. `OCR (Image/PDF to Text)` vs. Existing `Image Converter` & `PDF Merge & Split`
- **Existing Code Evidence:** `validateImageFile` (`imageLogic.ts:36-72`), `hasPdfMagicHeader` (`fileValidation.ts:95-102`), `CopyButton.tsx`, `downloadTextFile` (`download.ts:26-33`).
- **Overlap:** Input validation only; OCR extraction (`tesseract.js`) is distinct from format conversion or page merging.
- **Recommendation:** **KEEP SEPARATE, REUSE `validateImageFile`, `hasPdfMagicHeader`, `CopyButton`, and `downloadTextFile`.**

---

### 7. `Digital Signature Creator` vs. Existing `PDF Merge & Split` & `Image Converter`
- **Existing Code Evidence:** `validateAndLoadPdf` (`pdfLogic.ts:27-88`), `validateImageFile` (`imageLogic.ts:36-72`), `downloadBlob`.
- **Overlap:** Uses `pdf-lib` to modify a PDF and `PNG` image validation for uploaded signature stamps, but signature drawing/typing and coordinate placement on PDF pages is a distinct workflow.
- **Recommendation:** **KEEP SEPARATE, REUSE `validateAndLoadPdf`, `validateImageFile`, and `downloadBlob`.**

---

### 8. `Document Comparison` vs. Existing `JSON & CSV Converter`
- **Existing Code Evidence:** `src/tools/json-csv/JsonCsvConverter.tsx:62-99` (text file size limit `MAX_TEXT_FILE_BYTES = 5 MB`, null-byte check) and `CopyButton.tsx`.
- **Overlap:** Both accept text/`.json`/`.csv`/`.txt` uploads and display side-by-side `.split-panes` (`index.css:709-713`).
- **Recommendation:** **KEEP SEPARATE, EXTRACT shared `readValidatedTextFile` utility** (with fatal UTF-8 decoding) so both `JsonCsvConverter` and `Document Comparison` share strict text-file validation.

---

### 9. Remaining Tools (`Background Remover`, `Word to PDF`, `PDF to Word`, `Invoice & Quotation Maker`)
- **Overlap:** Share only platform primitives (`FileDropzone`, `ProgressStatus` with Cancel, `ErrorBanner`, `CopyButton`, `downloadBlob`, `validateImageFile`, `validateAndLoadPdf`, `numbers.ts` rounding). No functional duplication with any existing tool.
- **Recommendation:** **KEEP SEPARATE, BUILD ON SHARED PLATFORM COMPONENTS.**
