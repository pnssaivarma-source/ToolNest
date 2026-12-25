# Phase 1C — Plan for the 12 New Tools & Dependency Review

---

## Summary Matrix: Processing Location & Fidelity Decisions

| # | Tool | Category | Processing Location | Commercial License Safe? | Honest Fidelity / Quality Note |
|---|---|---|---|---|---|
| 1 | **PDF Compressor** | PDF | **Browser-only** | Yes (`pdf-lib` MIT + `pdfjs-dist` Apache-2.0) | Strong compression on scanned/image-heavy PDFs via raster/image re-encoding; vector/text-only PDFs see modest savings; rasterizing pages flattens selectable text unless disclosed as `"Rasterize & Compress"` mode. |
| 2 | **PDF to Image** | PDF | **Browser-only** | Yes (`pdfjs-dist` Apache-2.0 + `jszip` MIT) | High fidelity via Mozilla PDF.js Web Worker rendering to PNG/JPEG/WebP. |
| 3 | **PDF Page Organizer** | PDF | **Browser-only** | Yes (`pdf-lib` MIT + `pdfjs-dist` Apache-2.0) | High fidelity lossless reorder, rotate, delete, duplicate (see Overlap Report 1D). |
| 4 | **OCR (Image/PDF to Text)** | PDF / OCR | **Browser-only (MVP)** | Yes (`tesseract.js` Apache-2.0 + `pdfjs-dist` Apache-2.0) | Good (90–98%) on clean, high-DPI printed text; weaker on handwriting, heavy skew, or complex multi-column tables; requires fetching ~4–15 MB language traineddata (self-hostable). |
| 5 | **Background Remover** | Image | **Browser-only (U²-Net ONNX) or Server-assisted (Flagged)** | **See License Warning** (`@imgly/background-removal` is **AGPL-3.0**; `RMBG-1.4` is **Non-Commercial**) | Browser-only MIT/Apache-2.0 path (`onnxruntime-web` MIT + `u2netp` Apache-2.0 ~4.7 MB) works offline & privately, but edge hair/glass accuracy trails cloud/GPU models; server-assisted option flagged for user decision. |
| 6 | **Image Crop Studio** | Image | **Browser-only** | Yes (Native HTML5 Canvas + Pointer Events) | High fidelity pixel-accurate crop, aspect presets, rotate, flip. |
| 7 | **Image Metadata Inspector** | Image | **Browser-only** | Yes (`exifr` MIT) | High fidelity EXIF/IPTC/XMP/GPS/ICC inspection + lossless/re-encoded strip option. |
| 8 | **Word to PDF** | Documents | **Flagged: Server-assisted (LibreOffice) vs. Browser Best-Effort** | Yes (`mammoth` BSD-2 / `docx-preview` Apache-2.0; LibreOffice MPL-2.0 server) | **Browser-only cannot match MS Word layout** (tables, headers/footers, pagination, custom fonts diverge). High-fidelity `.docx → .pdf` requires stateless LibreOffice headless server; flagged for user approval. |
| 9 | **PDF to Word** | Documents | **Browser-only (Best-Effort MVP) or Server-assisted (Flagged)** | Yes (`pdfjs-dist` Apache-2.0 + `docx` MIT) | **PDF is fixed-position, not reflowable.** Browser extraction reconstructs readable paragraphs/headings/images cleanly, but complex multi-column layouts & nested tables lose exact formatting. |
| 10 | **Document Comparison** | Documents | **Browser-only** | Yes (`diff` BSD-3-Clause + `pdfjs-dist` + `mammoth`) | **Text/semantic diff** (line & word diff) across `.txt`, `.md`, `.json`, `.csv`, `.docx`, `.pdf`. Does not perform visual layout diff in MVP. |
| 11 | **Invoice & Quotation Maker** | Documents | **Browser-only** | Yes (`pdf-lib` MIT + `@pdf-lib/fontkit` MIT + Noto fonts SIL OFL) | High fidelity printable PDF invoices/quotes with multi-currency, configurable taxes, locale formatting, and RTL/multi-script support. |
| 12 | **Digital Signature Creator** | Documents / PDF | **Browser-only (Visual E-Signature MVP)** | Yes (`pdf-lib` MIT + Canvas) | **Recommended: Visual signature placement** (drawn/typed/uploaded PNG stamped on PDF) with explicit disclosure that it is not CA-certified cryptographic PAdES signing. |

---

## Detailed Tool Specifications

### 1. PDF Compressor
- **Purpose:** Reduce PDF file size for email attachments, web portals, and archiving.
- **Target Audience:** Students, job applicants, office teams, legal/finance professionals.
- **Features:**
  - *MVP:* Presets (`Low / Medium / High compression`), target DPI (`72 / 120 / 150 DPI`) and JPEG quality slider, structural re-save (`useObjectStreams: true`, strip unused metadata), honest warning when rasterizing flattens selectable text, before/after size comparison, cancellation support.
  - *Later:* Selective embedded-image-only recompression (preserving vector text while downsampling embedded XObject bitmaps inside `pdf-lib`).
- **Technical Approach:** Run in a Web Worker. Mode A (`Structural Cleanup`) re-saves via `pdf-lib` with object streams and metadata stripping. Mode B (`Balanced / Strong Rasterize`) renders pages via `pdfjs-dist` (`OffscreenCanvas` / worker bitmap) and embeds compressed JPEG pages via `pdf-lib`. AbortController cancels between pages. Always verify compressed output is strictly smaller before offering or clearly label if compression did not reduce size.
- **Dependencies:** `pdf-lib` (`1.17.1`, MIT, already installed), `pdfjs-dist` (`^4.10.38`, Apache-2.0, ~1.8 MB lazy worker/chunk, actively maintained by Mozilla).
- **Supported Formats:** Input `.pdf` (non-encrypted); Output `.pdf`.
- **Known Limitations:** Already-compressed text-only PDFs may not shrink without rasterization; rasterization removes selectable text and hyperlinks (must be explicitly stated in UI before processing).
- **Security Considerations:** Reject empty, > 50 MB, missing `%PDF-`, and encrypted PDFs; strip optional metadata cleanly; process 100% locally.
- **Test Cases & Fixtures:** Programmatically generated multi-page PDF with large embedded PNG/uncompressed bitmap (`pdf-lib`), text-only PDF (verify honest handling when size doesn't shrink), corrupted/encrypted PDF, cancellation mid-compression, re-parse downloaded PDF with `pdf-lib` to verify exact page count and smaller byte size.

---

### 2. PDF to Image
- **Purpose:** Convert each PDF page into high-resolution PNG, JPEG, or WebP images.
- **Target Audience:** Designers, educators, social media managers, documentation writers.
- **Features:**
  - *MVP:* Format selector (`PNG`, `JPEG`, `WebP`), DPI/scale selector (`1x / 72 DPI`, `2x / 144 DPI`, `3x / 216 DPI`), page range filter (`1-3, 5` reusing `parsePageRanges`), per-page preview thumbnails, single-page download or multi-page ZIP download, cancellation.
  - *Later:* Transparent background option for PNG.
- **Technical Approach:** Render PDF pages sequentially in a Web Worker using `pdfjs-dist` onto `OffscreenCanvas` (or fallback main-thread canvas), encode to requested MIME type (verifying `blob.type`), package multiple images with `jszip` (`type: 'blob'`), revoke all preview Object URLs cleanly.
- **Dependencies:** `pdfjs-dist` (`^4.10.38`, Apache-2.0, lazy), `jszip` (`^3.10.1`, **MIT** option of dual MIT/GPLv3, ~95 kB min, stable).
- **Supported Formats:** Input `.pdf`; Output `.png`, `.jpg`, `.webp`, or `.zip`.
- **Known Limitations:** Very high DPI (3x+) on huge architectural/poster PDFs can hit mobile canvas memory caps (guard max canvas dimensions at `8192px` or pixel area cap).
- **Security Considerations:** Magic-byte validation on PDF; disable PDF.js JavaScript execution (`isEvalSupported: false`); 100% local processing.
- **Test Cases & Fixtures:** Generated 3-page PDF -> export PNG & JPEG, verify downloaded single image magic bytes (`89 50 4E 47` / `FF D8 FF`) and multi-page ZIP archive contents (`jszip.loadAsync` checking 3 valid image files), invalid page range, encrypted PDF, cancellation.

---

### 3. PDF Page Organizer
- **Purpose:** Visually inspect thumbnails of a PDF's pages to reorder, rotate (90°/180°/270°), duplicate, or delete pages, or combine pages across multiple PDFs.
- **Target Audience:** Operations teams, students, legal/administrative staff.
- **Features:**
  - *MVP:* Page thumbnail grid, drag/button reorder (`Move Left/Right`), rotate clockwise/counter-clockwise, delete page (prevent deleting last remaining page), duplicate page, export organized PDF.
  - *Later:* Insert pages from a second PDF at any position.
- **Technical Approach:** Render low-res thumbnails lazily (`0.4x` scale via `pdfjs-dist` IntersectionObserver) while applying non-destructive page operations (`copyPages`, `setRotation(degrees(...))`) via `pdf-lib` in a Web Worker on export. *(Note: See Phase 1D for overlap resolution with existing `PDF Merge & Split`.)*
- **Dependencies:** `pdf-lib` (`1.17.1`, MIT), `pdfjs-dist` (`^4.10.38`, Apache-2.0).
- **Supported Formats:** Input `.pdf`; Output `.pdf`.
- **Known Limitations:** Thumbnail rendering on 100+ page PDFs requires virtualized/lazy rendering to stay within mobile RAM.
- **Security Considerations:** Local-only; encrypted PDFs rejected; memory released on Reset/unmount.
- **Test Cases & Fixtures:** Generated 4-page PDF with distinct page sizes/labels -> rotate page 2 by 90°, delete page 3, move page 4 to position 1 -> re-parse downloaded PDF with `pdf-lib` to assert 3 pages, rotated angle `90`, and preserved page dimensions.

---

### 4. OCR (Image/PDF to Text)
- **Purpose:** Extract editable text from scanned images and non-selectable/scanned PDFs.
- **Target Audience:** Researchers, students, office workers, accessibility users.
- **Features:**
  - *MVP:* Supports PNG/JPEG/WebP and PDF (via `pdfjs-dist` page rasterization), language selector (English + major global scripts loaded on demand), real per-page progress + Cancel button, confidence score display, Copy Text, Download `.txt`.
  - *Later:* Batch multi-image OCR, searchable PDF layer export.
- **Technical Approach:** **Browser-only MVP** using `tesseract.js` Web Worker + WASM (`pdfjs-dist` renders PDF pages at `2.0x` scale to image buffers fed to Tesseract). Clearly inform users when downloading a language pack (~4–15 MB) from CDN (or self-hosted static `/tessdata/` assets for zero third-party requests!).
- **Dependencies:** `tesseract.js` (`^5.1.1` / `^6.0.0`, Apache-2.0, ~100 kB JS wrapper + lazy WASM/traineddata, actively maintained), `pdfjs-dist` (`^4.10.38`, Apache-2.0).
- **Supported Formats:** Input `.png`, `.jpg`, `.webp`, `.pdf`; Output plain text (`.txt`) + clipboard.
- **Known Limitations (Plainly Stated):** Accuracy degrades on handwritten notes, skewed scans, low-DPI screenshots (< 150 DPI), or complex multi-column tables compared to cloud Vision OCR; first run per language requires downloading traineddata.
- **Security Considerations:** Zero file bytes leave the browser. If traineddata is self-hosted under `/public/tessdata/`, zero external network requests occur at all.
- **Test Cases & Fixtures:** Programmatically rendered PNG/PDF containing crisp sans-serif text (`"ToolNest OCR Verification 2026"`) -> verify extracted text matches expected string, empty/blank image returns honest `"No readable text detected"` message, corrupted file rejected, cancellation terminates Tesseract worker cleanly.

---

### 5. Background Remover
- **Purpose:** Remove image backgrounds cleanly and export transparent PNGs (or solid-color backdrops).
- **Target Audience:** E-commerce sellers, marketers, designers, content creators.
- **Features:**
  - *MVP:* Automatic foreground segmentation mask, transparent PNG export, solid color background replacement, before/after slider/side-by-side preview, Cancel support.
  - *Later:* Manual brush refine (erase/restore mask edges).
- **Processing Location & Critical License Analysis (Flagged for Decision):**
  - **CRITICAL LICENSE BLOCKER:** `@imgly/background-removal` is licensed under **AGPL-3.0**, which is unsuitable for commercial closed-source distribution without a paid IMG.LY commercial license. Similarly, `briaai/RMBG-1.4` weights carry a **non-commercial license**.
  - **Commercial-Safe Option A (Browser-Only):** `onnxruntime-web` (`^1.20.x`, **MIT**, ~3 MB WASM) + **U²-Net / U2NetP** (**Apache-2.0**, `u2netp.onnx` ~4.7 MB cached in IndexedDB/Cache API). Runs 100% locally with zero server costs and full privacy. *Fidelity limit:* Good on clear subjects/products, softer edges on fine hair, transparent glass, or busy backgrounds.
  - **Commercial-Safe Option B (Server-Assisted Opt-In):** Self-hosted stateless inference service running Apache-2.0/MIT models (e.g. U²-Net full / BiRefNet Apache-2.0) on GPU/CPU. *User disclosure required:* `"Your image will be sent securely to ToolNest servers for AI background removal and deleted immediately after processing."`
  - **Recommendation:** Start with **Option A (`onnxruntime-web` + Apache-2.0 `u2netp.onnx` self-hosted)** for privacy and zero server cost, and document the fidelity boundary honestly; flag Option B if studio-grade hair/product cutouts are required.
- **Supported Formats:** Input `.png`, `.jpg`, `.webp`; Output `.png` (with alpha channel) or `.webp`.
- **Known Limitations:** First run downloads ~4.7 MB ONNX model; large images downscaled internally for inference mask then upscaled back to original dimensions.
- **Security Considerations:** Magic-byte validation; max 25 MB; if Option A is chosen, 100% local processing.
- **Test Cases & Fixtures:** Synthetic high-contrast foreground square/circle on solid background -> verify alpha channel pixels at corners become `alpha === 0` while center subject remains `alpha === 255`; corrupted file rejection; WebGL/WebGPU fallback to WASM; downloaded PNG magic bytes + transparency verification.

---

### 6. Image Crop Studio
- **Purpose:** Interactively crop, straighten/rotate (90°/180°/270°), and flip images with aspect-ratio presets.
- **Target Audience:** Social media users, bloggers, web developers, photographers.
- **Features:**
  - *MVP:* Interactive pointer + keyboard-accessible crop rectangle, presets (`Free`, `1:1`, `16:9`, `4:3`, `4:5`), exact numeric X/Y/W/H inputs, 90° rotate & horizontal/vertical flip, export in PNG/JPEG/WebP.
  - *Later:* Free-angle straightening & circular avatar mask.
- **Technical Approach:** Pure browser Canvas + React pointer events (`onPointerDown/Move/Up` with `setPointerCapture`) + keyboard arrow nudging for accessibility. Reuses `validateImageFile`, `loadImageDimensions`, and `convertImageViaCanvas` (extended with source crop rect `sx, sy, sw, sh` + rotation transform).
- **Dependencies:** None beyond React + existing `imageLogic.ts` helpers (0 kB added dependency!).
- **Supported Formats:** Input `.png`, `.jpg`, `.webp`; Output `.png`, `.jpg`, `.webp`.
- **Known Limitations:** Canvas export strips EXIF metadata (disclosed to user).
- **Security Considerations:** Local-only; clamp crop rect strictly inside `[0, width]` / `[0, height]` and cap output at `MAX_CANVAS_DIMENSION` (8192px).
- **Test Cases & Fixtures:** 100×60 PNG -> crop `x=10, y=10, w=40, h=20` -> verify downloaded PNG decodes to exact `40×20` dimensions and pixel color at `(0,0)` matches `(10,10)` of original; reject out-of-bounds/zero crop dimensions.

---

### 7. Image Metadata Inspector
- **Purpose:** Inspect hidden EXIF, GPS, camera settings, IPTC, XMP, and ICC metadata inside photos, and optionally strip all metadata for privacy before sharing.
- **Target Audience:** Privacy-conscious users, journalists, photographers, QA engineers.
- **Features:**
  - *MVP:* Structured grouped table (Camera/Exposure, Dimensions/Color, Date/Time, GPS Coordinates + readable lat/lng without auto-loading external map tiles for privacy!), Copy JSON metadata report, **"Strip All Metadata & Download Clean Copy"** button.
  - *Later:* Lossless JPEG segment stripping (APP1–APP15 marker removal without JPEG re-encoding).
- **Technical Approach:** Parse headers locally using `exifr` (`7.1.3`, MIT, ~45 kB). To strip metadata reliably across PNG/JPEG/WebP in MVP, decode and re-encode clean pixels via Canvas (disclosing that re-encoding strips EXIF/XMP/GPS/ICC); optionally implement lossless JPEG `APPn` marker stripping later.
- **Dependencies:** `exifr` (`^7.1.3`, MIT, ~45 kB min, actively maintained, zero dependencies).
- **Supported Formats:** Input `.jpg`, `.jpeg`, `.png`, `.webp` (and read-only `.tiff`/`.heic` metadata inspection if supported by `exifr`, clearly labeled).
- **Known Limitations:** PNG/WebP often contain minimal or no EXIF metadata (show `"No EXIF/GPS metadata found — this image is clean"` honestly rather than an empty error); Canvas stripping re-encodes lossy JPEG at selected quality.
- **Security Considerations:** Escape/render all EXIF string tags as plain React text (never `dangerouslySetInnerHTML`) to prevent XSS from maliciously crafted EXIF `ImageDescription`/`UserComment` payloads! Never auto-ping external map APIs with user GPS coordinates!
- **Test Cases & Fixtures:** Synthetic JPEG containing crafted EXIF (`Make: "ToolNestCam"`, `ImageDescription: "<script>alert(1)</script>"`, GPS tags) -> verify parsed values render safely as escaped text, Strip button produces valid JPEG whose re-parsed `exifr.parse()` returns `undefined`/empty metadata!

---

### 8. Word to PDF (`.docx` → `.pdf`) — **Flagged for Processing Location Decision**
- **Purpose:** Convert Microsoft Word documents (`.docx`) into shareable PDFs.
- **Target Audience:** Job seekers, businesses, students, legal/admin users.
- **Processing Location & Honesty Analysis (Flagged):**
  - **Cannot reach true Word fidelity in browser-only JS:** Browser libraries (`mammoth` BSD-2-Clause or `docx-preview` Apache-2.0) convert `.docx` XML to HTML/CSS, which then must be rasterized (`html2canvas` / print) or manually drawn into `pdf-lib`. Complex Word tables, floating images, multi-column sections, page headers/footers, SmartArt, and proprietary fonts (Calibri/Cambria) **will shift pagination and layout**.
  - **Option A (Server-Assisted — Recommended for Real Fidelity):** Stateless conversion microservice running **LibreOffice (`soffice --headless --convert-to pdf`)** (MPL-2.0) in a sandboxed container (no macros enabled, `--norestore`, network disabled inside container, file deleted immediately after response). *User Disclosure:* `"To preserve Word formatting accurately, your .docx file is converted on our stateless server and deleted immediately after conversion."`
  - **Option B (Browser-Only Best-Effort):** `docx-preview` + browser paged rendering/Canvas export, explicitly badged **"Best-Effort Browser Preview Export (simple documents only; complex tables/headers may shift)"**.
- **Features:**
  - *MVP:* `.docx` ZIP + `[Content_Types].xml` validation (reject legacy binary `.doc` or spoofed ZIPs cleanly), page size (`A4` / `Letter`), conversion progress, valid `.pdf` download.
  - *Later:* Batch conversion.
- **Dependencies:**
  - *Option A:* Minimal Node/Express or Fastify stateless API + LibreOffice headless (`MPL-2.0`).
  - *Option B:* `mammoth` (`^1.8.0`, BSD-2-Clause, ~120 kB) or `docx-preview` (`^0.3.x`, Apache-2.0, ~85 kB) + `jszip` (MIT).
- **Supported Formats:** `.docx` (OOXML) -> `.pdf` (explicitly reject `.doc` OLE2 binary with helpful guidance).
- **Security Considerations:** If `.docx` is parsed in browser or server: guard against **ZIP bombs** (check uncompressed XML size limit <= 50 MB), **XXE** (use safe XML parser without external entity resolution), and **macro/OLE execution** (LibreOffice `--headless` sandboxed without internet/macros).
- **Test Cases & Fixtures:** Generated `.docx` fixture (`docx` library) with headings, bold/italic, table, Unicode text -> convert -> re-parse output `.pdf` with `pdf-lib`/`pdfjs-dist` to verify non-empty valid PDF, page count >= 1, and extracted text contains expected document strings.

---

### 9. PDF to Word (`.pdf` → `.docx`)
- **Purpose:** Turn PDF documents into editable `.docx` files.
- **Target Audience:** Office staff, researchers, students editing legacy reports.
- **Processing Location & Fidelity Verdict:**
  - **PDF is a fixed-coordinate visual stream, not a semantic document.** Even commercial converters infer paragraphs/tables heuristically.
  - **Browser-Only MVP (Recommended for Privacy + Simplicity):** Use `pdfjs-dist` (`getTextContent()` with `transform` X/Y coordinates and font heights) to group lines into paragraphs/headings by Y-gap and font-size heuristics, extract embedded page images (or fallback page snapshot option), and assemble a clean, valid OOXML `.docx` via `docx` (MIT). *Explicit UI Notice:* `"Extracts editable text and basic structure locally. Complex multi-column layouts, forms, and intricate tables may simplify to linear paragraphs."`
  - **Server-Assisted Alternative (Flagged):** Python `pdf2docx` (MIT) or LibreOffice Draw export for tighter visual-box layout reconstruction if higher layout preservation is prioritized over zero-upload privacy.
- **Features:**
  - *MVP:* Page range selection, `Text Flow Mode` (editable paragraphs/headings), progress + Cancel, `.docx` download.
  - *Later:* Heuristic table-grid detection & embedded image extraction.
- **Dependencies:** `pdfjs-dist` (`^4.10.38`, Apache-2.0), `docx` (`^9.x`, MIT, ~250 kB lazy chunk, actively maintained).
- **Supported Formats:** Input `.pdf` (text-based; detect scanned image-only PDFs with 0 text items and suggest our **OCR** tool honestly!); Output `.docx`.
- **Security Considerations:** Local processing; reject encrypted/corrupted PDFs; detect scanned PDFs (0 extracted characters -> warn user cleanly instead of downloading a blank `.docx`!).
- **Test Cases & Fixtures:** Generated text PDF (`pdf-lib` with known heading & body text) -> convert to `.docx` -> re-parse downloaded `.docx` with `jszip` + XML inspection to verify valid `word/document.xml` contains exact expected text; scanned image-only PDF triggers honest `"No selectable text found — try OCR"` warning.

---

### 10. Document Comparison
- **Purpose:** Highlight additions, deletions, and changes between two documents side by side.
- **Target Audience:** Writers, legal reviewers, developers, editors.
- **Scope Definition (Text Diff vs. Layout Diff):**
  - **MVP = Semantic Text Diff (Line & Word level)**, NOT visual pixel/layout diff. Clearly state in UI: `"Compares extracted text line-by-line and word-by-word (formatting/layout styles are not compared)."`
- **Supported Formats:** Direct paste/upload for `.txt`, `.md`, `.json`, `.csv`, `.docx` (text extracted via `mammoth.extractRawText`), and `.pdf` (page-by-page text extracted via `pdfjs-dist`).
- **Features:**
  - *MVP:* Two input panes (paste or upload file), side-by-side & unified diff views, ignore whitespace / ignore case toggles, summary counts (`+added`, `-removed`, `unchanged`), Copy/Download `.diff` or HTML/text report.
  - *Later:* PDF visual page overlay diff (rendering two PDFs to canvases and highlighting pixel differences).
- **Technical Approach:** `diff` (`7.0.0`, BSD-3-Clause, ~25 kB) running in a Web Worker for large texts (> 100 KB) so Myers diff never freezes the UI.
- **Dependencies:** `diff` (`^7.0.0`, BSD-3-Clause), `mammoth` (`^1.8.0`, BSD-2-Clause, lazy), `pdfjs-dist` (`^4.10.38`, Apache-2.0, lazy).
- **Known Limitations:** Scanned image-only PDFs without selectable text cannot be text-diffed without OCR first (detect and notify user cleanly).
- **Security Considerations:** 100% browser-only; render diff tokens as React text spans (no raw HTML injection); cap text size at 5 MB per side.
- **Test Cases & Fixtures:** Identical docs (0 diffs), multi-line insertion/deletion/modification, Unicode & RTL text diff, two `.docx` fixtures and two `.pdf` fixtures -> verify accurate diff counts and downloaded diff report content.

---

### 11. Invoice & Quotation Maker
- **Purpose:** Create accurate, tax-compliant PDF invoices and quotations locally for global freelancers and SMBs.
- **Target Audience:** Global freelancers, agencies, consultants, small businesses.
- **Currency, Tax, Locale & RTL Design:**
  - **Currency:** ISO 4217 currency selector (`USD`, `EUR`, `GBP`, `INR`, `JPY`, `AED`, `SAR`, `CAD`, `AUD`, `BRL`, etc.) using `Intl.NumberFormat(locale, { style: 'currency', currency })` so zero-decimal currencies (`JPY`) and 2-decimal currencies format accurately.
  - **Tax Handling:** Configurable tax mode: (a) **No Tax**, (b) **Single Global Tax %** (e.g. VAT/Sales Tax), (c) **Per-Line Tax %** (for mixed taxable/exempt items), and **Tax-Exclusive vs. Tax-Inclusive** toggle + optional **Discount** (% or fixed amount applied transparently before tax, with formula breakdown). All monetary arithmetic computed in integer minor units (cents/paise) or strict decimal rounding (`roundToPrecision(v, 2)`) to avoid `$0.01` penny drift!
  - **Locale & Number/Date Formatting:** Selectable formatting locale (`en-US`, `en-GB`, `de-DE`, `fr-FR`, `ar-SA`, `ja-JP`, `hi-IN`, etc.) controlling decimal/thousands separators and date formatting (`Intl.DateTimeFormat`).
  - **RTL & Multi-Language Support:** UI + PDF layout direction toggle (`LTR` / `RTL`) with localized PDF labels (Invoice/Quotation, Bill To, Tax, Total, etc.) and **embedded Unicode/Arabic/CJK-capable subset fonts** (`@pdf-lib/fontkit` + Noto Sans / Noto Sans Arabic SIL OFL) because `pdf-lib`'s built-in StandardFonts (Helvetica) only support WinAnsi and **throw an error on Arabic, Cyrillic, CJK, or ₹ (`\u20B9`) symbols**!
- **Features:**
  - *MVP:* Document type toggle (`Invoice` / `Quotation`), company & client details, optional logo upload (validated PNG/JPEG), dynamic line items (qty, unit price, tax %), live totals verification, draft persistence in `localStorage` (optional Clear/Reset), real PDF generation & download.
  - *Later:* Saved reusable client/company presets, JSON export/import of invoice data.
- **Dependencies:** `pdf-lib` (`1.17.1`, MIT), `@pdf-lib/fontkit` (`^1.1.1`, MIT, ~60 kB), self-hosted Noto Sans / Noto Sans Arabic `.ttf`/`.woff2` subset (`SIL Open Font License 1.1`).
- **Known Limitations:** Bundling full CJK fonts is ~8–15 MB; load extended script fonts lazily only when CJK/Arabic characters are detected or selected.
- **Security Considerations:** 100% browser-only (sensitive client/financial details never leave the device); validate uploaded logo via magic bytes (`validateImageFile`).
- **Test Cases & Fixtures:** Multi-line invoice with discount + VAT + `JPY` (0 decimals) and `USD` (2 decimals), RTL Arabic invoice containing `العربية` + `₹` currency symbol check -> verify exact subtotal/tax/total math to the cent and re-parse generated PDF with `pdf-lib` (`pageCount >= 1`, valid `%PDF-` output).

---

### 12. Digital Signature Creator
- **Purpose:** Create clean signatures and place/sign PDF documents directly in the browser.
- **Scope Proposal & Recommendation:**
  - **Option 1 (Recommended MVP): Visual E-Signature Placement** — Draw signature (mouse/touch/stylus smooth Bezier canvas), type signature (curated script fonts rendered to transparent PNG), or upload signature image (magic-byte validated PNG/JPEG), then visually position/resize onto chosen pages of a PDF and export flattened PDF via `pdf-lib`.
  - **Option 2: Cryptographic PDF Signing (PAdES / PKCS#7)** — Requires X.509 certificate + private key (`.pfx`/`.p12`), ASN.1 ByteRange digest calculation, and a trusted CA/Timestamp Authority (TSA) to validate as "Trusted" in Adobe Acrobat. Self-signed browser certificates trigger alarming `"Signature validity is UNKNOWN"` warnings, and asking users to upload private `.p12` keys + passwords into a website introduces high security/liability risk.
  - **Decision:** Implement **Option 1 (Visual E-Signature Creator & PDF Signer)** in MVP with crystal-clear labeling: `"Creates a visual signature (image overlay) on your PDF. For legally binding cryptographic PKI certificates, use a CA-backed signing service."`
- **Features:**
  - *MVP:* Draw pad (pen color, thickness, clear/undo), Type-to-Signature (font choices), standalone signature PNG download (transparent background), AND PDF signing tab (upload PDF, click/drag to place signature on any page, scale, download signed PDF).
  - *Later:* Date stamp / initials stamp presets.
- **Dependencies:** `pdf-lib` (`1.17.1`, MIT), `pdfjs-dist` (`^4.10.38`, Apache-2.0, for interactive PDF page preview while placing signature).
- **Supported Formats:** Signature export `.png`; PDF signing input `.pdf` -> output `.pdf`.
- **Security Considerations:** 100% browser-only; never stores signatures unless user explicitly requests; validates PDF & uploaded signature images by magic bytes.
- **Test Cases & Fixtures:** Draw/type signature -> export transparent PNG (verify PNG magic bytes & non-empty dimensions); place signature on page 2 of a 2-page PDF -> download signed PDF -> re-parse with `pdf-lib` confirming 2 pages and embedded image XObject present.

---

## Dependency & License Audit Summary

| Dependency | Version | License | Commercial Safe? | Bundle Impact | Worker Needed? |
|---|---|---|---|---|---|
| `pdf-lib` | `1.17.1` | MIT | Yes | ~443 kB (lazy) | Yes (for large merge/compress) |
| `pdfjs-dist` | `^4.10.38` | Apache-2.0 | Yes | ~1.8 MB (lazy + worker) | Built-in Web Worker |
| `jszip` | `^3.10.1` | MIT / GPLv3 (choose MIT) | Yes | ~95 kB (lazy) | Optional for > 20 MB zips |
| `tesseract.js` | `^5.1.1` | Apache-2.0 | Yes | ~100 kB + WASM + traineddata (lazy) | Built-in Web Worker |
| `exifr` | `^7.1.3` | MIT | Yes | ~45 kB (lazy) | No (< 5 ms header parse) |
| `diff` | `^7.0.0` | BSD-3-Clause | Yes | ~25 kB (lazy) | Yes for > 100 KB docs |
| `docx` | `^9.x` | MIT | Yes | ~250 kB (lazy) | Optional |
| `mammoth` | `^1.8.0` | BSD-2-Clause | Yes | ~120 kB (lazy) | Optional |
| `@pdf-lib/fontkit` | `^1.1.1` | MIT | Yes | ~60 kB (lazy) | No |
| `onnxruntime-web` + `u2netp` | `^1.20.x` | MIT + Apache-2.0 | Yes | ~3 MB WASM + 4.7 MB model (lazy) | Yes (Web Worker + WASM) |
| `@imgly/background-removal` | — | **AGPL-3.0** | **NO (Flagged)** | ~20+ MB | **Avoid unless commercial license bought** |
| `RMBG-1.4` weights | — | **Non-Commercial** | **NO (Flagged)** | ~176 MB | **Avoid for commercial product** |
