# Phase 1B — Audit of Existing Tools & Shared Platform

All findings below are based on line-by-line code inspection and read-only execution probes via Vite SSR (`ssrLoadModule`) against the unmodified codebase.

---

## 0. Platform-Wide & Shared Utility Findings

| Severity | Location | Finding & Evidence |
|---|---|---|
| **High** | `src/App.tsx:26` | **Unhandled `URIError` crash on malformed URL hash:** `decodeURIComponent(hash.slice('#tool='.length))` is unguarded. Visiting `#tool=%E0%A4%A` throws an uncaught `URIError` during initial state initialization, crashing the entire app because no ErrorBoundary exists. |
| **High** | `index.html:1-17`, `src/App.tsx:56-63` | **SEO limitation from hash routing & static metadata:** Tools are addressed via `#tool=<id>` instead of crawlable paths (`/tools/percentage-calculator`), and `index.html` keeps a single static `<title>` and `<meta name="description">`. Search engines cannot index individual tool pages or per-tool metadata. |
| **Medium** | `src/utils/numbers.ts:14, 107-110` | **Copy-paste round-trip mismatch:** `formatCleanNumber()` formats values `>= 1000` with commas (e.g., `"1,500"`), but `parseStrictNumber()` rejects commas (`STRICT_NUMBER_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/`). Verified via probe: `parseStrictNumber('1,500', { label: 'Val' })` returns `{ ok: false, error: "Val must be a valid number." }`. Copying a result and pasting it back into any calculator fails. |
| **Medium** | `src/App.tsx:120-122` | **No React ErrorBoundary or lazy-load failure fallback:** An unexpected runtime error inside a tool (or offline chunk-fetch failure on `PdfTool`) unmounts the entire UI without a retry/reset boundary. |
| **Medium** | `src/styles/index.css:8, 102-115, 241-256, 340-358, 509-521, 631-645` | **Accessibility gaps:** (1) No explicit `:focus-visible` styles on buttons, nav items, tabs, pills, tool cards, or dropzones. (2) `--text-muted: #64748b` on `--bg-subtle: #f1f5f9` yields ~4.25:1 contrast, slightly below WCAG 2.1 AA (4.5:1) for small `.field-hint` (`0.78rem`) and `.nav-badge` (`0.72rem`) text. |
| **Low** | `src/utils/download.ts:18-20` | **Short Object URL revocation delay:** `setTimeout(..., 1000)` is short for slower mobile browsers or large 25–50 MB blobs; increasing to `10000` ms or tracking active download URLs reduces risk of premature revocation in WebKit. |
| **Low** | `playwright.config.ts:15-24` | **Browser matrix coverage gap:** Playwright tests run only on `Desktop Chrome` and `Pixel 5` (Chromium). Firefox and WebKit (Safari) are not tested. |

---

## 1. Percentage Calculator

- **Files:** `src/tools/percentage-calculator/percentageLogic.ts`, `src/tools/percentage-calculator/PercentageCalculator.tsx`
- **Actual Behavior vs. UI Claims:** Implements all 4 advertised tabs (`X% of Y`, `X is what % of Y`, `% Change`, `Add / Subtract %`) with real formulas and zero fake outputs.
- **Input Validation & Edge Cases:** Empty inputs, non-numeric text, Unicode numerals (`١٥`), overflow (`1e308 * 1e5`), negative percentage in `Add / Subtract %`, and division by zero (`Y = 0` in `what-percent`, `Initial = 0` in `percent-change`) are caught cleanly.
- **Output Accuracy (Verified via Probe):**
  - Normal: `15% of 200` -> `30` (exact).
  - **Medium (`src/utils/numbers.ts:86-94`, `percentageLogic.ts:65, 96, 128, 164`):** Fixed-decimal `roundToPrecision(raw, 8)` zeros out valid small results `< 5e-9`. Real probe output for `0.000001% of 0.01`: `{"ok":true,"numericValue":0,"formattedValue":"0","formulaText":"(0.000001 / 100) × 0.01 = 0"}` instead of `1e-10`.
  - **Medium (`PercentageCalculator.tsx:184`, `numbers.ts:107-110`):** Copying comma-formatted results (`1,500`) cannot be pasted back into calculator inputs.
- **Download Behavior:** N/A (copy-to-clipboard only).
- **Error Handling & UX:** Clear inline `ErrorBanner` with `role="alert"`. Reset clears both fields, direction, error, and result (`PercentageCalculator.tsx:91-97`).
- **Performance:** O(1) arithmetic; no main-thread blocking.
- **Mobile & Accessibility:** Responsive `.form-grid` (`index.css:451-455`), labeled inputs, `role="tablist"` / `aria-selected`. **Low:** Arrow-key roving tab navigation is not implemented on the `tablist`.
- **Tests & Gaps:** 5 unit tests (`percentageLogic.test.ts`), 3 component tests (`PercentageCalculator.test.tsx`), 2 E2E specs. Gaps: tiny sub-`1e-8` values, `100%` decrease boundary, Firefox/WebKit E2E.
- **Privacy:** 100% browser-only.

---

## 2. Unit Converter

- **Files:** `src/tools/unit-converter/unitLogic.ts`, `src/tools/unit-converter/UnitConverter.tsx`
- **Actual Behavior vs. UI Claims:** Accurately converts Length, Weight/Mass, Temperature, Digital Storage (SI & IEC), and Speed using international NIST/SI conversion constants.
- **Input Validation & Edge Cases:** Rejects negative Length, Mass, Storage, and Speed (`unitLogic.ts:35, 52, 79, 96`) and enforces physical absolute zero (`0 K`, `-273.15 °C`, `-459.67 °F` at `unitLogic.ts:128-145`).
- **Output Accuracy (Verified via Probe):**
  - `1 mi -> km`: `1.609344 km` (exact). `-273.16 °C -> K`: rejected cleanly.
  - **High (`src/tools/unit-converter/unitLogic.ts:219`):** Hardcoding `roundToPrecision(convertedRaw, 8)` causes severe underflow-to-zero on valid cross-scale conversions. Real probe outputs:
    - `convertUnits('storage', '1', 'b', 'tb')` -> **`0 TB`** (expected `1e-12 TB`).
    - `convertUnits('mass', '1', 'mg', 't')` -> **`0 t`** (expected `1e-9 t`).
  - **Medium (`UnitConverter.tsx:183`):** Copied values containing commas (`"1,609.344 km"`) cannot be pasted directly back into the input.
- **Download Behavior:** N/A (copy-to-clipboard only).
- **Error Handling & UX:** `Swap Units` swaps `fromUnitId` and `toUnitId` and re-converts automatically if input is non-empty (`UnitConverter.tsx:54-66`). Changing units auto-recalculates only if a previous `result` is present (`UnitConverter.tsx:68-80`), which is predictable.
- **Performance:** O(1) synchronous math.
- **Mobile & Accessibility:** Responsive grid and tabs; labeled `<select>` and `<input>`. **Low:** Missing `:focus-visible` outlines and tab arrow-key navigation.
- **Tests & Gaps:** 6 unit tests, 2 component tests, 2 E2E specs. Gap: cross-scale small-to-large unit conversions (`B -> TB`, `mg -> t`), extreme `1e-12` results.
- **Privacy:** 100% browser-only.

---

## 3. JSON & CSV Converter

- **Files:** `src/tools/json-csv/jsonCsvLogic.ts`, `src/tools/json-csv/JsonCsvConverter.tsx`
- **Actual Behavior vs. UI Claims:** Formats/minifies/validates JSON, converts JSON array/object to RFC-4180 CSV, and parses CSV to JSON with optional delimiter and type inference.
- **Input Validation & Edge Cases:**
  - Rejects empty inputs, invalid JSON syntax, non-object JSON arrays, unclosed CSV quotes, and rows exceeding header column count.
  - **Medium (`src/tools/json-csv/jsonCsvLogic.ts:216-220`):** `rows.filter((r) => !(r.length === 1 && r[0].trim() === ''))` silently drops valid quoted empty values (`""`) in single-column CSVs. Real probe output for `'name\n""\nAlice'`: `[{"name":"Alice"}]` instead of `[{"name":""},{"name":"Alice"}]`.
  - **Medium (`src/tools/json-csv/JsonCsvConverter.tsx:79-90`):** File upload relies on extension (`.json`, `.csv`, `.txt`) + `\u0000` check; non-UTF-8 binary files without `\u0000` or Windows-1252 files silently decode with replacement characters (``) because `file.text()` is non-fatal rather than `new TextDecoder('utf-8', { fatal: true })`.
  - **Low (`src/tools/json-csv/JsonCsvConverter.tsx:92`):** Manually clearing the textarea after uploading a file does not reset `sourceFilename` back to `'toolnest-output'`, so subsequent pasted data downloads under the old file's basename.
- **Output Accuracy (Verified via Probe):**
  - Nested objects in `JSON -> CSV` serialize cleanly via `JSON.stringify` (`[{"a":{"x":1},"b":"hi, \"there\""}]` -> `a,b\n"{""x"":1}","hi, ""there"""`).
- **Download Behavior:** Uses `downloadTextFile` (`JsonCsvConverter.tsx:101-106`) with `application/json;charset=utf-8` or `text/csv;charset=utf-8`. Clean.
- **Performance:** **Low/Medium (`JsonCsvConverter.tsx:38-60`)**: Synchronous on the main thread; 3–5 MB payloads can briefly block UI responsiveness.
- **Mobile & Accessibility:** `.split-panes` collapses to 1 column under `860px` (`index.css:760-762`). No drag-and-drop zone on the file loader (`JsonCsvConverter.tsx:203-220`).
- **Tests & Gaps:** 5 unit tests, 2 component tests, 2 E2E specs. Gaps: single-column CSV `""` row preservation, non-UTF-8 file rejection, semicolon/tab delimiter E2E test, 5 MB payload test.
- **Privacy:** 100% browser-only.

---

## 4. Image Converter & Compressor

- **Files:** `src/tools/image-converter/imageLogic.ts`, `src/tools/image-converter/ImageConverter.tsx`
- **Actual Behavior vs. UI Claims:** Converts between WebP, JPEG, and PNG, resizes pixels, adjusts quality (10–100%), previews before/after, and downloads output.
- **Input Validation & Edge Cases:**
  - Enforces `> 0` bytes, `<= 25 MB` (`fileValidation.ts:3`), and binary magic bytes (`PNG`, `JPEG`, `WebP` at `imageLogic.ts:48-62`). Rejects spoofed files (`fake.png` containing text).
  - **Medium (`src/tools/image-converter/ImageConverter.tsx:130-148`, `imageLogic.ts:131-137`):** Clearing `Width (px)` while `Maintain aspect ratio` is checked does not clear `Height (px)`; submitting then silently recomputes width from the stale height (`IMG_STALE_HEIGHT_CASE` probe returned `1920x1080` even though width was empty). Also typing non-integers or `0` leaves `Height` un-synced until Submit catches it.
- **Output Accuracy & Format Integrity:**
  - **High (`src/tools/image-converter/imageLogic.ts:257-272`):** `canvas.toBlob(cb, outputFormat, ...)` does **not verify `blob.type === outputFormat`**. On browsers or restricted environments where `image/webp` encoding is unsupported, `canvas.toBlob` silently falls back to `image/png`, causing ToolNest to serve PNG bytes inside a `.webp` filename (`buildConvertedImageFilename`).
- **Download Behavior:** Properly tracks and revokes all preview Object URLs via `activeUrlsRef` (`ImageConverter.tsx:53-73`) and `loadImageDimensions` (`imageLogic.ts:183-205`). Download revokes via `downloadBlob`.
- **Error Handling & UX:** Disables buttons during `isProcessing` (`ImageConverter.tsx:372, 381`), shows progress bar, displays honest size-change percentage (`smaller` or `larger`).
- **Performance:** **Medium (`imageLogic.ts:219-286`)**: Canvas decoding/resizing/encoding runs synchronously on the UI thread (no `OffscreenCanvas` Worker) and offers no Cancel button for multi-megapixel images on mobile.
- **Mobile & Accessibility:** Keyboard-accessible dropzone (`tabIndex={0}`, `Enter`/`Space` handler at `ImageConverter.tsx:248-256`). Missing `:focus-visible` indicator and no screen-reader status announcement on initial file load.
- **Tests & Gaps:** 4 unit tests, 3 component tests (with mocked Canvas/Image in jsdom), 2 real Chromium E2E specs verifying downloaded JPEG magic bytes (`FF D8 FF`). Gaps: real WebP conversion E2E check, `blob.type` mismatch check, > 25 MB limit test, WebKit/Safari compatibility check.
- **Privacy:** 100% browser-only; canvas re-encoding strips EXIF metadata (though UI does not explicitly note this).

---

## 5. PDF Merge & Split

- **Files:** `src/tools/pdf-tools/pdfLogic.ts`, `src/tools/pdf-tools/PdfTool.tsx`
- **Actual Behavior vs. UI Claims:** Merges 2+ PDFs with reordering and extracts page ranges into a new PDF locally in the browser.
- **Input Validation & Edge Cases:**
  - Checks `> 0` bytes, `<= 50 MB`, `%PDF-` header (`hasPdfMagicHeader`), and `PDFDocument.load(bytes, { ignoreEncryption: false })` (`pdfLogic.ts:27-88`), rejecting corrupted and encrypted PDFs cleanly.
  - **Medium (`src/tools/pdf-tools/PdfTool.tsx:62-69`):** In multi-file merge upload, encountering one invalid PDF aborts the loop and discards earlier valid files in the same selection without partial status reporting.
  - **Medium (`src/tools/pdf-tools/PdfTool.tsx:233-251, 331-349`):** Dropzone UI uses `.dropzone` class identically to ImageConverter, but lacks `onDragOver` / `onDrop` handlers—dragging and dropping a PDF does nothing!
- **Output Accuracy:** Verified via `pdf-lib` re-parsing in unit tests and Playwright E2E (`2 + 3 = 5` merged pages; `1, 3-4` of 4 pages = `3` pages).
- **Download Behavior:** Valid `application/pdf` Blob downloaded via `downloadBlob` with `toolnest-merged.pdf` or `<base>-extracted.pdf`.
- **Performance & Memory:**
  - **High (`src/tools/pdf-tools/pdfLogic.ts:186-243`):** `mergePdfFiles` and `splitPdfFile` run synchronously/on the main thread without a Web Worker or cancellation (`AbortController`). Furthermore, `LoadedPdfFile` (`pdfLogic.ts:9-14`) retains full `bytes: Uint8Array` in React state for every queued file (and retains `splitSource` bytes even after switching to Merge tab at `PdfTool.tsx:34, 44-49`). Merging multiple 40–50 MB PDFs can freeze the UI and exceed mobile browser tab memory limits.
- **Error Handling & UX:** Prevents double-submission with `isProcessing`; lazy-loaded via `React.lazy` (`registry.ts:8-10`) so `pdf-lib` (`443.08 kB`) does not bloat initial page load.
- **Mobile & Accessibility:** Mobile layout passes zero-overflow E2E; action buttons have descriptive `aria-label`s (`Move ... up`, `Remove ...`). Missing `:focus-visible` styling on dropzone and small action buttons.
- **Tests & Gaps:** 4 unit tests, 2 component tests, 2 E2E specs verifying downloaded PDF page counts. Gaps: encrypted PDF unit/E2E fixture test, drag-and-drop test, multi-file partial-invalid batch test, large-file memory/worker stress test.
- **Privacy:** 100% browser-only.
