# Phase 1E — Implementation Roadmap, Shared Architecture, Testing & Cross-Cutting Plans

---

## 1. Recommended Implementation Order (with Reasoning)

Before starting tool #1 of Phase 2, resolve the high/medium audit fixes on the shared platform (`src/App.tsx` hash `URIError` guard + `ErrorBoundary`, `numbers.ts` scientific-precision & comma-paste fix, `imageLogic.ts` `blob.type` verification, `PdfTool.tsx` dropzone drag-and-drop, CSS `:focus-visible` & contrast fix) so all 12 new tools inherit a rock-solid foundation.

| Order | Tool | Reasoning (Value, Risk, Dependencies & Reuse) |
|---|---|---|
| **0 (Pre-work)** | **Shared Core Upgrades + Existing Bug Fixes** | Extract `FileDropzone`, `ProgressBarWithCancel`, `ToolErrorBoundary`, and Worker helper; fix the 5 audit bugs from Phase 1B so no new tool repeats them. |
| **1** | **Image Crop Studio** | Zero new external dependencies; reuses `imageLogic.ts` & `FileDropzone`; immediate high user value; low risk. |
| **2** | **Image Metadata Inspector** | Tiny dependency (`exifr` ~45 kB MIT); high privacy appeal; reuses `validateImageFile` & Canvas stripping. |
| **3** | **PDF to Image** | Introduces `pdfjs-dist` + `jszip` in a shared Web Worker layer—once built and tested, `PDF Compressor`, `PDF Page Organizer`, `OCR`, `PDF to Word`, `Document Comparison`, and `Digital Signature Creator` all reuse this exact `pdfjs-dist` worker pipeline! |
| **4** | **PDF Page Organizer** | Extends `PdfTool.tsx` / `pdfLogic.ts` with `pdfjs-dist` thumbnails (built in Step 3) + `pdf-lib` rotation/delete/reorder. High demand, low risk once `pdfjs-dist` is integrated. |
| **5** | **PDF Compressor** | Reuses `pdfjs-dist` worker + `pdf-lib` + `ProgressBarWithCancel`; delivers one of the highest-traffic PDF utilities cleanly in-browser. |
| **6** | **Digital Signature Creator** | Reuses `pdfjs-dist` page preview + `pdf-lib` image embedding + `validateImageFile`; high user value, 100% private. |
| **7** | **Document Comparison** | Reuses `pdfjs-dist` text extraction + adds `diff` (`25 kB`) and `mammoth` (`120 kB`); straightforward worker diffing with zero server dependencies. |
| **8** | **OCR (Image/PDF to Text)** | Reuses `pdfjs-dist` rasterization + `validateImageFile`; adds `tesseract.js` WASM worker; heavier asset download (~4–15 MB language data), so better built after core PDF worker is proven. |
| **9** | **Invoice & Quotation Maker** | Standalone complex UI + `pdf-lib` + `@pdf-lib/fontkit` + Noto Unicode/RTL fonts + strict currency/tax arithmetic; high business value, zero external API risk. |
| **10** | **PDF to Word** | Reuses `pdfjs-dist` text/coordinate extraction + adds `docx` (`~250 kB` MIT); requires careful layout-heuristic tuning and clear fidelity messaging. |
| **11** | **Word to PDF** | **Pending user decision on Browser Best-Effort vs. Stateless LibreOffice Server.** Scheduled after `.docx` ecosystem (`mammoth`/`docx`/`jszip`) is established, or alongside backend provisioning if Option A is approved. |
| **12** | **Background Remover** | **Pending user decision on ONNX U²-Net browser-only vs. server-assisted** (and avoiding AGPL `@imgly/background-removal`). Largest ML runtime (`onnxruntime-web` + model weights) and highest mobile memory risk, so scheduled last after Worker + Cancel infrastructure is battle-tested. |

---

## 2. Technical Dependency & Shared Component Plan

### Shared Components to Extract (`src/components/`)
1. **`ToolErrorBoundary.tsx`**: Catches runtime render errors and lazy-chunk failures inside `<Suspense>`, displaying a user-friendly recovery card (`Retry` / `Back to All Tools`).
2. **`FileDropzone.tsx`**: Unified accessible drag-and-drop + click + keyboard (`Enter`/`Space`) file selector supporting `multiple`, `accept`, max-size pre-check, and visual dragging state. Replaces duplicate dropzones in `ImageConverter` and `PdfTool`.
3. **`ProgressStatus.tsx`**: Accessible `role="progressbar"` with percentage, current step text (e.g. `"Processing page 3 of 12..."`), and **Cancel** button wired to `AbortController`.
4. **`ResultDownloadCard.tsx`**: Consistent output summary + `Download` button + `CopyButton` slot.

### Shared Core Utilities & Web Worker Strategy (`src/utils/` & `src/workers/`)
- **`readValidatedTextFile(file, maxBytes)`**: Fatal UTF-8 decoding (`new TextDecoder('utf-8', { fatal: true })`) + binary null-byte detection.
- **`safeDownloadBlob(blob, filename)`**: Sanitizes filenames (`/[<>:"/\\|?*\x00-\x1F]/g` -> `_`), enforces valid MIME type, revokes URLs after `10000` ms or unmount.
- **Web Worker Strategy**:
  - Dedicated Vite module workers (`new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' })`) using typed request/response messages (`jobId`, `progress`, `cancel`, `result`, `error`).
  - Terminate worker immediately on **Cancel** click (`worker.terminate()`) so runaway OCR, ONNX inference, or huge PDF operations free CPU & RAM instantaneously!
  - Transfer `ArrayBuffer` via `Transferable` list (`postMessage(msg, [buffer])`) to avoid doubling peak memory during worker handoff.

---

## 3. Testing Strategy

- **Unit Tests (Vitest):** Pure logic modules (`*Logic.ts`), edge cases, boundary math (`1e-12`, currency penny rounding, `0`, negative/overflow), magic-byte spoofing, malformed headers, and range parsers.
- **Component Tests (React Testing Library + `userEvent`):** Form validation, accessible roles (`alert`, `progressbar`, `tablist`), Cancel button behavior, Reset clearing state & revoking Object URLs, Copy button payloads.
- **End-to-End Tests (Playwright):**
  - Expand `playwright.config.ts` projects to cover **Chromium Desktop (`1280x800`)**, **Pixel 5 Mobile (`390x844`)**, **Firefox Desktop**, and **WebKit Desktop** (installing `firefox` and `webkit` browsers in Phase 2).
  - Assert zero `console.error`, zero `pageerror`, zero failed network requests, and zero horizontal mobile overflow (`scrollWidth <= clientWidth`).
  - **Output Verification by Re-Parsing Downloads:**
    - *PDFs (`PDF Compressor`, `PDF Page Organizer`, `Digital Signature`, `Invoice`, `Word to PDF`):* Read downloaded `.pdf` bytes from `download.path()` and re-parse with `PDFDocument.load()` / `pdfjs-dist` to assert valid `%PDF-`, exact page count, rotation angles, smaller byte size (compressor), and presence of expected text/images.
    - *Images (`Crop Studio`, `Background Remover`, `PDF to Image`, `Metadata Strip`):* Read downloaded `.png`/`.jpg`/`.webp` bytes, verify magic-byte signature, load in browser `<img>` or Canvas to verify exact `width × height` and corner alpha `=== 0` (transparency), and re-run `exifr.parse()` to confirm stripped metadata is empty.
    - *DOCX (`PDF to Word`):* Read downloaded `.docx` via `jszip.loadAsync()` and parse `word/document.xml` to verify valid OOXML structure and expected text content.
    - *ZIP (`PDF to Image` multi-page):* Open with `jszip.loadAsync()` and validate every entry's image magic bytes.
- **Static Quality Gates:** `tsc -b --noEmit` (strict mode, no `any`), `eslint .` (0 errors/warnings), and `vite build`.

---

## 4. Cross-Cutting Plans

### Security & Privacy
- **Local-First Principle:** 10 of 12 new tools (plus all 5 existing tools) execute 100% in-browser with zero file uploads. If server-assisted processing is approved for `Word to PDF` (or optional `Background Remover` / `PDF to Word`), enforce explicit pre-upload consent banner, TLS, stateless RAM/tmp deletion immediately post-response, and rate/size caps.
- **Input Hardening:** Validate actual file magic bytes (`PNG`, `JPEG`, `WebP`, `PDF`, `ZIP/DOCX` `PK\x03\x04` + `[Content_Types].xml`), enforce byte limits + uncompressed ZIP size limits (ZIP bomb guard), and disable PDF.js JS evaluation (`isEvalSupported: false`).
- **XSS & Content Security Policy (CSP):** Never render parsed EXIF, PDF text, DOCX HTML, or diff lines with `dangerouslySetInnerHTML`. Ship strict CSP meta/headers (`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'self'`) once WASM workers (PDF.js / Tesseract / ONNX) are wired cleanly.

### SEO
- Replace `#tool=<id>` hash routing with clean path routes (`/tools/<slug>`) using History API or lightweight routing + Vite static route pre-rendering (`dist/tools/<slug>/index.html` fallback for static hosts).
- Update `<title>`, `<meta name="description">`, `<link rel="canonical">`, OpenGraph tags, and `Schema.org` `SoftwareApplication` JSON-LD per tool; generate `sitemap.xml` and `robots.txt` during build.

### Accessibility (WCAG 2.1 AA)
- Fix `--text-muted` contrast to `>= 4.5:1` (`#475569` light / `#cbd5e1` dark for hint/badge text).
- Add clear `:focus-visible` `2px solid var(--accent)` outlines to all interactive controls.
- Add `ArrowLeft`/`ArrowRight` keyboard navigation for `role="tablist"` and arrow-key crop-box nudging in `Image Crop Studio`.
- Announce async completion/errors via `aria-live="polite"` / `role="alert"`.

### Performance Budgets
- **Initial shell JS bundle:** `< 150 kB` gzipped (currently `84.37 kB` gzipped — preserve by keeping all heavy libraries lazy-loaded per tool!).
- **Lazy tool chunk budget:** Heavy engines (`pdfjs-dist`, `tesseract.js`, `onnxruntime-web`, `docx`, `mammoth`) MUST be dynamically imported inside the tool/worker and never bundled into `index.js`.
- **Main-thread responsiveness:** Any operation > 50 ms (PDF rendering/merging/compression, OCR, ONNX inference, > 100 KB diffs) MUST run in a Web Worker.
- **Mobile memory guard:** Enforce max file sizes (25 MB image / 50 MB PDF), max canvas dimension (`8192px` and max ~33 MP pixel area), and single-page sequential rendering rather than buffering all pages as full-res bitmaps simultaneously.
