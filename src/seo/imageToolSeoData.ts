import { makeFaq, type ToolSeoArticle } from './seoTypes';

export const IMAGE_TOOL_SEO_DATA: Record<string, ToolSeoArticle> = {
  '/image-converter': {
    path: '/image-converter',
    name: 'Image Converter',
    categoryLabel: 'Image Studio',
    metaTitle: 'Image Converter Online — PNG, JPG & WebP | ToolNest',
    metaDescription:
      'Convert images between PNG, JPEG, and WebP formats in batch directly in your browser. Preview before/after results and download individually or as a ZIP archive.',
    intro:
      'The ToolNest Image Converter lets you transform PNG, JPEG, and WebP images locally using your browser HTML5 Canvas encoder without uploading photos to remote servers.',
    steps: [
      'Drag and drop one or more PNG, JPEG, or WebP files into the Image Converter workspace.',
      'Select your desired output format (PNG, JPEG, or WebP) and adjust compression quality in the right settings panel.',
      'Click Convert Image to inspect side-by-side before and after previews along with exact size comparisons.',
      'Download individual converted images or export all outputs in a single ZIP archive.',
    ],
    features: [
      'Batch conversion for single or multiple images.',
      'Before-and-after visual preview with Zoom and Fit controls.',
      'Binary magic-byte validation to catch corrupted or mismatched extensions.',
      'One-click ZIP archive bundling when converting multiple files.',
    ],
    supportedFormats: 'Input & Output: PNG (.png), JPEG (.jpg), WebP (.webp) up to 25 MB per file.',
    privacyExplanation:
      'Image decoding and Canvas2D re-encoding occur 100% locally inside browser memory. Source images are never transmitted to any server.',
    faqs: makeFaq(
      'Image Converter',
      'No. All image conversions execute locally inside your browser tab.',
      'Supports valid PNG, JPEG, and WebP files up to 25 MB each and up to 8192 px per edge.',
      {
        q: 'How is transparency handled when converting PNG to JPEG?',
        a: 'Because JPEG does not support alpha transparency, ToolNest fills transparent areas with a crisp white background automatically.',
      },
    ),
    relatedPaths: ['/image-compressor', '/image-resizer', '/heic-converter', '/image-cropper', '/image-studio'],
  },

  '/image-compressor': {
    path: '/image-compressor',
    name: 'Image Compressor',
    categoryLabel: 'Image Studio',
    metaTitle: 'Image Compressor Online — Shrink PNG, JPG & WebP | ToolNest',
    metaDescription:
      'Compress JPG, WebP, and PNG images locally with quality presets and instant before/after file size savings. Batch ZIP export supported.',
    intro:
      'Reduce image file sizes for faster websites, email attachments, and forms using adjustable lossy compression presets and real byte-savings metrics.',
    steps: [
      'Upload one or multiple PNG, JPEG, or WebP files via click or drag-and-drop.',
      'Choose a quick preset (Balanced 82% or High Savings WebP) or drag the quality slider between 15% and 100%.',
      'Click Compress Image to generate compressed previews and inspect percentage size reduction.',
      'Compare original vs compressed clarity side-by-side and download the optimized file or ZIP.',
    ],
    features: [
      'Interactive quality slider and one-click compression presets.',
      'Exact before-and-after byte readout and percentage savings summary.',
      'Side-by-side, Before, and After toggle with zoom inspection.',
      'Multi-image batch compression with ZIP archive download.',
    ],
    supportedFormats: 'Input & Output: JPEG (.jpg), WebP (.webp), and PNG (.png) up to 25 MB per image.',
    privacyExplanation:
      'Compression happens directly in your browser using HTML5 Canvas. No images leave your computer or phone.',
    faqs: makeFaq(
      'Image Compressor',
      'No. Your photos stay inside browser memory for local compression.',
      'Best savings are achieved when exporting to JPEG or WebP (PNG output is always lossless). Max 25 MB per file.',
      {
        q: 'Does compressing PNG to PNG reduce size significantly?',
        a: 'Canvas PNG export is lossless, so switching photographic PNGs to Balanced JPEG or High Savings WebP yields dramatically smaller file sizes.',
      },
    ),
    relatedPaths: ['/image-converter', '/image-resizer', '/image-dpi-checker', '/background-remover'],
  },

  '/image-resizer': {
    path: '/image-resizer',
    name: 'Image Resizer',
    categoryLabel: 'Image Studio',
    metaTitle: 'Image Resizer Online — Resize by Pixels or Percentage | ToolNest',
    metaDescription:
      'Resize PNG, JPG, and WebP images to exact pixel width and height or quick percentage presets while maintaining aspect ratio locally in your browser.',
    intro:
      'Change image pixel dimensions cleanly for social media, passports, thumbnails, or web layouts with automatic aspect ratio locking and batch support.',
    steps: [
      'Drop one or more images into Image Resizer.',
      'Enter Target Width or Target Height in pixels, or click a Quick Scale preset (25%, 50%, 75%, 150%, 200%).',
      'Keep Lock Aspect Ratio checked to prevent distortion, choose output format and quality, then click Resize Image.',
      'Inspect the resized preview and download individually or as a ZIP archive.',
    ],
    features: [
      'Aspect-ratio lock automatically computes matching height or width.',
      'Quick percentage scale presets alongside exact pixel inputs.',
      'Supports batch resizing multiple images cleanly.',
      'Outputs crisp PNG, JPEG, or WebP files up to 8192 px.',
    ],
    supportedFormats: 'PNG, JPEG, WebP (up to 25 MB input, 8192 × 8192 px max output).',
    privacyExplanation:
      'Resizing runs completely client-side via Canvas2D scaling without server uploads.',
    faqs: makeFaq(
      'Image Resizer',
      'No. Pixel scaling takes place strictly in your browser.',
      'Accepts PNG, JPEG, and WebP images up to 25 MB; maximum canvas export dimension is 8192 px.',
      {
        q: 'Can I unlock aspect ratio for custom dimensions?',
        a: 'Yes. Uncheck Lock Aspect Ratio in the right settings panel to specify independent width and height values.',
      },
    ),
    relatedPaths: ['/image-cropper', '/image-compressor', '/image-dpi-checker', '/contact-sheet-generator'],
  },

  '/heic-converter': {
    path: '/heic-converter',
    name: 'HEIC Converter',
    categoryLabel: 'Image Studio',
    metaTitle: 'HEIC Converter — Convert iPhone HEIC/HEIF to JPG or PNG | ToolNest',
    metaDescription:
      'Convert Apple HEIC and HEIF photos into universal JPG or PNG files directly inside your browser with batch ZIP download.',
    intro:
      'Open and convert Apple iPhone HEIC and HEIF containers into widely compatible JPEG or PNG images locally using WebAssembly libheif decoding.',
    steps: [
      'Upload one or more .heic or .heif photo files from your device.',
      'Choose JPEG or PNG output format and adjust JPEG quality if needed.',
      'Click Convert HEIC Images and monitor progress while frames decode locally.',
      'Preview converted images and download files individually or together as a ZIP.',
    ],
    features: [
      'Validates genuine ISO BMFF ftyp container headers (heic, heix, hevc, mif1, msf1).',
      'Bundled local decoder — works completely offline in browser.',
      'Configurable JPEG quality slider or lossless PNG export.',
      'Batch conversion with automatic ZIP packaging.',
    ],
    supportedFormats: 'Input: HEIC / HEIF (.heic, .heif) -> Output: JPEG (.jpg) or PNG (.png).',
    privacyExplanation:
      'Photos are decoded inside a local WebAssembly worker bundled with ToolNest. Your camera roll images never touch external servers.',
    faqs: makeFaq(
      'HEIC Converter',
      'No. Conversion runs locally using bundled WASM decoding.',
      'Supports genuine HEIC/HEIF files up to 25 MB per photo.',
      {
        q: 'Why was my file rejected as invalid HEIC?',
        a: 'ToolNest inspects binary ISO BMFF ftyp headers to catch renamed JPEG/text files masquerading with a .heic extension.',
      },
    ),
    relatedPaths: ['/image-converter', '/image-compressor', '/image-metadata-inspector', '/image-to-pdf'],
  },

  '/image-cropper': {
    path: '/image-cropper',
    name: 'Image Cropper',
    categoryLabel: 'Image Studio',
    metaTitle: 'Image Cropper Online — Aspect Presets, Rotate & Flip | ToolNest',
    metaDescription:
      'Crop JPG, PNG, and WebP images with free selection or 1:1, 4:3, 16:9, and 3:2 presets. Rotate, flip horizontally/vertically, and preserve PNG transparency.',
    intro:
      'Frame photos accurately using interactive drag handles, preset aspect ratios, 90-degree rotations, horizontal/vertical flips, and pixel-level bounds.',
    steps: [
      'Upload a PNG, JPEG, or WebP image into the interactive crop canvas.',
      'Choose Free crop or select a ratio preset (1:1, 4:3, 16:9, 3:2), then drag edges or type exact Crop X/Y/Width/Height coordinates.',
      'Use Rotate -90°/+90° and Flip H/V buttons to orient the image properly.',
      'Choose PNG (preserves transparency) or JPEG, click Apply Crop & Preview, and download.',
    ],
    features: [
      'Smooth 8-handle interactive selection overlay with rule-of-thirds grid.',
      'Preset aspect ratios: Free, 1:1, 4:3, 16:9, and 3:2.',
      'Non-destructive preview before export plus transparent PNG support.',
      'Rotation and horizontal/vertical mirroring controls.',
    ],
    supportedFormats: 'Input: PNG, JPEG, WebP -> Output: Transparent PNG or JPEG.',
    privacyExplanation:
      'Cropping and orientation transforms run 100% locally in your browser via Canvas2D.',
    faqs: makeFaq(
      'Image Cropper',
      'No. Images remain inside your browser throughout cropping and export.',
      'Supports PNG, JPEG, and WebP up to 25 MB; preserves alpha transparency when exporting PNG.',
      {
        q: 'Can I specify exact pixel width and height for my crop box?',
        a: 'Yes. The Crop Coordinates panel in the right sidebar accepts exact integer X, Y, Width, and Height pixel inputs.',
      },
    ),
    relatedPaths: ['/image-resizer', '/background-remover', '/image-compressor', '/image-watermark'],
  },

  '/background-remover': {
    path: '/background-remover',
    name: 'Background Remover',
    categoryLabel: 'Image Studio',
    metaTitle: 'Background Remover Online — Transparent PNG Cutout | ToolNest',
    metaDescription:
      'Remove photo backgrounds locally using MODNet neural segmentation in your browser. Export transparent PNGs or apply custom solid background colors.',
    intro:
      'Isolate portraits, products, and objects automatically in your browser with neural foreground segmentation and instant solid-color or transparent backgrounds.',
    steps: [
      'Upload a clear PNG, JPEG, or WebP portrait, product, or object photo.',
      'Click Remove Background to run browser-based MODNet ONNX segmentation.',
      'Preview the cutout over transparency checkerboard or choose White, Dark Slate, Blue, or a custom background color.',
      'Download the resulting full-resolution PNG image.',
    ],
    features: [
      'Runs real MODNet ONNX neural segmentation via WebAssembly inside your browser.',
      'Exports cutouts at original upload dimensions with smooth alpha edges.',
      'Instant re-compositing onto transparent or custom solid color backgrounds without re-running inference.',
      'Includes model cancel button and browser Cache API caching after first download.',
    ],
    supportedFormats: 'Input: PNG, JPEG, WebP (max 25 MB / 8192 px) -> Output: PNG.',
    privacyExplanation:
      'Your uploaded photos never leave your device. On first run only, the ~6.4 MB quantized Apache-2.0 MODNet ONNX model is downloaded from Hugging Face CDN and cached locally in your browser.',
    faqs: makeFaq(
      'Background Remover',
      'Your image stays 100% local in browser RAM. Only the public ONNX segmentation model weights (~6.4 MB) are fetched from Hugging Face CDN on first use.',
      'Accepts PNG, JPEG, and WebP up to 25 MB. Exports full-resolution PNG with transparent or custom fill.',
      {
        q: 'Can I change the background color after removing the background?',
        a: 'Yes. Selecting Transparent, White, Dark Slate, Blue, or a custom hex color updates the PNG result immediately.',
      },
    ),
    relatedPaths: ['/image-cropper', '/image-watermark', '/image-compressor', '/image-to-pdf'],
  },

  '/image-watermark': {
    path: '/image-watermark',
    name: 'Image Watermark',
    categoryLabel: 'Image Studio',
    metaTitle: 'Image Watermark Tool — Add Text or Logo to Photos | ToolNest',
    metaDescription:
      'Add customizable text or logo watermarks to single or batch images online. Adjust opacity, rotation, placement grid, or tiled pattern locally.',
    intro:
      'Protect photography, portfolios, and drafts with semi-transparent text marks or your brand logo stamped across single images or entire folders.',
    steps: [
      'Upload one or more PNG, JPEG, or WebP images into the workspace.',
      'Select Text or Logo mode in the right settings panel and enter your mark text or upload a PNG/JPG logo.',
      'Adjust placement (9 anchor positions or Tiled Diagonal Grid), opacity, size, color, and rotation.',
      'Click Apply Watermark, compare before and after previews, and download PNG/JPEG or ZIP.',
    ],
    features: [
      'Supports both typographic text watermarks and transparent PNG logo overlays.',
      'Tiled diagonal grid option covers full images cleanly for draft protection.',
      'Batch watermarking with automatic ZIP archive download.',
      'Fine-grained opacity, angle (-90° to +90°), size, and color controls.',
    ],
    supportedFormats: 'Base Images: PNG, JPEG, WebP -> Output: PNG or JPEG.',
    privacyExplanation:
      'Watermarks are rendered directly onto your images inside browser memory without external server uploads.',
    faqs: makeFaq(
      'Image Watermark',
      'No. All rendering and logo compositing runs locally in your browser.',
      'Works with PNG, JPEG, and WebP base files and logo overlays up to 25 MB.',
      {
        q: 'How do I cover an entire proof image with repeated text?',
        a: 'Set Placement to Tiled Diagonal Grid and adjust Rotation (e.g. -25°) and Opacity in the right settings panel.',
      },
    ),
    relatedPaths: ['/image-cropper', '/pdf-watermark', '/image-compressor', '/contact-sheet-generator'],
  },

  '/image-metadata-inspector': {
    path: '/image-metadata-inspector',
    name: 'Image Metadata Inspector',
    categoryLabel: 'Image Studio',
    metaTitle: 'Image Metadata & EXIF Inspector + Stripper Online | ToolNest',
    metaDescription:
      'Inspect hidden EXIF camera settings, GPS tags, DPI, color depth, and PNG text chunks locally, then strip metadata cleanly with one click.',
    intro:
      'Read binary container headers directly in your browser to see camera make/model, exposure, ISO, software tags, and GPS flags—and export a clean metadata-free copy.',
    steps: [
      'Upload a JPEG, PNG, WebP, BMP, TIFF, or HEIC image.',
      'Inspect container format, pixel dimensions, embedded DPI, alpha channel, and parsed EXIF or text tags.',
      'Review any GPS privacy warning banner if location metadata is present.',
      'Click Strip Metadata & Download Clean to re-encode pure pixel data without tracking tags.',
    ],
    features: [
      'Pure TypeScript binary parser for JPEG APP0/APP1 EXIF, PNG IHDR/pHYs/tEXt/eXIf, WebP chunks, and BMP headers.',
      'Detects embedded GPS tags before sharing photos publicly.',
      'One-click clean re-encode removes EXIF, GPS, software, and text chunks.',
      'Supports instant zoom inspection on the preview canvas.',
    ],
    supportedFormats: 'Inspect: JPEG, PNG, WebP, BMP, TIFF, HEIC | Strip Output: PNG, JPEG, WebP.',
    privacyExplanation:
      'File headers and EXIF bytes are parsed inside browser memory so personal metadata never leaves your device.',
    faqs: makeFaq(
      'Image Metadata Inspector',
      'No. Metadata parsing and stripping run 100% locally in your browser.',
      'Inspects JPEG, PNG, WebP, BMP, TIFF, and HEIC; exports clean metadata-stripped PNG/JPEG/WebP copies.',
      {
        q: 'Does stripping metadata alter visual pixels?',
        a: 'For PNG/WebP clean export pixels match closely, and JPEG re-encodes at 94% quality with all APP1 EXIF and GPS tags removed.',
      },
    ),
    relatedPaths: ['/image-dpi-checker', '/image-watermark', '/pdf-metadata-editor', '/image-converter'],
  },

  '/image-dpi-checker': {
    path: '/image-dpi-checker',
    name: 'Image DPI Checker',
    categoryLabel: 'Image Studio',
    metaTitle: 'Image DPI Checker & Print Resolution Updater | ToolNest',
    metaDescription:
      'Check embedded X/Y DPI and print size in inches or cm for PNG, JPEG, and BMP images. Embed lossless 300 DPI headers into PNG and JPEG files.',
    intro:
      'Verify whether your artwork or photography meets 300 DPI print requirements, compute exact physical print dimensions, and rewrite DPI metadata losslessly.',
    steps: [
      'Upload a PNG, JPEG, WebP, BMP, or TIFF file to read its embedded physical density header.',
      'Check detected X/Y DPI, source chunk (PNG pHYs, JPEG EXIF IFD0, or JFIF APP0), and print size in inches and cm.',
      'Set a target print resolution (such as 300 DPI) in the right panel.',
      'Click Write DPI & Download to update PNG pHYs or JPEG JFIF density bytes without recompressing pixels.',
    ],
    features: [
      'Reads PNG pHYs, JPEG JFIF & EXIF, TIFF IFD0, and BMP resolution headers.',
      'Calculates physical print dimensions at detected DPI and target DPI.',
      'Lossless binary DPI chunk injection for PNG and JPEG preserves original pixel quality.',
      'One-click 300 DPI Print preset button.',
    ],
    supportedFormats: 'Inspect: PNG, JPEG, WebP, BMP, TIFF | Write DPI: PNG & JPEG.',
    privacyExplanation:
      'Resolution headers are read and modified strictly in client-side memory without uploading assets.',
    faqs: makeFaq(
      'Image DPI Checker',
      'No. Binary DPI header updates occur locally inside your browser.',
      'Reads DPI across PNG, JPEG, WebP, BMP, and TIFF; writes lossless DPI metadata directly to PNG and JPEG.',
      {
        q: 'Does changing DPI modify my image pixel resolution?',
        a: 'No. Updating PNG pHYs or JPEG JFIF headers updates print-scale metadata losslessly while keeping exact pixel dimensions unchanged.',
      },
    ),
    relatedPaths: ['/image-metadata-inspector', '/image-resizer', '/image-compressor', '/contact-sheet-generator'],
  },

  '/color-palette-extractor': {
    path: '/color-palette-extractor',
    name: 'Color Palette Extractor',
    categoryLabel: 'Image Studio',
    metaTitle: 'Color Palette Extractor from Image — HEX, RGB & CSS | ToolNest',
    metaDescription:
      'Extract dominant color schemes from photos and UI screenshots with HEX, RGB, HSL, and coverage percentages. Export CSS variables, JSON, or PNG swatch cards.',
    intro:
      'Generate balanced color palettes from any photograph, illustration, or brand asset using median-cut color quantization directly in your browser.',
    steps: [
      'Upload a PNG, JPEG, or WebP image into the Color Palette Extractor.',
      'Choose how many dominant colors to extract (3 to 12) in the right settings panel.',
      'Click Extract Palette to compute HEX, RGB, HSL values and pixel coverage percentages.',
      'Copy individual hex codes or download the palette as a PNG swatch card, CSS variables file, or JSON.',
    ],
    features: [
      'Median-cut color quantization sorted by pixel coverage percentage.',
      'Displays HEX, RGB, and HSL values for every extracted swatch.',
      'One-click copy button per color plus full CSS :root variables export.',
      'Generates printable PNG swatch card and machine-readable JSON.',
    ],
    supportedFormats: 'Input: PNG, JPEG, WebP -> Output: PNG Swatch Card, CSS (.css), JSON (.json).',
    privacyExplanation:
      'Pixel sampling and quantization execute locally in browser Canvas memory.',
    faqs: makeFaq(
      'Color Palette Extractor',
      'No. Image pixels are analyzed completely offline inside your browser.',
      'Supports PNG, JPEG, and WebP images up to 25 MB.',
      {
        q: 'Can I copy extracted colors directly into CSS stylesheets?',
        a: 'Yes. Click Download CSS Variables to save a ready-to-use :root custom properties stylesheet.',
      },
    ),
    relatedPaths: ['/image-cropper', '/image-metadata-inspector', '/contact-sheet-generator', '/image-converter'],
  },

  '/contact-sheet-generator': {
    path: '/contact-sheet-generator',
    name: 'Contact Sheet Generator',
    categoryLabel: 'Image Studio',
    metaTitle: 'Contact Sheet Generator — Photo Grid PNG & PDF Maker | ToolNest',
    metaDescription:
      'Arrange multiple photos into a clean labeled thumbnail contact sheet grid and export as high-resolution PNG or PDF locally in your browser.',
    intro:
      'Create organized visual proof sheets from shoots, UI screenshots, or asset libraries with customizable grid columns, thumbnail sizes, titles, and captions.',
    steps: [
      'Upload two or more PNG, JPEG, or WebP images into the workspace.',
      'Customize sheet title, columns (1–6), cell dimensions, backdrop color, and filename captions in the right panel.',
      'Click Generate PNG Contact Sheet or Generate PDF Contact Sheet.',
      'Inspect the rendered proof sheet on the center canvas and download.',
    ],
    features: [
      'Configurable column count, cell size, padding, and backdrop color.',
      'Optional filename and resolution captions beneath every thumbnail.',
      'Preserves original aspect ratio inside uniform gallery cells.',
      'Exports crisp PNG raster sheets or single-page vector-wrapped PDFs.',
    ],
    supportedFormats: 'Input: Multiple PNG, JPEG, WebP images -> Output: PNG or PDF.',
    privacyExplanation:
      'Thumbnail grids are drawn locally using HTML5 Canvas2D and pdf-lib.',
    faqs: makeFaq(
      'Contact Sheet Generator',
      'No. All images are tiled into your contact sheet locally in your browser.',
      'Accepts multiple PNG, JPEG, and WebP images up to 8192 px maximum sheet dimension.',
      {
        q: 'What is the difference between Contact Sheet Generator and Image to PDF?',
        a: 'Contact Sheet Generator places multiple thumbnails per grid sheet for visual review, while Image to PDF puts one full image per PDF page.',
      },
    ),
    relatedPaths: ['/image-to-pdf', '/image-resizer', '/image-watermark', '/pdf-booklet-maker'],
  },
};
