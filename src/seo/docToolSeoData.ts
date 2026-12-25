import { makeFaq, type ToolSeoArticle } from './seoTypes';

export const DOC_TOOL_SEO_DATA: Record<string, ToolSeoArticle> = {
  '/resume-builder': {
    path: '/resume-builder',
    name: 'Resume Builder',
    categoryLabel: 'Document Studio',
    metaTitle: 'ATS Resume Builder Online — Clean Multi-Page PDF | ToolNest',
    metaDescription:
      'Build clean ATS-friendly resumes with multiple templates, reorderable sections, live preview, and multi-page PDF export locally in your browser.',
    intro:
      'Craft structured, applicant-tracking-friendly resumes with clean typography, reorderable career sections, and reliable multi-page PDF pagination.',
    steps: [
      'Fill in Personal Details, Professional Summary, Skills, Work Experience, Education, Projects, Certifications, and Languages (or click Load Sample).',
      'Select an ATS template (Classic ATS, Executive Serif, or Modern Accent) and reorder sections.',
      'Review the live side-by-side paper preview with automatic validation.',
      'Click Export Resume PDF to download a clean vector PDF.',
    ],
    features: [
      'Three clean ATS-friendly layouts free of parsing-breaking graphics.',
      'Drag/button section reordering and dynamic add/remove entries.',
      'Automatic multi-page pagination via pdf-lib.',
      'Zero sign-up required; resume details remain private in your browser.',
    ],
    supportedFormats: 'Input: Structured form fields -> Output: Vector PDF (.pdf).',
    privacyExplanation:
      'Personal career history, contact info, and PDF rendering stay 100% inside your browser.',
    faqs: makeFaq(
      'Resume Builder',
      'No. ToolNest never uploads or stores your personal resume information.',
      'Exports multi-page A4/Letter clean ATS-compatible PDFs using standard WinAnsi PDF fonts.',
      {
        q: 'Are the resume templates ATS-friendly?',
        a: 'Yes. Every template uses clean single-column selectable PDF text streams without decorative tables or images that confuse applicant tracking parsers.',
      },
    ),
    relatedPaths: ['/invoice-generator', '/certificate-generator', '/document-statistics', '/word-to-pdf'],
  },

  '/invoice-generator': {
    path: '/invoice-generator',
    name: 'Invoice Generator',
    categoryLabel: 'Document Studio',
    metaTitle: 'Invoice Generator Online — Multi-Currency PDF Billing | ToolNest',
    metaDescription:
      'Generate itemized multi-currency invoices with custom logos, configurable tax (VAT/GST/Sales Tax), discounts, print layout, and PDF download.',
    intro:
      'Create clean client invoices with automatic decimal arithmetic, international currency formatting, company branding, and print-ready PDF output.',
    steps: [
      'Enter your business details, upload an optional PNG/JPEG/WebP logo, and enter customer billing info.',
      'Add line items with descriptions, quantities, and unit prices, then set optional discounts and custom tax rates/labels.',
      'Select your invoice currency (USD, EUR, GBP, INR, JPY, etc.) and review live totals.',
      'Click Print or Generate Invoice PDF to save and send to your client.',
    ],
    features: [
      'Configurable tax names (VAT, GST, Sales Tax) and percentage/fixed discounts.',
      'Multi-currency support with clean WinAnsi-safe PDF codes.',
      'Optional company logo embedding and live paper preview.',
      'Dedicated print CSS view plus direct pdf-lib PDF generation.',
    ],
    supportedFormats: 'Input: Form items + PNG/JPEG/WebP logo -> Output: PDF (.pdf) or Print.',
    privacyExplanation:
      'Invoice numbers, client addresses, and financial totals never leave your browser.',
    faqs: makeFaq(
      'Invoice Generator',
      'No. All billing calculations and PDF exports run strictly locally.',
      'Supports optional PNG, JPEG, or WebP logos and exports clean multi-item PDFs.',
      {
        q: 'Can I configure custom tax names for different countries?',
        a: 'Yes. You can customize the tax label (e.g. VAT, GST, HST, Sales Tax) and exact rate percentage per invoice.',
      },
    ),
    relatedPaths: ['/resume-builder', '/certificate-generator', '/meeting-minutes-maker', '/percentage-calculator'],
  },

  '/certificate-generator': {
    path: '/certificate-generator',
    name: 'Certificate Generator',
    categoryLabel: 'Document Studio',
    metaTitle: 'Certificate Generator Online — Printable Landscape PDF | ToolNest',
    metaDescription:
      'Design printable landscape achievement, completion, and award certificates with custom borders, accent colors, live preview, and PDF export.',
    intro:
      'Produce formal landscape certificates for courses, workshops, hackathons, and employee recognition in seconds with live visual previews.',
    steps: [
      'Enter Recipient Name, Issuing Organization, Course or Achievement Title, Citation, Signatory, Date, and Certificate ID.',
      'Select Classic Double Border, Modern Top Header, or Academic Serif styling and pick your accent color.',
      'Inspect the live landscape preview on the right.',
      'Click Download Certificate PDF to save an A4 Landscape vector PDF.',
    ],
    features: [
      'Three certificate border and typography presets.',
      'Custom brand color picker, verified badge seal, and signatory block.',
      'Validation prevents blank recipient or issuer exports.',
      'High-resolution A4 Landscape vector PDF generation via pdf-lib.',
    ],
    supportedFormats: 'Output: A4 Landscape PDF (841.89 × 595.28 pt).',
    privacyExplanation:
      'Recipient names and certificate PDFs are created locally in browser memory.',
    faqs: makeFaq(
      'Certificate Generator',
      'No. Certificates are rendered completely inside your browser.',
      'Generates printable A4 landscape PDFs compatible with standard office and home printers.',
      {
        q: 'Can I customize the accent border color to match my organization?',
        a: 'Yes. Use the Accent Color picker to apply any custom hex color to borders, seals, and recipient typography.',
      },
    ),
    relatedPaths: ['/invoice-generator', '/resume-builder', '/meeting-minutes-maker', '/pdf-signature'],
  },

  '/document-comparison': {
    path: '/document-comparison',
    name: 'Document Comparison',
    categoryLabel: 'Document Studio',
    metaTitle: 'Document Comparison Tool — Line-by-Line Text Diff | ToolNest',
    metaDescription:
      'Compare two documents or text drafts side-by-side with line-level LCS diff highlighting, similarity percentage, and downloadable diff reports.',
    intro:
      'Spot exact additions, deletions, and edits between two versions of a contract, essay, config file, or note using longest-common-subsequence (LCS) diffing.',
    steps: [
      'Paste or upload (.txt / .md) Original Document (A) and Revised Document (B).',
      'Inspect live line-numbered green additions (+), red removals (-), unchanged lines, and similarity percentage.',
      'Click Swap A / B to reverse comparison direction if needed.',
      'Click Download Diff Report to export a unified .txt summary.',
    ],
    features: [
      'Accurate line-level Longest Common Subsequence (LCS) algorithm.',
      'Displays similarity score, added count, removed count, and unchanged count.',
      'Upload .txt or .md files directly into either pane.',
      'One-click unified diff text report download.',
    ],
    supportedFormats: 'Input: Pasted text or .txt / .md files (up to 5 MB) -> Output: Diff summary (.txt).',
    privacyExplanation:
      'Confidential drafts and legal text are compared locally in JavaScript with zero server transmission.',
    faqs: makeFaq(
      'Document Comparison',
      'No. Both document drafts remain strictly inside your browser tab.',
      'Supports direct text pasting and .txt / .md file uploads up to 5 MB.',
      {
        q: 'How is the similarity percentage calculated?',
        a: 'Similarity is calculated as unchanged lines divided by total unique diff lines across additions, removals, and matches.',
      },
    ),
    relatedPaths: ['/document-statistics', '/markdown-to-html', '/meeting-minutes-maker', '/json-csv-converter'],
  },

  '/meeting-minutes-maker': {
    path: '/meeting-minutes-maker',
    name: 'Meeting Minutes Maker',
    categoryLabel: 'Document Studio',
    metaTitle: 'Meeting Minutes Maker — Export DOCX, PDF & Markdown | ToolNest',
    metaDescription:
      'Structure attendees, agenda notes, decisions, and action owners clearly and export formatted meeting minutes as PDF, Word (.docx), or Markdown.',
    intro:
      'Capture organized team syncs and client calls with structured action-item ownership tables and instant exports for every workflow.',
    steps: [
      'Fill in Meeting Title, Date & Time, Location, Facilitator, Attendees, Discussion Notes, and Key Decisions.',
      'Add Action Items specifying each Task, Owner, and Due Date.',
      'Preview the formatted minutes live on the right pane.',
      'Export as PDF, Word (.docx), Markdown (.md), or copy directly to your clipboard.',
    ],
    features: [
      'Dynamic action-item table with task, owner, and due-date tracking.',
      'Simultaneous support for PDF, Word (.docx), and Markdown outputs.',
      'Live formatted preview updates as you type.',
      'Load Sample helper for quick onboarding.',
    ],
    supportedFormats: 'Output: PDF (.pdf), Word (.docx), Markdown (.md), Clipboard.',
    privacyExplanation:
      'Internal team discussions and action notes are processed strictly inside your browser.',
    faqs: makeFaq(
      'Meeting Minutes Maker',
      'No. Meeting notes remain completely local in browser memory.',
      'Exports formatted PDF, OpenXML .docx, and GitHub-style Markdown files.',
      {
        q: 'Can I edit the generated Word file afterward?',
        a: 'Yes. Clicking Download DOCX creates a genuine Word document with headings and structured action tables.',
      },
    ),
    relatedPaths: ['/markdown-to-html', '/document-comparison', '/certificate-generator', '/word-to-pdf'],
  },

  '/document-statistics': {
    path: '/document-statistics',
    name: 'Document Statistics',
    categoryLabel: 'Document Studio',
    metaTitle: 'Document Statistics — Word Counter & Readability Checker | ToolNest',
    metaDescription:
      'Count words, characters, sentences, and paragraphs, estimate reading and speaking times, score Flesch Reading Ease, and inspect top keywords locally.',
    intro:
      'Analyze essays, blog drafts, reports, and speeches in real time to tighten prose, meet strict word limits, and check readability grades.',
    steps: [
      'Paste text into the editor or upload a .txt / .md file.',
      'Review live word count, character counts (with and without spaces), sentence count, and paragraph count.',
      'Check estimated reading time (200 WPM), speaking time (130 WPM), and Flesch Reading Ease score.',
      'Review top recurring keywords below to refine vocabulary.',
    ],
    features: [
      'Exact word, character, sentence, and paragraph counters.',
      'Standard Flesch Reading Ease formula with plain-language readability bands.',
      'Reading and speaking duration estimates.',
      'Stop-word filtered Top Keywords frequency breakdown.',
    ],
    supportedFormats: 'Input: Pasted text or .txt / .md uploads up to 5 MB.',
    privacyExplanation:
      'All word counts and readability calculations run instantly inside your browser.',
    faqs: makeFaq(
      'Document Statistics',
      'No. Text stays locally inside your browser tab.',
      'Analyzes pasted text and UTF-8 .txt / .md files up to 5 MB.',
      {
        q: 'What does a Flesch Reading Ease score of 60–70 mean?',
        a: 'Scores between 60 and 70 represent standard plain English easily understood by broad general audiences.',
      },
    ),
    relatedPaths: ['/document-comparison', '/markdown-to-html', '/meeting-minutes-maker', '/resume-builder'],
  },

  '/markdown-to-html': {
    path: '/markdown-to-html',
    name: 'Markdown to HTML',
    categoryLabel: 'Document Studio',
    metaTitle: 'Markdown to HTML Converter & Live Preview | ToolNest',
    metaDescription:
      'Write or upload Markdown files with live rendered HTML preview, copy full HTML markup, and download standalone styled .html documents.',
    intro:
      'Convert README files, notes, and documentation from Markdown syntax into clean standalone HTML with escaped inline safety and responsive styling.',
    steps: [
      'Write Markdown syntax or upload an existing .md / .markdown file.',
      'Inspect the live rendered HTML preview side-by-side.',
      'Click Copy Full HTML to copy complete document markup or Download Standalone HTML to save document.html.',
      'Click Reset whenever starting a fresh draft.',
    ],
    features: [
      'Supports headings (H1–H6), bold, italic, links, blockquotes, lists, and fenced code blocks.',
      'Safely escapes raw HTML entities before rendering Markdown constructs.',
      'Exports standalone styled HTML5 documents.',
      'Real-time split-pane preview.',
    ],
    supportedFormats: 'Input: Markdown text or .md files (max 5 MB) -> Output: Standalone .html.',
    privacyExplanation:
      'Markdown parsing and HTML generation run 100% locally in your browser.',
    faqs: makeFaq(
      'Markdown to HTML',
      'No. Markdown drafts stay inside your browser tab.',
      'Supports standard Markdown text and .md files up to 5 MB.',
      {
        q: 'Does the downloaded HTML file include CSS styling?',
        a: 'Yes. Download Standalone HTML wraps the converted content in a clean responsive HTML5 stylesheet.',
      },
    ),
    relatedPaths: ['/document-statistics', '/document-comparison', '/universal-file-converter', '/json-csv-converter'],
  },
};
