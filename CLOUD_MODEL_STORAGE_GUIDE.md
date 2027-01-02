# ToolSpear Cloud Model Storage & Deployment Guide

ToolSpear keeps large AI weights and OCR language packs out of the local repository and out of Vercel website deployments. All UI, routing, WebAssembly wrappers, and client-side tool logic ship on Vercel, while binary model files live in public read-only cloud object storage behind a CDN.

## 1. Recommended Provider Comparison

| Provider | Free Tier & Storage Cost | Public CDN / Egress Cost | Global Latency (India & Worldwide) | Suitability |
| --- | --- | --- | --- | --- |
| **Cloudflare R2** (Recommended) | **10 GB/month free**, then \$0.015/GB-month | **\$0 egress fees** + free Cloudflare CDN edge caching across India (BOM, DEL, MAA, BLR) & 300+ PoPs | Best-in-class edge caching with custom domain (`models.yourdomain.com`) | Best fit for static AI weights (6.32 MiB MODNet + 0.67–2.82 MiB compressed OCR packs; 16.16 MiB total) |
| **Amazon S3 + CloudFront** | Paid per GB stored (~\$0.023/GB-month after 12-mo free trial) | CloudFront 1 TB/month always-free egress; S3 origin requests & regional egress above free tier apply | Strong global PoPs via CloudFront | Solid enterprise alternative if already on AWS |
| **Backblaze B2 + Cloudflare** | 10 GB free storage (~\$0.006/GB-month above) | Free egress up to 3x storage via Bandwidth Alliance with Cloudflare | Fast when fronted by Cloudflare CDN | Good secondary option, requires extra CNAME setup vs native R2 custom domain |

> **Recommendation:** Use **Cloudflare R2** (no paid plan required under the 10 GB/month free tier; \$0 egress when served through a custom domain on Cloudflare DNS; native S3-compatible upload API + CORS support).

---

## 2. Bucket Directory Layout & Exact Assets

Keep the exact existing upstream model versions (do **not** alter weights unless updating `src/utils/modelChecksums.json` and bumping `VITE_MODEL_ASSET_VERSION`):

1. **Background Remover (`Xenova/modnet` quantized ONNX — `6,632,188` bytes / `6.32 MiB`)**
   - Bucket path: `models/modnet/<VERSION>/model_quantized.onnx` (default `<VERSION>` = `2026-12`)
   - Upstream source: `https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx`

2. **Tesseract OCR Language Packs (`4.0.0_best_int` `.traineddata.gz`, 10 supported codes)**
   - Bucket path prefix: `ocr/tessdata/<VERSION>/<lang>.traineddata.gz`
   - Upstream pattern: `https://cdn.jsdelivr.net/npm/@tesseract.js-data/<lang>/4.0.0_best_int/<lang>.traineddata.gz`
   - Measured asset sizes from upstream (`4.0.0_best_int`, gzipped transfer size vs uncompressed `.traineddata`):

| Language | `.traineddata.gz` Bytes | `.traineddata.gz` (MiB) | Uncompressed Bytes | Uncompressed (MiB) |
| --- | ---: | ---: | ---: | ---: |
| `eng` (English) | 2,952,873 | 2.82 | 5,199,098 | 4.96 |
| `spa` (Spanish) | 2,100,190 | 2.00 | 3,379,457 | 3.22 |
| `jpn` (Japanese) | 2,030,256 | 1.94 | 3,039,374 | 2.90 |
| `chi_sim` (Chinese Simplified) | 1,718,768 | 1.64 | 2,471,033 | 2.36 |
| `ara` (Arabic) | 1,661,906 | 1.58 | 2,495,395 | 2.38 |
| `ita` (Italian) | 1,660,998 | 1.58 | 3,126,172 | 2.98 |
| `por` (Portuguese) | 1,392,239 | 1.33 | 2,422,444 | 2.31 |
| `hin` (Hindi) | 1,389,692 | 1.33 | 1,651,097 | 1.57 |
| `deu` (German) | 1,333,102 | 1.27 | 2,070,514 | 1.97 |
| `fra` (French) | 707,406 | 0.67 | 1,248,107 | 1.19 |
| **Total (10 packs)** | **16,947,430** | **16.16** | **27,102,691** | **25.85** |

---

## 3. Verified Uploads (Temp-File Staging + SHA-256 Enforcement)

Use **`scripts/upload-models.mjs`** instead of piping raw remote streams directly into cloud storage. The script:

1. Downloads each model into an isolated temporary folder inside your OS temp directory (`os.tmpdir()`).
2. Computes the file's SHA-256 checksum on disk and compares it against `src/utils/modelChecksums.json`.
3. **Aborts immediately before any upload** if a checksum is missing, malformed, or mismatched.
4. Uploads verified files only, reads credentials strictly from environment variables (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`) without logging or passing secrets on command lines, and deletes temporary files in a `finally` block.

```bash
# 1. Dry-run locally (downloads to temp files, verifies SHA-256 digests, uploads nothing, cleans temp files):
node scripts/upload-models.mjs --dry-run

# 2. Live upload to Cloudflare R2 (credentials set securely in environment, never in git or CLI flags):
export R2_BUCKET="toolspear-models"
export R2_ENDPOINT="https://<YOUR_ACCOUNT_ID>.r2.cloudflarestorage.com"
export VITE_MODEL_ASSET_VERSION="2026-12"
export AWS_DEFAULT_REGION="auto"
# Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in your shell or CI secret store, then run:
node scripts/upload-models.mjs
```

Never place `.onnx`, `.traineddata`, `.traineddata.gz`, `models/`, `tessdata/`, `.env`, `.env.local`, or `debug.log` inside the Git repository or Vercel deployment directory (all are excluded in `.gitignore`). Keep `.env.example` committed with placeholder comments only.

---

## 4. Bucket Security, CORS & Cache Headers

- **Public read-only access only:** Allow public `GET` / `HEAD` reads on the connected custom CDN domain (never expose S3/R2 Access Keys or API tokens in `VITE_*` frontend variables).
- **Object storage caching headers:** Set `Cache-Control: public, max-age=31536000, immutable` on versioned object keys (`/models/modnet/2026-12/...` and `/ocr/tessdata/2026-12/...`). When releasing updated weights, upload under a new `<VERSION>` prefix and bump `VITE_MODEL_ASSET_VERSION`.
- **Website WASM & static caching (`vercel.json`):** `scripts/hosting-config.mjs` emits Vercel cache rules so content-hashed Vite assets under `/assets/` (including `/assets/(.*\.wasm)` for `Content-Type: application/wasm` and `/assets/(.*)`) receive `Cache-Control: public, max-age=31536000, immutable`, while unhashed filenames outside `/assets/` (`/((?!assets/).*\.wasm)` plus icon/manifest/SEO files in `public/`) receive short `Cache-Control: public, max-age=3600, must-revalidate`.
- **CORS policy on the bucket:**

```json
[
  {
    "AllowedOrigins": [
      "https://yourdomain.com",
      "https://www.yourdomain.com",
      "http://localhost:5173",
      "http://127.0.0.1:4173"
    ],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range", "Origin", "Accept"],
    "ExposeHeaders": ["Content-Length", "ETag"],
    "MaxAgeSeconds": 86400
  }
]
```

---

## 5. Connecting Vercel, Automatic CSP Generation & Node Compatibility

1. Set these public environment variables in **Vercel → Project Settings → Environment Variables** (or in `.env` during local builds):
   - `SITE_URL=https://toolspear.online` (and/or `VITE_SITE_URL=https://toolspear.online`) — configures canonical `<link rel="canonical">`, `og:url`, absolute `og:image`, `sitemap.xml`, and `robots.txt`.
   - `VITE_MODEL_CDN_URL=https://models.yourdomain.com` *(optional — leave unset to use verified Hugging Face + jsDelivr CDNs)*
   - `VITE_MODEL_ASSET_VERSION=2026-12`
   - `ENABLE_HSTS=true` *(set only after verifying HTTPS on the apex domain and all subdomains)*
2. **Do not hand-edit generated rules in `vercel.json`.** [`scripts/hosting-config.mjs`](scripts/hosting-config.mjs) is the single source of truth for security headers, cache rules, and legacy redirects:
   - During `npm run build` (`prebuild`) or `npm run generate:config`, `scripts/hosting-config.mjs` reads `VITE_MODEL_CDN_URL` and automatically updates `Content-Security-Policy` in `vercel.json`.
   - During local `vite dev` / `vite preview`, `vite.config.ts` loads `.env*` files via `loadEnv(mode, process.cwd(), '')` and calls `buildSecurityHeaders(env)` from `scripts/hosting-config.mjs`.
   - Public upstream fallbacks (`https://huggingface.co`, `https://*.hf.co`, and `https://cdn.jsdelivr.net`) remain permitted; unnecessary wildcards (`*.huggingface.co`, `*.r2.dev`) are excluded.
3. **Node & npm versions:** Target **Node 22 LTS** across CI (`.github/workflows/*.yml`, `node-version: '22'`), Vercel production (`"engines": { "node": "22.x" }` in `package.json`, since Vercel does **not** automatically read `.nvmrc` — also verify **Node.js Version = 22.x** in Vercel Project Settings), and `@types/node@^22.15.0`. To keep npm consistent with `"packageManager": "npm@11.16.0"`, CI workflows run `npm install -g npm@11.16.0` on Node 22; on Vercel, set `ENABLE_EXPERIMENTAL_COREPACK=1` in Environment Variables (or leave Vercel's Node 22 bundled npm `10.9.x`, which also satisfies `"engines.npm": ">=10.9.0"`).
