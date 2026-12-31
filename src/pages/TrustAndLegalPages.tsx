import { AlertTriangle, CheckCircle2, Mail, Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { InfoPageShell } from '../components/InfoPageShell';
import { SITE_CONFIG } from '../config/siteConfig';
import { CONSENT_RETENTION_DAYS } from '../consent/consentManager';
import { useConsent } from '../consent/ConsentContext';
import { TOOL_COUNTS } from '../tools/registry';

const LAST_REVIEWED = '2026-12-31';

export function AboutPage() {
  return (
    <InfoPageShell
      title="About ToolSpear"
      subtitle="Unified, browser-based productivity studios for everyday image, PDF, document, data, and calculation workflows."
      metaTitle="About ToolSpear — Client-Side Studio Platform | ToolSpear"
      metaDescription="Learn what ToolSpear is, why it was built, which studio workflows are supported, and our commitment to transparent client-side usability and reliability."
      canonicalPath="/about"
      badgeText="Platform Information"
      lastReviewed={LAST_REVIEWED}
    >
      <section className="info-section">
        <h2>What ToolSpear Is</h2>
        <p>
          ToolSpear is a web application that organizes {TOOL_COUNTS.totalTools} practical file and productivity utilities into dedicated workspaces so you do not have to switch between disconnected single-purpose sites. Every tool has a direct link and runs directly inside modern desktop and mobile browsers.
        </p>
      </section>

      <section className="info-section">
        <h2>Why ToolSpear Was Created</h2>
        <p>
          Many everyday file tasks—merging PDFs, converting HEIC photos, resizing images for upload limits, generating clean invoices, or converting JSON and CSV—push people toward cluttered ad-heavy sites or unnecessary server uploads. ToolSpear was built to provide predictable controls, honest format validation, and transparent local processing in a calm, clean workspace.
        </p>
      </section>

      <section className="info-section">
        <h2>Main Tool Categories</h2>
        <div className="info-grid-cards">
          <Link to="/image-studio" className="info-link-card">
            <h3>Image Studio ({TOOL_COUNTS.imageStudio} operations)</h3>
            <p>Convert, compress, resize, crop, remove backgrounds, watermark, inspect EXIF/DPI, convert HEIC, extract palettes, and create contact sheets.</p>
          </Link>
          <Link to="/pdf-studio" className="info-link-card">
            <h3>PDF Studio ({TOOL_COUNTS.pdfStudio} operations)</h3>
            <p>Merge, split, organize pages, compress, make booklets, convert PDF/Images/Word, run OCR, add watermarks or page numbers, edit metadata, redact, sign, fill forms, and lock/unlock PDFs.</p>
          </Link>
          <Link to="/document-studio" className="info-link-card">
            <h3>Document Studio ({TOOL_COUNTS.documentStudio} operations)</h3>
            <p>Create multi-page ATS resumes, multi-currency invoices, landscape certificates, structured meeting minutes, document diffs, readability metrics, and standalone HTML from Markdown.</p>
          </Link>
          <Link to="/developer-data" className="info-link-card">
            <h3>Developer &amp; Data ({TOOL_COUNTS.developerData} tools)</h3>
            <p>Format, minify, and transform JSON and RFC-4180 CSV, plus auto-detected multi-file conversion across BMP, TIFF, PNG, JPG, WebP, TXT, HTML, Markdown, CSV, and JSON.</p>
          </Link>
          <Link to="/calculators" className="info-link-card">
            <h3>Calculators ({TOOL_COUNTS.calculators} tools)</h3>
            <p>Precision percentage calculations with formula breakdowns and unit conversions across length, weight, temperature, digital storage, and speed.</p>
          </Link>
        </div>
      </section>

      <section className="info-section">
        <h2>Supported User Workflows &amp; Benefits</h2>
        <ul className="info-list">
          <li><strong>Students &amp; Teachers:</strong> Combine lecture handouts, convert scanned notes with OCR, generate certificates, and export clean project PDFs.</li>
          <li><strong>Office &amp; Business Staff:</strong> Assemble reports, add page numbers and watermarks, redact sensitive snippets visually, and produce multi-currency invoices.</li>
          <li><strong>Designers &amp; Developers:</strong> Batch-compress screenshots, inspect EXIF metadata and DPI settings, convert Markdown to HTML, and validate JSON/CSV exports.</li>
          <li><strong>File-Type Verification:</strong> Tools inspect real binary signatures and show understandable validation errors when a renamed or corrupted file is selected.</li>
        </ul>
      </section>

      <section className="info-section">
        <h2>Our Commitment to Usability, Privacy &amp; Reliability</h2>
        <p>
          ToolSpear executes document and image transformations locally in browser memory using client-side libraries (<code>pdf-lib</code>, <code>pdfjs-dist</code>, <code>mammoth</code>, <code>docx</code>, <code>jszip</code>, HTML5 Canvas, WebAssembly). Where specific AI/OCR features require downloadable model assets—specifically Background Remover and PDF OCR language data—those external requests are documented transparently in our <Link to="/privacy-policy">Privacy Policy</Link>.
        </p>
        <p>
          Rather than making blanket security promises, we aim to describe what each tool actually does, preserve original user files untouched, and improve edge-case handling continuously through automated unit and browser tests.
        </p>
      </section>
    </InfoPageShell>
  );
}

export function ContactPage() {
  const hasPrimaryEmail = Boolean(SITE_CONFIG.contactEmail);
  const hasBusinessEmail = Boolean(SITE_CONFIG.businessEmail);

  return (
    <InfoPageShell
      title="Contact ToolSpear"
      subtitle="Support guidance, bug reporting checklists, and partnership contact information."
      metaTitle="Contact ToolSpear — Support & Enquiries | ToolSpear"
      metaDescription="How to reach ToolSpear support, report bugs effectively, or inquire about partnerships without uploading private files."
      canonicalPath="/contact"
      badgeText="Support & Enquiries"
      lastReviewed={LAST_REVIEWED}
    >
      <section className="info-section">
        <h2>Support &amp; Feedback</h2>
        <p>
          We welcome clear bug reports, format compatibility questions, accessibility feedback, and partnership enquiries. Because ToolSpear currently runs as a client-side static application without a backend contact server, we do not display an interactive message form that cannot deliver messages reliably.
        </p>

        {hasPrimaryEmail ? (
          <div className="info-callout info-callout-success">
            <Mail size={18} aria-hidden="true" />
            <div>
              <strong>Direct Support Email:</strong>{' '}
              <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
              {hasBusinessEmail && (
                <div style={{ marginTop: '6px' }}>
                  <strong>Business &amp; Partnerships:</strong>{' '}
                  <a href={`mailto:${SITE_CONFIG.businessEmail}`}>{SITE_CONFIG.businessEmail}</a>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="info-callout info-callout-warning" data-testid="contact-config-notice">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>Pre-Launch Configuration Notice:</strong> A verified public support email has
              not been configured yet (<code>VITE_CONTACT_EMAIL</code> is currently unset). Before
              publishing ToolSpear to production, configure <code>VITE_CONTACT_EMAIL</code> (and
              optionally <code>VITE_BUSINESS_EMAIL</code>) in your deployment environment so real
              contact links appear here cleanly without placeholder details.
            </div>
          </div>
        )}
      </section>

      <section className="info-section">
        <h2>Bug Reporting Instructions</h2>
        <p>To help reproduce and fix tool issues quickly, please include:</p>
        <ul className="info-list">
          <li><strong>Route URL:</strong> The exact page path (for example, <code>/pdf-merge</code> or <code>/image-compressor</code>).</li>
          <li><strong>Browser &amp; Device:</strong> Browser name/version and operating system (for example, Chrome Desktop or Safari iOS).</li>
          <li><strong>File Characteristics:</strong> Approximate file size, format, and whether the PDF was encrypted or scanned.</li>
          <li><strong>Exact Error Text:</strong> Copy any visible alert message or validation banner text.</li>
        </ul>
        <p>
          <strong>Privacy reminder:</strong> Never email confidential contracts, IDs, financial statements, or private photos when reporting a bug. Describe the issue using synthetic or non-sensitive sample inputs whenever possible.
        </p>
      </section>

      <section className="info-section">
        <h2>Business, Legal &amp; Partnership Enquiries</h2>
        <p>
          For licensing questions, privacy/consent inquiries, or collaboration proposals, use the dedicated business or support contact channel configured above
          {SITE_CONFIG.githubUrl ? (
            <>
              {' '}or inspect public project updates at{' '}
              <a href={SITE_CONFIG.githubUrl} target="_blank" rel="noopener noreferrer">
                the ToolSpear repository
              </a>
              .
            </>
          ) : (
            <>
              . Once <code>VITE_CONTACT_EMAIL</code> or <code>VITE_BUSINESS_EMAIL</code> is set
              before launch, direct <code>mailto:</code> links will automatically render here.
            </>
          )}
        </p>
      </section>
    </InfoPageShell>
  );
}

export function PrivacyPolicyPage() {
  const { openPreferences } = useConsent();

  return (
    <InfoPageShell
      title="Privacy Policy"
      subtitle="Transparent explanation of how ToolSpear handles files, browser storage, external model downloads, and user consent."
      metaTitle="Privacy Policy — File Handling & Storage | ToolSpear"
      metaDescription="Read how ToolSpear processes files locally in your browser, which optional model downloads occur, and how browser storage and consent work."
      canonicalPath="/privacy-policy"
      badgeText="Legal & Privacy"
      lastReviewed={LAST_REVIEWED}
    >
      <div className="info-callout info-callout-success">
        <CheckCircle2 size={18} aria-hidden="true" />
        <div>
          <strong>Plain-Language Summary:</strong> All {TOOL_COUNTS.totalTools} ToolSpear utilities
          process your selected images, PDFs, documents, and data locally inside your browser tab
          without uploading your files to ToolSpear servers. Only two optional features —{' '}
          <strong>Background Remover</strong> and <strong>PDF OCR</strong> (including scanned-PDF
          OCR fallback in PDF to Word) — download public AI/OCR model files from external CDNs on
          first use.
        </div>
      </div>

      <section className="info-section">
        <h2>A. File Handling &amp; Client-Side Processing</h2>
        <p>
          <strong>1. Selecting a File:</strong> When you upload or drop an image, PDF, Word document (<code>.docx</code>), JSON, CSV, or text file into a ToolSpear tool, the browser reads that file into local memory inside your active browser tab using the Web File API.
        </p>
        <p>
          <strong>2. Local Processing Architecture:</strong> Core file conversion, compression, cropping, merging, splitting, watermarking, redaction, form filling, document generation, and calculation logic executes locally on your device via HTML5 Canvas and client-side libraries (such as <code>pdf-lib</code>, <code>pdfjs-dist</code>, <code>mammoth</code>, <code>docx</code>, <code>jszip</code>, <code>heic2any</code>, and <code>@neslinesli93/qpdf-wasm</code>). ToolSpear currently has no backend file-upload server or user database.
        </p>
        <p>
          <strong>3. Transmission &amp; Retention:</strong> Your selected files and generated outputs are not uploaded to ToolSpear servers, and ToolSpear does not retain copies after processing. Temporary preview URLs created with <code>URL.createObjectURL</code> remain strictly in your local browser session and are cleared when you click <strong>Reset</strong> or close the tab.
        </p>
      </section>

      <section className="info-section">
        <h2>B. Cookies &amp; Browser Storage</h2>
        <p>ToolSpear currently sets no HTTP tracking cookies on its own. Browser storage is limited to:</p>
        <ul className="info-list">
          <li><strong>Essential Local Storage:</strong> <code>toolspear-theme</code> saves your light or dark theme preference; <code>toolspear-consent-v1</code> remembers your cookie and storage consent choices for {CONSENT_RETENTION_DAYS} days.</li>
          <li><strong>Functional UI Convenience Storage:</strong> <code>toolspear-recent-tools-v1</code> stores up to 6 recently opened tool paths and names locally in your browser so the homepage &ldquo;Recently Used&rdquo; strip works without any server account (cleared anytime via <strong>Clear</strong>).</li>
          <li><strong>Optional Local Model Caches:</strong> When you choose to run Background Remover or PDF OCR, your browser caches verified downloaded model/language assets locally using versioned Cache Storage (<code>toolspear-model-assets-v2</code> with 30-day TTL checks) plus <code>toolspear-ocr-cache-meta-v1</code> in <code>localStorage</code> for OCR cache expiration metadata, and uses transient IndexedDB staging (<code>keyval-store</code>) during OCR worker initialization that is deleted automatically afterward.</li>
          <li><strong>Analytics &amp; Advertising Storage:</strong> Optional analytics and advertising categories are disabled by default until you actively opt in. Only when you grant Analytics consent, ToolSpear enables privacy-first <strong>Vercel Web Analytics</strong> (<code>@vercel/analytics</code>, cookieless first-party pageview metrics stripped of query strings and hashes) and, if explicitly configured by deployment env vars, <code>Umami</code> / <code>Plausible</code> aggregate telemetry—never filenames or file content. No advertising scripts are installed as of {LAST_REVIEWED}.</li>
          <li><strong>Local Consent Telemetry Aggregates:</strong> When Analytics consent is granted, aggregate counters (<code>toolspear-analytics-agg-v1</code>) may summarize session metrics locally; withdrawing consent clears those aggregates and disables analytics scripts immediately.</li>
        </ul>
      </section>

      <section className="info-section">
        <h2>C. Third-Party Services, Cloud Model Hosting &amp; Network Requests</h2>
        <p>
          While your documents and photos remain inside your browser tab during processing, ToolSpear relies on external hosting and CDN infrastructure to deliver the website and optional AI/OCR model files. External network connections still occur during normal usage, and fully offline processing cannot be guaranteed unless assets are already cached locally:
        </p>
        <div
          className="info-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Third-party services and cloud model CDNs table"
        >
          <table className="info-table">
            <thead>
              <tr>
                <th>Feature / Service</th>
                <th>Provider / Origin</th>
                <th>Purpose</th>
                <th>Data Shared During Request</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Background Remover (ONNX MODNet)</td>
                <td>Cloud object storage / CDN (configured CDN origin such as Cloudflare R2, or fallback mirror <code>huggingface.co</code>)</td>
                <td>Lazily downloads public quantized segmentation weights only when you run Background Remover (version-cached with TTL expiration).</td>
                <td>Standard HTTP request metadata (IP address, User-Agent, asset URL) processed by the CDN host. Your photo is <strong>not</strong> uploaded.</td>
              </tr>
              <tr>
                <td>PDF OCR Language Packs</td>
                <td>Cloud object storage / CDN (configured CDN origin, or fallback mirror <code>cdn.jsdelivr.net</code>)</td>
                <td>Lazily downloads public <code>.traineddata.gz</code> packs strictly for the OCR language(s) you choose to run.</td>
                <td>Standard HTTP request metadata (IP address, User-Agent, language code) processed by the CDN host. Your PDF/image is <strong>not</strong> uploaded.</td>
              </tr>
              <tr>
                <td>Website Hosting &amp; Edge Delivery</td>
                <td>Vercel / Edge CDN</td>
                <td>Delivers ToolSpear HTML, CSS, JavaScript, and WebAssembly application bundles.</td>
                <td>Standard web server and CDN access logs (IP address, User-Agent, requested path) governed by the hosting provider.</td>
              </tr>
              <tr>
                <td>Analytics / Advertising</td>
                <td>Vercel Web Analytics (first-party <code>/_vercel/insights</code>) &amp; optional Umami / Plausible</td>
                <td>Consent-gated aggregate pageview and tool-category measurement only; AdSense is not installed.</td>
                <td>Blocked by default unless you explicitly opt in to Analytics; URLs strip query strings and hash fragments, and no files or filenames are ever sent.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="info-section">
        <h2>D. Your Rights &amp; Controls</h2>
        <p>Depending on your region (such as under GDPR/UK GDPR or state privacy frameworks), you have control over local storage and optional scripts:</p>
        <ul className="info-list">
          <li><strong>Withdraw or Update Consent Anytime:</strong> Open Cookie Settings below or in the footer to reject optional categories or modify preferences immediately.</li>
          <li><strong>Delete Local Data Immediately:</strong> Use your browser&apos;s site data settings to clear <code>localStorage</code>, IndexedDB, and Cache Storage for ToolSpear at any time.</li>
          <li><strong>Access, Correction &amp; Deletion Enquiries:</strong> Because ToolSpear does not collect user accounts or store uploaded documents, there are no server-side user file archives. For privacy questions, see <Link to="/contact">Contact ToolSpear</Link>.</li>
        </ul>
        <p style={{ marginTop: '12px' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={openPreferences}>
            <Settings2 size={14} aria-hidden="true" />
            <span>Manage Cookie &amp; Privacy Settings</span>
          </button>
        </p>
      </section>

      <section className="info-section">
        <h2>E. Policy Updates</h2>
        <p>
          If ToolSpear introduces backend features, analytics providers, advertising, or a Google-certified Consent Management Platform in the future, this Privacy Policy and the consent interface will be updated cleanly prior to activation, with the revision date shown at the top of this page.
        </p>
      </section>
    </InfoPageShell>
  );
}

export function TermsPage() {
  return (
    <InfoPageShell
      title="Terms and Conditions"
      subtitle="Clear terms governing acceptable use, file responsibility, processing limitations, and third-party open-source components."
      metaTitle="Terms and Conditions — Usage & Disclaimers | ToolSpear"
      metaDescription="Review ToolSpear acceptable use rules, file backup recommendations, accuracy disclaimers, processing limits, and liability terms."
      canonicalPath="/terms"
      badgeText="Terms of Service"
      lastReviewed={LAST_REVIEWED}
    >
      <section className="info-section">
        <h2>1. Acceptable Use &amp; Lawful Conduct</h2>
        <p>
          ToolSpear utilities are provided for lawful personal, educational, creative, and business productivity workflows. You agree not to use ToolSpear to generate unlawful content, impersonate entities fraudulently, circumvent unauthorized security protections, or attempt to disrupt static hosting infrastructure.
        </p>
      </section>

      <section className="info-section">
        <h2>2. File Ownership, Authorization &amp; Backup Responsibility</h2>
        <p>
          You retain full rights and ownership over every file you process in ToolSpear. Before using editing, compression, redaction, decryption, or conversion tools:
        </p>
        <ul className="info-list">
          <li><strong>Retain Original Copies:</strong> Always keep a verified backup of important original files before overwriting, splitting, compressing, or converting documents.</li>
          <li><strong>Authorized Access Only:</strong> Only unlock password-protected PDFs or modify documents when you are the document owner or explicitly authorized to do so.</li>
          <li><strong>Copyright Responsibility:</strong> Ensure you hold necessary rights or licenses for images, fonts, watermarks, or source documents you upload into your browser session.</li>
        </ul>
      </section>

      <section className="info-section">
        <h2>3. Accuracy of Generated Files &amp; Technical Limitations</h2>
        <p>
          Automated client-side conversions have inherent technical constraints and depend on your device memory and browser engine:
        </p>
        <ul className="info-list">
          <li><strong>OCR &amp; Format Conversions:</strong> Text extracted via Tesseract.js OCR, Word documents reconstructed from PDF layout, or scanned images compressed heavily should always be manually reviewed before official, academic, medical, financial, or legal reliance.</li>
          <li><strong>Digital Signatures:</strong> Visual PDF signature placement provides convenience annotations only and is not a replacement for regulated Certificate Authority (CA) cryptographic e-signatures where legally required.</li>
          <li><strong>Redaction Guidance:</strong> PDF Redaction rasterizes page content with opaque visual overlays to strip selectable text layers on rendered pages; always inspect exported PDFs carefully before sharing sensitive materials.</li>
          <li><strong>Size &amp; Memory Limits:</strong> Tools enforce practical client-side file size guidelines (typically 25 MB for images and 50 MB per PDF) to reduce browser tab crashes.</li>
        </ul>
      </section>

      <section className="info-section">
        <h2>4. Third-Party Open-Source Libraries &amp; External Models</h2>
        <p>
          ToolSpear relies on client-side open-source libraries (including <code>pdf-lib</code>, <code>pdfjs-dist</code>, <code>mammoth</code>, <code>docx</code>, <code>jszip</code>, <code>heic2any</code>, <code>onnxruntime-web</code>, <code>tesseract.js</code>, and <code>qpdf-wasm</code>) and external CDN model endpoints where documented in the <Link to="/privacy-policy">Privacy Policy</Link>. External model availability is outside ToolSpear&apos;s direct control and may be temporarily interrupted if third-party CDNs are unreachable.
        </p>
      </section>

      <section className="info-section">
        <h2>5. Service Availability &amp; Limitation of Liability</h2>
        <p>
          ToolSpear is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of uninterrupted availability, fitness for a particular regulatory purpose, or zero conversion error. To the maximum extent permitted by applicable law, ToolSpear contributors and operators are not liable for indirect, incidental, or consequential damages resulting from device crashes, browser compatibility issues, unbacked-up file loss, or reliance on unverified converted outputs.
        </p>
      </section>

      <section className="info-section">
        <h2>6. Changes &amp; Contact</h2>
        <p>
          We may update, improve, or discontinue individual tools and update these Terms over time. Questions regarding these Terms can be sent via the channels documented on our <Link to="/contact">Contact page</Link>.
        </p>
      </section>
    </InfoPageShell>
  );
}

export function CookiePolicyPage() {
  const { consentRecord, openPreferences, resetConsentDecision } = useConsent();

  return (
    <InfoPageShell
      title="Cookie Policy"
      subtitle="Clear breakdown of cookies, local browser storage keys, optional script controls, and how long preferences are stored."
      metaTitle="Cookie Policy — Storage & Consent Settings | ToolSpear"
      metaDescription="See which storage keys ToolSpear uses, why optional analytics and ad scripts stay blocked by default, and how to update consent preferences."
      canonicalPath="/cookie-policy"
      badgeText="Cookie & Storage Disclosure"
      lastReviewed={LAST_REVIEWED}
    >
      <section className="info-section">
        <h2>What Cookies &amp; Browser Storage Are</h2>
        <p>
          Cookies are small text files placed by websites in a browser, while modern client-side web apps also use local storage (<code>localStorage</code>), IndexedDB, and Cache Storage to save settings on your device without sending repeated server requests.
        </p>
      </section>

      <section className="info-section">
        <h2>Actual Storage Used by ToolSpear Today</h2>
        <div
          className="info-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Third-party services and cloud model CDNs table"
        >
          <table className="info-table">
            <thead>
              <tr>
                <th>Key / Store</th>
                <th>Category</th>
                <th>Purpose &amp; Retention</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>toolspear-theme</code> (localStorage)</td>
                <td>Essential</td>
                <td>Remembers your light or dark UI theme choice until changed or cleared.</td>
              </tr>
              <tr>
                <td><code>toolspear-consent-v1</code> (localStorage)</td>
                <td>Essential</td>
                <td>Stores your cookie/storage consent decision for <strong>{CONSENT_RETENTION_DAYS} days</strong> (or until cleared).</td>
              </tr>
              <tr>
                <td><code>toolspear-recent-tools-v1</code> (localStorage)</td>
                <td>Functional UI Preference</td>
                <td>Stores up to 6 recently opened tool routes locally for quick access on the homepage; cleared anytime via <strong>Clear</strong>.</td>
              </tr>
              <tr>
                <td><code>toolspear-model-assets-v2</code> (Cache Storage)</td>
                <td>Functional Tool Cache</td>
                <td>Created only if you use Background Remover or PDF OCR to cache SHA-256-verified MODNet (~6.4 MB) and OCR <code>.traineddata.gz</code> packs (30-day TTL).</td>
              </tr>
              <tr>
                <td><code>toolspear-ocr-cache-meta-v1</code> (localStorage)</td>
                <td>Functional Tool Cache</td>
                <td>Created only when PDF OCR runs to track 30-day cache expiration timestamps per OCR language code.</td>
              </tr>
              <tr>
                <td><code>keyval-store</code> (IndexedDB)</td>
                <td>Transient Functional Staging</td>
                <td>Stages SHA-256-verified OCR language bytes briefly during Tesseract.js worker startup and is deleted immediately after initialization.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="info-section">
        <h2>Optional Categories &amp; Third-Party Scripts</h2>
        <ul className="info-list">
          <li><strong>Analytics Cookies / Telemetry:</strong> Disabled by default. Consent-gated <strong>Vercel Web Analytics</strong> (cookieless first-party pageview metrics with query/hash stripping), optional Umami or Plausible scripts, and local aggregate counters only run when you enable Analytics via <strong>Accept All</strong> or <strong>Customize Preferences</strong>, and are halted immediately (with scripts removed and local aggregates wiped) upon revocation.</li>
          <li><strong>Advertising Cookies:</strong> Disabled by default. <strong>Google AdSense and advertising scripts are not installed in this build.</strong> Furthermore, ToolSpear&apos;s custom preference banner does <strong>not</strong> satisfy Google&apos;s certified Consent Management Platform (CMP) / IAB TCF v2.2 requirements for the EEA, UK, or Switzerland, so a Google-certified CMP must be integrated prior to enabling AdSense tags.</li>
          <li><strong>Third-Party Cookies:</strong> ToolSpear does not embed third-party social tracking widgets or advertising pixels.</li>
        </ul>
      </section>

      <section className="info-section">
        <h2>Manage or Withdraw Your Consent</h2>
        <div className="info-callout info-callout-success">
          <CheckCircle2 size={18} aria-hidden="true" />
          <div>
            <strong>Current Consent Status:</strong>{' '}
            <code>{consentRecord?.status ?? 'unset (optional scripts blocked)'}</code>
            {consentRecord?.updatedAt && (
              <span className="field-hint" style={{ marginLeft: '8px' }}>
                Updated: {consentRecord.updatedAt.slice(0, 10)} (expires after {CONSENT_RETENTION_DAYS} days)
              </span>
            )}
          </div>
        </div>
        <div className="actions-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={openPreferences}
            data-testid="cookie-policy-manage-btn"
          >
            <Settings2 size={16} aria-hidden="true" />
            <span>Open Cookie Settings</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={resetConsentDecision}
            data-testid="cookie-policy-reset-btn"
          >
            Reset Stored Consent
          </button>
        </div>
      </section>
    </InfoPageShell>
  );
}
