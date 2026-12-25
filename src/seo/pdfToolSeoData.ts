import { makeFaq, type ToolSeoArticle } from './seoTypes';

export const PDF_TOOL_SEO_DATA: Record<string, ToolSeoArticle> = {
  '/pdf-merge': {
    path: '/pdf-merge',
    name: 'PDF Merge',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Merge Online — Combine Multiple PDFs Free | ToolNest',
    metaDescription:
      'Merge multiple PDF files into one combined document in custom order directly in your browser using pdf-lib. Fast, accurate, and private.',
    intro:
      'Join reports, invoices, scans, and chapters into a single clean PDF document with easy file reordering and client-side privacy.',
    steps: [
      'Select or drop two or more PDF files into the PDF Merge upload box.',
      'Use Move Up / Move Down controls to arrange the exact document sequence.',
      'Click Merge PDFs to assemble pages locally using pdf-lib.',
      'Review the output summary and download your merged PDF file.',
    ],
    features: [
      'Unlimited file reordering prior to merging.',
      'Checks real %PDF- magic signatures and safely rejects encrypted/corrupted inputs.',
      'Preserves original vector text, fonts, and embedded images losslessly.',
      'Fast local generation without upload queues or file watermarks.',
    ],
    supportedFormats: 'Input & Output: Unencrypted PDF (.pdf) up to 50 MB per file.',
    privacyExplanation:
      'Files are merged strictly inside your browser tab via pdf-lib. Nothing is transmitted to external servers.',
    faqs: makeFaq(
      'PDF Merge',
      'No. PDFs are parsed and combined locally inside your browser.',
      'Supports standard unencrypted PDF files up to 50 MB per file.',
      {
        q: 'What if one of my PDFs is password-protected?',
        a: 'Encrypted PDFs are detected safely. Unlock authorized documents first using the PDF Unlock tool before merging.',
      },
    ),
    relatedPaths: ['/pdf-split', '/pdf-page-organizer', '/pdf-compressor', '/pdf-watermark', '/pdf-studio'],
  },

  '/pdf-split': {
    path: '/pdf-split',
    name: 'PDF Split',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Split Online — Extract Specific PDF Pages | ToolNest',
    metaDescription:
      'Extract exact page numbers or custom ranges (e.g. 1-3, 5) from PDF documents cleanly and securely in your browser.',
    intro:
      'Pull selected chapters, receipts, or single pages out of large PDF files into a lightweight standalone document.',
    steps: [
      'Upload the source PDF file you want to extract pages from.',
      'Enter specific page numbers or comma-separated ranges such as 1-3, 5, 8-10.',
      'Click Extract Pages to copy only the requested pages into a fresh PDF.',
      'Download your extracted PDF immediately.',
    ],
    features: [
      'Flexible range syntax supporting individual pages and ranges (e.g. 1, 3-5).',
      'Strict validation catches out-of-range page numbers and malformed inputs.',
      'Preserves original page dimensions and vector crispness.',
      'Runs completely offline inside your browser.',
    ],
    supportedFormats: 'Input & Output: Unencrypted PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Page extraction uses pdf-lib locally so confidential contracts and forms stay on your device.',
    faqs: makeFaq(
      'PDF Split',
      'No. Splitting happens completely locally in your browser.',
      'Supports standard unencrypted PDF files up to 50 MB.',
      {
        q: 'Can I extract non-contiguous pages into a single PDF?',
        a: 'Yes. Enter ranges such as "1, 4-6, 9" to combine only those pages in exact order.',
      },
    ),
    relatedPaths: ['/pdf-merge', '/pdf-page-organizer', '/pdf-to-image', '/pdf-compressor'],
  },

  '/pdf-page-organizer': {
    path: '/pdf-page-organizer',
    name: 'PDF Page Organizer',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Page Organizer — Rotate, Reorder & Delete PDF Pages | ToolNest',
    metaDescription:
      'Visually organize PDF pages with thumbnails: rotate individual pages, drag-and-drop reorder, delete unwanted pages, preview final order, and export.',
    intro:
      'Clean up scanned packets and multi-section decks visually by inspecting thumbnails, fixing sideways pages, reordering slides, and removing blank sheets.',
    steps: [
      'Upload a PDF document to render live page thumbnails.',
      'Rotate individual pages 90° left or right, drag-and-drop cards to reorder, or select pages to delete with confirmation.',
      'Click Preview Final Order to verify your updated page flow.',
      'Click Export Modified PDF and download the updated file.',
    ],
    features: [
      'Visual PDF.js page thumbnails for accurate identification.',
      'HTML5 drag-and-drop page reordering plus accessible move controls.',
      'Safe delete confirmation dialog plus safeguard preventing deletion of all pages.',
      'Per-page rotation badges and final sequence preview.',
    ],
    supportedFormats: 'Input & Output: PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Thumbnail rendering (PDF.js) and page reconstruction (pdf-lib) execute 100% locally in your browser.',
    faqs: makeFaq(
      'PDF Page Organizer',
      'No. Your PDF pages are rendered and reorganized purely on your device.',
      'Supports PDFs up to 50 MB.',
      {
        q: 'Can I rotate only one upside-down page without changing the rest?',
        a: 'Yes. Each page card has independent Rotate Left and Rotate Right buttons.',
      },
    ),
    relatedPaths: ['/pdf-merge', '/pdf-split', '/pdf-booklet-maker', '/pdf-page-numbering'],
  },

  '/pdf-compressor': {
    path: '/pdf-compressor',
    name: 'PDF Compressor',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Compressor Online — Reduce PDF File Size Locally | ToolNest',
    metaDescription:
      'Shrink PDF file size using lossless object-stream optimization or adjustable DPI image resampling. View exact byte savings before downloading.',
    intro:
      'Make oversized PDFs small enough for portals and email using either lossless vector compaction or configurable DPI resampling for heavy scanned documents.',
    steps: [
      'Upload the PDF file you wish to shrink.',
      'Select Lossless Stream Optimization (preserves vector text/links) or Strong Image Resampling (adjust DPI and JPEG quality for scanned PDFs).',
      'Click Compress PDF and review original size vs compressed size and savings %.',
      'Preview Page 1 and download the smaller PDF.',
    ],
    features: [
      'Two compression engines: lossless object-stream rebuild and raster resampling.',
      'Configurable target DPI (72–200 DPI) and JPEG quality slider (30%–95%).',
      'Live compression metrics showing original bytes, new bytes, and savings percentage.',
      'Generates Page 1 preview prior to download.',
    ],
    supportedFormats: 'Input & Output: PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Both compression modes run 100% locally in your browser using pdf-lib and PDF.js.',
    faqs: makeFaq(
      'PDF Compressor',
      'No. No file leaves your browser during compression.',
      'Supports unencrypted PDFs up to 50 MB.',
      {
        q: 'Which mode should I choose for scanned documents?',
        a: 'Choose Strong Image Resampling at 96–120 DPI and 65–75% JPEG quality for maximum size savings on scanned pages.',
      },
    ),
    relatedPaths: ['/pdf-merge', '/pdf-to-image', '/image-compressor', '/pdf-metadata-editor'],
  },

  '/pdf-booklet-maker': {
    path: '/pdf-booklet-maker',
    name: 'PDF Booklet Maker',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Booklet Maker — Saddle-Stitch 2-Up PDF Imposition | ToolNest',
    metaDescription:
      'Convert standard single-page PDFs into print-ready saddle-stitch 2-up landscape booklets with automatic page pairing and optional fold guide.',
    intro:
      'Prepare zines, programs, brochures, and manuals for double-sided booklet printing by automatically calculating saddle-stitch spreads and placing pages 2-up on A4 or Letter landscape sheets.',
    steps: [
      'Upload a multi-page PDF document into PDF Booklet Maker.',
      'Select A4 Landscape or US Letter Landscape sheet size and toggle the dashed center fold guide.',
      'Inspect the automatically computed spread pairing order (e.g. [4 | 1], [2 | 3]).',
      'Click Create Booklet PDF and download the ready-to-print file.',
    ],
    features: [
      'Automatic multiple-of-4 padding with blank filler pages when needed.',
      'Displays exact spread sheet pairing sequence before export.',
      'Optional dashed spine fold guide for accurate paper folding and stapling.',
      'Scales embedded pages proportionally inside clean margins.',
    ],
    supportedFormats: 'Input: Any PDF (.pdf) -> Output: 2-Up Landscape A4 or Letter Booklet PDF.',
    privacyExplanation:
      'Saddle-stitch imposition runs locally via pdf-lib without transmitting documents.',
    faqs: makeFaq(
      'PDF Booklet Maker',
      'No. Booklet layout runs locally in your browser.',
      'Supports PDFs up to 50 MB; outputs landscape A4 or US Letter PDFs.',
      {
        q: 'What happens if my PDF does not have a multiple of 4 pages?',
        a: 'Booklet Maker automatically inserts blank half-pages in the proper imposition slots so front/back duplex printing aligns cleanly.',
      },
    ),
    relatedPaths: ['/pdf-page-organizer', '/pdf-page-numbering', '/pdf-merge', '/pdf-watermark'],
  },

  '/pdf-to-image': {
    path: '/pdf-to-image',
    name: 'PDF to Image',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF to Image Converter — Export PDF Pages to PNG or JPG | ToolNest',
    metaDescription:
      'Render selected or all PDF pages into crisp PNG or JPEG images at 72 to 300 DPI. Preview pages, select individual pages, and download as ZIP.',
    intro:
      'Convert presentations, receipts, diagrams, and documents from PDF into high-resolution PNG or JPG images with granular page selection and DPI control.',
    steps: [
      'Upload one or more PDF files to render clickable page thumbnails.',
      'Select all pages or toggle individual checkboxes to pick only what you need.',
      'Choose PNG or JPEG format and select resolution from 72 DPI up to 300 DPI Print Ultra.',
      'Click Convert Selected Pages and download individual images or a combined ZIP archive.',
    ],
    features: [
      'Live page thumbnail previews powered by PDF.js.',
      'Resolution presets: 72 DPI, 108 DPI, 150 DPI, and 300 DPI.',
      'Select All / Deselect All controls plus single-page toggling.',
      'Single-image download buttons plus one-click ZIP archive export.',
    ],
    supportedFormats: 'Input: PDF (.pdf, max 50 MB) -> Output: PNG, JPG, or ZIP.',
    privacyExplanation:
      'PDF rendering runs 100% locally in your browser using a bundled PDF.js web worker.',
    faqs: makeFaq(
      'PDF to Image',
      'No. Pages render strictly inside your browser tab.',
      'Accepts PDF files up to 50 MB and renders PNG or JPEG outputs up to 300 DPI.',
      {
        q: 'Which DPI setting should I pick for sharp text?',
        a: '150 DPI works well for web slides and readable documents, while 300 DPI provides ultra-sharp print quality.',
      },
    ),
    relatedPaths: ['/image-to-pdf', '/pdf-page-organizer', '/pdf-to-word', '/image-converter'],
  },

  '/image-to-pdf': {
    path: '/image-to-pdf',
    name: 'Image to PDF',
    categoryLabel: 'PDF Studio',
    metaTitle: 'Image to PDF Converter — Combine Photos & Scans into PDF | ToolNest',
    metaDescription:
      'Convert JPG, PNG, and WebP photos into multi-page PDF documents online. Reorder pages, pick A4 or Letter size, and apply B&W document scan filters.',
    intro:
      'Turn receipts, whiteboard snapshots, forms, and artwork into an ordered multi-page PDF with automatic portrait/landscape sizing and optional contrast scan enhancement.',
    steps: [
      'Upload one or more PNG, JPEG, or WebP images.',
      'Use Move Up / Move Down buttons to order the pages of your PDF.',
      'Select Page Size (A4, US Letter, or Fit to Image), margin, and optional Document Scan Filter (Original, Enhanced Contrast, or B&W Scan).',
      'Click Create PDF and download images-combined.pdf.',
    ],
    features: [
      'Multi-image ordering controls for clean document assembly.',
      'Auto portrait/landscape orientation matching for A4 and US Letter pages.',
      'Built-in Enhanced Document Contrast and B&W Scan readability filters.',
      'Fit-to-Image mode creates borderless pages matching pixel aspect ratios.',
    ],
    supportedFormats: 'Input: PNG, JPEG, WebP -> Output: Multi-page PDF (.pdf).',
    privacyExplanation:
      'Images are filtered and embedded into PDF locally via Canvas2D and pdf-lib.',
    faqs: makeFaq(
      'Image to PDF',
      'No. All image filtering and PDF packaging run inside your browser.',
      'Supports PNG, JPEG, and WebP images up to 25 MB each.',
      {
        q: 'Can I make photographed paper receipts look crisp like a scanner?',
        a: 'Yes. Set Document Scan Filter to Black & White Scan or Enhanced Document Contrast before creating your PDF.',
      },
    ),
    relatedPaths: ['/pdf-to-image', '/pdf-ocr', '/pdf-compressor', '/contact-sheet-generator'],
  },

  '/pdf-to-word': {
    path: '/pdf-to-word',
    name: 'PDF to Word',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF to Word Converter (.docx) — Editable Word Online | ToolNest',
    metaDescription:
      'Convert text-based PDFs into editable .docx Word documents with headings, paragraphs, and simple tables locally, plus built-in OCR fallback for scans.',
    intro:
      'Extract text, headings, and tabular columns from PDF files into genuine Microsoft Word (.docx) documents you can open and edit cleanly.',
    steps: [
      'Upload a PDF file (up to 50 MB) into PDF to Word.',
      'Click Convert PDF to DOCX to extract structured blocks and preview the detected outline.',
      'If your PDF is image-only or scanned, click Run OCR & Convert to Word for automatic optical recognition.',
      'Download the generated .docx file and open in Word, LibreOffice, or Google Docs.',
    ],
    features: [
      'Constructs genuine OpenXML .docx files rather than renaming PDFs.',
      'Detects headings, body paragraphs, and basic aligned columnar tables.',
      'Automatic scanned-PDF detection with seamless OCR fallback.',
      'Displays structured content preview before downloading.',
    ],
    supportedFormats: 'Input: PDF (.pdf, max 50 MB) -> Output: Microsoft Word (.docx).',
    privacyExplanation:
      'Text-based PDF to Word conversion runs 100% locally. When OCR fallback is manually triggered for scanned PDFs, Tesseract language models download from jsDelivr CDN while your file stays in browser RAM.',
    faqs: makeFaq(
      'PDF to Word',
      'Text-based conversions never make external requests. Optional scanned-PDF OCR fetches language traineddata from jsDelivr CDN while keeping files local.',
      'Supports PDFs up to 50 MB and outputs standard .docx files compatible with Microsoft Word and LibreOffice.',
      {
        q: 'Will complex multi-column magazine layouts convert identically?',
        a: 'Simple tables and structured documents convert reliably, while complex floating graphics or multi-column spreads are simplified into linear editable text.',
      },
    ),
    relatedPaths: ['/word-to-pdf', '/pdf-ocr', '/pdf-merge', '/document-comparison'],
  },

  '/word-to-pdf': {
    path: '/word-to-pdf',
    name: 'Word to PDF',
    categoryLabel: 'PDF Studio',
    metaTitle: 'Word to PDF Converter (.docx to .pdf) Online | ToolNest',
    metaDescription:
      'Convert Microsoft Word .docx documents with headings, bullet lists, tables, and PNG/JPG images into multi-page vector PDFs locally in your browser.',
    intro:
      'Turn editable .docx files into clean, fixed-layout PDFs ready for sharing, printing, or archiving without uploading documents to external servers.',
    steps: [
      'Upload a Word .docx document (up to 25 MB).',
      'Choose A4 or US Letter page dimensions.',
      'Click Convert Word to PDF to render headings, lists, tables, and embedded PNG/JPEG images.',
      'Preview rendered pages and download your PDF.',
    ],
    features: [
      'Uses Mammoth + pdf-lib to generate crisp selectable vector PDF text.',
      'Preserves heading hierarchy, ordered/unordered lists, tables, and inline images.',
      'Supports automatic multi-page pagination.',
      'Safely warns on non-WinAnsi characters or legacy binary .doc files.',
    ],
    supportedFormats: 'Input: Microsoft Word (.docx, max 25 MB) -> Output: PDF (.pdf).',
    privacyExplanation:
      'Word parsing and PDF layout execute 100% locally in your browser.',
    faqs: makeFaq(
      'Word to PDF',
      'No. DOCX files are parsed and converted directly in your browser.',
      'Supports modern OpenXML .docx files (not legacy binary .doc files) up to 25 MB.',
      {
        q: 'Are tables and embedded images preserved in the PDF?',
        a: 'Yes. Standard tables and PNG/JPEG images embedded inside your .docx are laid out cleanly across pages.',
      },
    ),
    relatedPaths: ['/pdf-to-word', '/pdf-protect', '/pdf-watermark', '/pdf-page-numbering'],
  },

  '/pdf-ocr': {
    path: '/pdf-ocr',
    name: 'PDF OCR',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF & Image OCR — Extract Text from Scanned PDFs | ToolNest',
    metaDescription:
      'Run optical character recognition on scanned PDFs, JPG, and PNG images across multiple languages. Edit recognized text and export as TXT or DOCX.',
    intro:
      'Recover copyable, editable text from scanned PDFs and photographed pages using browser-based Tesseract.js OCR with contrast boosting and multi-page support.',
    steps: [
      'Upload a scanned PDF or JPG/PNG image into PDF OCR.',
      'Select the source document language and enable contrast enhancement or rotation if needed.',
      'Click Extract Text (OCR) and review confidence indicators plus page progress.',
      'Edit the extracted text directly, copy to clipboard, or download as TXT or DOCX.',
    ],
    features: [
      'Bundled local Tesseract v7 worker & SIMD WASM core for reliable speed.',
      'Supports multi-page PDFs plus JPG/JPEG/PNG images.',
      'Built-in editable text area, clipboard copy, and TXT/DOCX download.',
      'Optional contrast pre-processing improves recognition on dim scans.',
    ],
    supportedFormats: 'Input: PDF, PNG, JPEG -> Output: Editable text, .txt, or .docx.',
    privacyExplanation:
      'Your scanned documents remain strictly in browser RAM. Tesseract language traineddata files download from jsDelivr CDN on first use for each selected language.',
    faqs: makeFaq(
      'PDF OCR',
      'User files are never uploaded. Language traineddata files download from jsDelivr CDN when you choose a language.',
      'Accepts multi-page PDFs (up to 50 MB) and PNG/JPEG images (up to 25 MB). Outputs TXT and DOCX.',
      {
        q: 'What if a scanned page is faint or slightly rotated?',
        a: 'Enable the contrast enhancement / rotation options before running OCR to improve character clarity.',
      },
    ),
    relatedPaths: ['/pdf-to-word', '/image-to-pdf', '/document-statistics', '/pdf-redaction'],
  },

  '/pdf-watermark': {
    path: '/pdf-watermark',
    name: 'PDF Watermark',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Watermark Tool — Stamp Text or Logo on PDF Pages | ToolNest',
    metaDescription:
      'Add transparent text or PNG/JPEG logo watermarks to all or specific PDF pages locally. Customize angle, opacity, font size, and placement.',
    intro:
      'Stamp DRAFT, CONFIDENTIAL, or custom company logos cleanly across contracts and reports with precise page range targeting.',
    steps: [
      'Upload a PDF file (up to 50 MB) into PDF Watermark.',
      'Choose Text Watermark or Logo Image and configure text, color, opacity, font size, position, and rotation.',
      'Enter "all" or specific page ranges (such as 1-3, 5) to control which pages receive the stamp.',
      'Click Apply Watermark, preview Page 1, and download the updated PDF.',
    ],
    features: [
      'Supports both rotated vector text watermarks and transparent PNG/JPEG logos.',
      'Granular page-range filtering or full-document stamping.',
      'Adjustable opacity (10%–100%) and rotation (-90° to +90°).',
      'Generates live Page 1 verification preview before download.',
    ],
    supportedFormats: 'Input: PDF (.pdf) + optional PNG/JPEG logo -> Output: PDF (.pdf).',
    privacyExplanation:
      'Watermarks are embedded directly in your browser using pdf-lib with zero server uploads.',
    faqs: makeFaq(
      'PDF Watermark',
      'No. Files and logos are combined locally inside your browser.',
      'Works with standard unencrypted PDFs up to 50 MB.',
      {
        q: 'Can I watermark only the first two pages of a proposal?',
        a: 'Yes. Enter "1-2" in the Pages field before clicking Apply Watermark.',
      },
    ),
    relatedPaths: ['/pdf-page-numbering', '/pdf-signature', '/pdf-protect', '/image-watermark'],
  },

  '/pdf-page-numbering': {
    path: '/pdf-page-numbering',
    name: 'PDF Page Numbering',
    categoryLabel: 'PDF Studio',
    metaTitle: 'Add Page Numbers to PDF Online — Header & Footer | ToolNest',
    metaDescription:
      'Insert automatic page numbers (1, 1/N, Page 1 of N) into PDF headers or footers with cover-page skip and custom starting numbers locally.',
    intro:
      'Add consistent page numbering to merged packets, appendices, and manuscripts with 6 header/footer placements and automatic total counts.',
    steps: [
      'Upload a PDF file into PDF Page Numbering.',
      'Choose a position (Bottom Center/Right/Left or Top Center/Right/Left) and format (Page 1 of N, 1 / N, or 1, 2, 3).',
      'Set starting number, font size, and optionally check Skip Cover Page (Page 1).',
      'Click Add Page Numbers and download the numbered PDF.',
    ],
    features: [
      'Three numbering templates: 1, 1 / N, and Page 1 of N.',
      'Skip Cover Page option excludes page 1 and starts numbering on page 2.',
      'Six margin-safe header and footer anchor positions.',
      'Custom starting page offset and font size control.',
    ],
    supportedFormats: 'Input & Output: Unencrypted PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Page numbering writes vector text cleanly onto pages locally via pdf-lib.',
    faqs: makeFaq(
      'PDF Page Numbering',
      'No. Documents stay strictly inside browser memory.',
      'Supports PDFs up to 50 MB.',
      {
        q: 'Does Skip Cover Page adjust the numbering count automatically?',
        a: 'Yes. When Skip Cover Page is checked, page 1 receives no label and numbering starts at your chosen Start Number on page 2.',
      },
    ),
    relatedPaths: ['/pdf-watermark', '/pdf-merge', '/pdf-booklet-maker', '/pdf-page-organizer'],
  },

  '/pdf-metadata-editor': {
    path: '/pdf-metadata-editor',
    name: 'PDF Metadata Editor',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Metadata Editor — Edit or Remove PDF Properties | ToolNest',
    metaDescription:
      'Inspect, edit, or strip PDF Title, Author, Subject, Keywords, Creator, and Producer metadata fields locally in your browser.',
    intro:
      'View and update document properties embedded inside PDF headers—or clear authoring metadata completely before publishing external reports.',
    steps: [
      'Upload a PDF document to inspect its existing Title, Author, Subject, Keywords, Creator, and Producer fields.',
      'Edit individual fields as needed, or click Clear All Metadata Fields to wipe personal details.',
      'Click Save Updated Metadata to rebuild PDF properties locally.',
      'Download the updated PDF file.',
    ],
    features: [
      'Reads existing PDF document info dictionary accurately.',
      'One-click Clear All Metadata Fields button for privacy scrubbing.',
      'Supports comma-separated keyword arrays.',
      'Preserves document pages and formatting untouched.',
    ],
    supportedFormats: 'Input & Output: Unencrypted PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Metadata inspection and updates execute 100% locally via pdf-lib.',
    faqs: makeFaq(
      'PDF Metadata Editor',
      'No. All PDF header inspection and rewriting happen inside your browser.',
      'Supports standard unencrypted PDF files up to 50 MB.',
      {
        q: 'Why edit PDF Title metadata?',
        a: 'Browsers and search engines often display the embedded PDF Title tag rather than the raw filename in search snippets and viewer tabs.',
      },
    ),
    relatedPaths: ['/pdf-redaction', '/pdf-protect', '/image-metadata-inspector', '/pdf-compressor'],
  },

  '/pdf-redaction': {
    path: '/pdf-redaction',
    name: 'PDF Redaction',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Redaction Tool — Permanently Black Out PDF Text | ToolNest',
    metaDescription:
      'Draw black redaction boxes over sensitive PDF text or images and flatten redacted pages permanently in your browser so hidden text cannot be copied.',
    intro:
      'Permanently obscure confidential numbers, names, and paragraphs inside PDFs by painting opaque black boxes and rasterizing redacted pages so underlying text vectors are destroyed.',
    steps: [
      'Upload a PDF document to preview pages interactively.',
      'Select any page and click and drag opaque redaction rectangles over confidential content.',
      'Click Apply & Flatten Redactions to rasterize redacted pages at 150 DPI while keeping untouched pages intact.',
      'Download the permanently redacted PDF.',
    ],
    features: [
      'Multi-page redaction box tracking with Undo support.',
      'True flattening destroys underlying selectable text streams beneath redactions.',
      'Untouched pages are copied without rasterization.',
      'Runs 100% offline using PDF.js and pdf-lib.',
    ],
    supportedFormats: 'Input: PDF (.pdf, max 50 MB) -> Output: Redacted PDF (.pdf).',
    privacyExplanation:
      'Confidential PDFs never leave your device. Redacted pages are rendered onto high-DPI bitmaps locally so hidden characters cannot be selected or extracted.',
    faqs: makeFaq(
      'PDF Redaction',
      'No. Confidential documents stay strictly in local browser memory.',
      'Accepts unencrypted PDFs up to 50 MB.',
      {
        q: 'Can text beneath the black redaction box still be copied?',
        a: 'No. Unlike superficial annotation overlays, PDF Redaction flattens every redacted page onto a raster image with solid black pixels baked in.',
      },
    ),
    relatedPaths: ['/image-metadata-inspector', '/pdf-metadata-editor', '/pdf-protect', '/pdf-signature'],
  },

  '/pdf-signature': {
    path: '/pdf-signature',
    name: 'PDF Signature',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Signature Creator — Draw, Type or Upload Signature | ToolNest',
    metaDescription:
      'Create a visual handwritten, typed, or uploaded signature, position and resize it interactively on any PDF page, and export locally.',
    intro:
      'Sign agreements, letters, and permission forms visually by drawing on screen, typing in script styles, or importing a scanned autograph with white-paper cleanup.',
    steps: [
      'Create your signature by drawing on the pad, typing your name in a cursive/serif font, or uploading a PNG/JPG signature image.',
      'Upload your target PDF document and navigate to the page that needs signing.',
      'Drag and resize the signature box interactively onto the signature line.',
      'Click Export Signed PDF and download the signed document.',
    ],
    features: [
      'Three signature sources: freehand draw pad, styled font generator, and image upload with background cleanup.',
      'Interactive drag-and-drop placement on any PDF page.',
      'Preserves original PDF text and vector quality.',
      'Clear disclosure distinguishing visual signatures from cryptographic PKI certificates.',
    ],
    supportedFormats: 'Input: PDF (.pdf) + PNG/JPG/WebP signature -> Output: Signed PDF.',
    privacyExplanation:
      'Signatures and contracts stay 100% local in your browser via Canvas2D and pdf-lib. Note: Visual signatures placed here are not legally certified PKI cryptographic certificates.',
    faqs: makeFaq(
      'PDF Signature',
      'No. Both your signature graphic and PDF file remain strictly inside your browser.',
      'Supports PDFs up to 50 MB and PNG/JPEG/WebP signature uploads.',
      {
        q: 'Does this apply a cryptographic PKI digital certificate?',
        a: 'No. ToolNest embeds visual signature graphics onto pages locally. It does not issue identity-verified cryptographic certificates.',
      },
    ),
    relatedPaths: ['/pdf-form-filler', '/pdf-protect', '/pdf-watermark', '/pdf-page-organizer'],
  },

  '/pdf-form-filler': {
    path: '/pdf-form-filler',
    name: 'PDF Form Filler',
    categoryLabel: 'PDF Studio',
    metaTitle: 'PDF Form Filler Online — Fill AcroForms & Flat PDFs | ToolNest',
    metaDescription:
      'Fill interactive AcroForm PDF fields (text inputs, checkboxes, dropdowns, radio groups) or add flat text overlays directly in your browser.',
    intro:
      'Complete tax, HR, onboarding, and application PDFs locally—automatically detecting interactive AcroForm inputs or falling back to custom X/Y text stamps on flat PDFs.',
    steps: [
      'Upload a PDF form into PDF Form Filler.',
      'Complete automatically detected text boxes, checkboxes, radio groups, and dropdowns—or add flat text overlays if the PDF has no interactive form fields.',
      'Optionally check Flatten Form After Saving to lock form values into static text.',
      'Click Apply Form & Export PDF and download.',
    ],
    features: [
      'Inspects real AcroForm PDFTextField, PDFCheckBox, PDFDropdown, and PDFRadioGroup elements.',
      'Optional form flattening prevents further casual editing.',
      'Fallback flat-PDF text overlay stamps for non-fillable PDFs.',
      'Runs 100% offline via pdf-lib.',
    ],
    supportedFormats: 'Input & Output: Unencrypted PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Sensitive form entries (names, IDs, addresses) stay strictly on your device and are never transmitted anywhere.',
    faqs: makeFaq(
      'PDF Form Filler',
      'No. Form entries are written locally into the PDF in browser RAM.',
      'Works with AcroForm PDFs and standard flat PDFs up to 50 MB.',
      {
        q: 'What if my PDF form is flat without clickable fields?',
        a: 'When no AcroForm fields exist, PDF Form Filler switches to Flat Text Overlay mode so you can position typed entries onto any page.',
      },
    ),
    relatedPaths: ['/pdf-signature', '/pdf-redaction', '/pdf-protect', '/pdf-to-word'],
  },

  '/pdf-protect': {
    path: '/pdf-protect',
    name: 'PDF Protect',
    categoryLabel: 'PDF Studio',
    metaTitle: 'Protect PDF with AES-256 Password Online | ToolNest',
    metaDescription:
      'Encrypt PDF files locally with AES-256 password protection and print/copy permission controls via QPDF WebAssembly. Zero password storage.',
    intro:
      'Lock confidential financial statements, legal agreements, and personal records with genuine AES-256 PDF encryption right inside your browser.',
    steps: [
      'Upload an unprotected PDF document (up to 50 MB).',
      'Enter and confirm a password (minimum 4 characters) and choose whether to allow printing or content copying.',
      'Click Protect PDF to run QPDF WebAssembly AES-256 encryption locally.',
      'Download the encrypted PDF—viewers will prompt for your password when opening.',
    ],
    features: [
      'Real AES-256 standard PDF encryption powered by QPDF WebAssembly.',
      'Configurable printing and copying permission flags.',
      'Password visibility toggle and confirmation mismatch check.',
      'Passwords are cleared cleanly from React state on reset or unmount.',
    ],
    supportedFormats: 'Input & Output: PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Encryption runs 100% locally via QPDF WebAssembly. Your passwords are never stored, logged, or transmitted over the network.',
    faqs: makeFaq(
      'PDF Protect',
      'No. Both the PDF file and your encryption password stay strictly inside local WASM memory.',
      'Supports standard unencrypted PDFs up to 50 MB.',
      {
        q: 'Can I recover my PDF if I forget the password I set?',
        a: 'No. ToolNest uses real AES-256 encryption and never stores or transmits passwords, so keep a secure copy of your password.',
      },
    ),
    relatedPaths: ['/pdf-unlock', '/pdf-redaction', '/pdf-signature', '/pdf-metadata-editor'],
  },

  '/pdf-unlock': {
    path: '/pdf-unlock',
    name: 'PDF Unlock',
    categoryLabel: 'PDF Studio',
    metaTitle: 'Unlock Password-Protected PDF (Authorized) | ToolNest',
    metaDescription:
      'Remove password protection from authorized PDF documents you own using QPDF WebAssembly decryption in your browser.',
    intro:
      'Decrypt password-protected PDFs that you own or have permission to unlock using your valid password so they can be merged, organized, or archived smoothly.',
    steps: [
      'Upload a password-protected PDF file to verify its encryption status.',
      'Check the authorization confirmation confirming you own or have permission to unlock the file.',
      'Enter the valid document password and click Unlock PDF.',
      'Download the decrypted PDF copy.',
    ],
    features: [
      'Inspects encryption status automatically upon upload.',
      'Requires explicit ownership authorization and valid password entry.',
      'Safely handles incorrect passwords without crashing.',
      'Runs QPDF WebAssembly decryption locally with zero server involvement.',
    ],
    supportedFormats: 'Input & Output: Encrypted PDF (.pdf) up to 50 MB.',
    privacyExplanation:
      'Decryption executes locally via QPDF WASM. Passwords are never saved or sent anywhere, and unauthorized cracking is never attempted.',
    faqs: makeFaq(
      'PDF Unlock',
      'No. Authorized password decryption runs completely locally via QPDF WebAssembly.',
      'Works with standard encrypted PDFs up to 50 MB when you supply the valid password.',
      {
        q: 'Can PDF Unlock bypass an unknown password?',
        a: 'No. ToolNest respects encryption and requires the valid document password plus user authorization.',
      },
    ),
    relatedPaths: ['/pdf-protect', '/pdf-merge', '/pdf-page-organizer', '/pdf-to-word'],
  },
};
