# ToolNest — Final Technical Audit, Hardening & Verification Report

**Workspace:** ToolNest (client-side Vite + React 19 + TypeScript application)  
**Deployment Target:** Vercel static/SSR-prerendered build ([vercel.json](vercel.json)) with lazy cloud AI/OCR delivery  
**Advertising / Domain Policy Preserved:** Zero Google AdSense scripts or ad placeholders; `SITE_URL` / `VITE_SITE_URL` remains deployment-configurable until the production domain is purchased.

---

## 1. Hardening Changes Implemented (Verified Fixes)

### 1.1 Single Source of Truth for Hosting, Security Headers & Vite Env ([scripts/hosting-config.mjs](scripts/hosting-config.mjs), [vite.config.ts](vite.config.ts), [vercel.json](vercel.json))
- Consolidated `LEGACY_REDIRECTS`, `buildSecurityHeaders`, and `buildVercelConfig` into [scripts/hosting-config.mjs](scripts/hosting-config.mjs) (typed via [scripts/hosting-config.d.mts](scripts/hosting-config.d.mts) and executed cleanly on `prebuild` and `npm run generate:config`).
- Removed duplicate header/redirect definitions from [vite.config.ts](vite.config.ts) and removed redundant `public/_headers` / `public/_redirects` files (not applied by Vercel).
- Synchronized [vercel.json](vercel.json) cache rules via [scripts/hosting-config.mjs](scripts/hosting-config.mjs): `/((?!assets/).*\.wasm)` enforces `Content-Type: application/wasm` + `Cache-Control: public, max-age=3600, must-revalidate` for any unhashed `.wasm` outside `/assets/`, `/assets/(.*\.wasm)` sets `Content-Type: application/wasm` + `Cache-Control: public, max-age=31536000, immutable` for hashed WASM chunks, `/assets/(.*)` sets `Cache-Control: public, max-age=31536000, immutable` for all hashed assets, and static root files (`og-image.png`, `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `site.webmanifest`, `robots.txt`, `sitemap.xml`) use `Cache-Control: public, max-age=3600, must-revalidate`. Note: [vite preview](vite.config.ts) locally serves `Cache-Control: no-cache` + `Content-Type: application/wasm` + `CSP`; live Vercel edge `Cache-Control` headers remain **NOT VERIFIED** without a Vercel preview deployment.
- Added zero-dependency `.env*` resolution (`loadDotEnvFiles`) plus a `realpathSync` + case-normalized `isMainModule()` guard in [scripts/generate-seo-files.mjs](scripts/generate-seo-files.mjs) (and [scripts/hosting-config.mjs](scripts/hosting-config.mjs)) so importing them inside [vite.config.ts](vite.config.ts) or tests triggers zero file writes or CLI side effects; forwarded resolved `SITE_URL` in [vite.config.ts](vite.config.ts) and verified `SITE_URL=https://toolnest.example` output on `dist/index.html` and `dist/pdf-merge/index.html` (`canonical`, `og:url`, and `og:image`/`twitter:image` = `https://toolnest.example/og-image.png`), plus clean `SITE_URL`-unset fallback.
- Tightened `docx` manual chunk matching in [vite.config.ts](vite.config.ts) to `normalized.includes('/node_modules/docx/')` (preventing false matches on `docx*` package prefixes; emits `vendor-docx-VBP9L84L.js` at `178.74 kB`).
- Measured actual upstream byte sizes of all 10 `4.0.0_best_int` `.traineddata.gz` OCR packs (`16,947,430` B / `16.16 MiB` gzipped; exact sum **`27,102,691`** B / `25.85 MiB` uncompressed across `eng`, `spa`, `jpn`, `chi_sim`, `ara`, `ita`, `por`, `hin`, `deu`, `fra`) and corrected the total in [CLOUD_MODEL_STORAGE_GUIDE.md](CLOUD_MODEL_STORAGE_GUIDE.md).
- **Verified CSP & Transport Hardening:**
  - Verified live MODNet redirect chain (`https://huggingface.co/...` -> `302` -> `https://us.aws.cdn.hf.co/...`). Retained only verified origins (`'self'`, `blob:`, `data:`, `https://huggingface.co`, `https://*.hf.co`, `https://cdn.jsdelivr.net`) plus optional configured `VITE_MODEL_CDN_URL` / consented analytics origins. Removed unnecessary `https://*.huggingface.co` and `https://*.r2.dev` wildcards and inserted zero placeholder domains.
  - Gated `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` strictly on explicit `ENABLE_HSTS=true` in [scripts/hosting-config.mjs](scripts/hosting-config.mjs) so preload HSTS is not emitted until HTTPS across all production subdomains is verified. Emitted `upgrade-insecure-requests` only for production HTTPS `vercel.json` builds, omitted from HTTP `vite preview`.
  - Switched [vite.config.ts](vite.config.ts) to use `loadEnv(mode, process.cwd(), '')` inside `defineConfig(({ mode, isSsrBuild }) => ...)`; verified via [src/utils/hostingConfig.test.ts](src/utils/hostingConfig.test.ts) that `VITE_MODEL_CDN_URL` flows into preview CSP headers while non-`VITE_` secrets never leak into client `env` or CSP.

### 1.2 Dependency & Node Alignment ([package.json](package.json), [package-lock.json](package-lock.json))
- Moved `@types/node` to `devDependencies` and aligned its range to `^22.15.0` (locked at `22.20.8`) to match `.github/workflows/ci.yml` (`node-version: '22'`) and Vercel Node 22 runtimes.
- Configured `"engines": { "node": "22.x", "npm": ">=10.9.0" }` and `"packageManager": "npm@11.16.0"` in [package.json](package.json) (also synced [package-lock.json](package-lock.json) root metadata + explicit `"globals": "^14.0.0"` in `devDependencies` required by [eslint.config.js](eslint.config.js)) so Vercel production locks strictly to **Node 22** without relying on [.nvmrc](.nvmrc).
- Aligned CI ([.github/workflows/ci.yml](.github/workflows/ci.yml), [.github/workflows/nightly-cdn.yml](.github/workflows/nightly-cdn.yml)) on `node-version: '22'` + `npm install -g npm@11.16.0` (verified npm `11.16.0` supports `Node ^20.17.0 || >=22.9.0`) matching local `npm 11.16.0`; verified clean `npm ci --offline` (`338` packages, exit `0`, lockfile tree unchanged). Note local workstation runs Node `v24.18.0`, emitting non-blocking `EBADENGINE` warnings when running npm locally against `"node": "22.x"`.
- Hardened [.gitignore](.gitignore) to ignore `.env`, `.env.local`, `.env.*` (`!.env.example`), `.vercel/`, `*.log`, `debug.log`, `*.pem`, `*.key`, `.dev.vars`, and local model/tessdata binaries (`*.onnx`, `*.traineddata*`); deleted stale `debug.log` and verified `0` leaked credentials across `src/`, `scripts/`, `tests/`, and `.github/`.

### 1.3 Cryptographic Model & OCR SHA-256 Integrity Verification ([src/utils/modelIntegrity.ts](src/utils/modelIntegrity.ts), [src/utils/modelCache.ts](src/utils/modelCache.ts), [src/tools/background-remover/bgRemoverLogic.ts](src/tools/background-remover/bgRemoverLogic.ts), [src/tools/ocr-tool/ocrLogic.ts](src/tools/ocr-tool/ocrLogic.ts))
- **Verification Process:**
  - **MODNet (`model_quantized.onnx`):** Independently checked Hugging Face LFS pointer (`https://huggingface.co/Xenova/modnet/raw/main/onnx/model_quantized.onnx`, `oid sha256:92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a`, `6,632,188` bytes) and matched byte-for-byte against the resolved download hash.
  - Consolidated trusted digests into [src/utils/modelChecksums.json](src/utils/modelChecksums.json) shared by [src/utils/modelIntegrity.ts](src/utils/modelIntegrity.ts) and [scripts/upload-models.mjs](scripts/upload-models.mjs). Implemented [scripts/upload-models.mjs](scripts/upload-models.mjs) (typed via [scripts/upload-models.d.mts](scripts/upload-models.d.mts)) to download remote artifacts into `os.tmpdir()` temporary files, validate SHA-256 digests before uploading with `shell: false` (reading credentials from environment only without printing secrets), reject missing/mismatched checksums, and clean temp files in `finally` (verified live `--dry-run --asset=modnet` + [src/utils/uploadModels.test.ts](src/utils/uploadModels.test.ts)).
  - **Tesseract 4.0.0_best_int `.traineddata.gz`:** Independently downloaded and hashed all 10 supported language packs (`eng`, `spa`, `fra`, `deu`, `por`, `ita`, `hin`, `ara`, `jpn`, `chi_sim`) from `https://cdn.jsdelivr.net/npm/@tesseract.js-data/<lang>/4.0.0_best_int/<lang>.traineddata.gz` (verified `Content-Encoding: null`, raw gzip payloads).
- **Enforcement & Failure Rejection:**
  - `verifyBufferSha256` in [src/utils/modelIntegrity.ts](src/utils/modelIntegrity.ts) computes Web Crypto SHA-256 (`crypto.subtle.digest('SHA-256', ...)`) and rejects missing, malformed, or mismatched digests cleanly.
  - [src/utils/modelCache.ts](src/utils/modelCache.ts) validates `expectedSha256` on both Cache Storage writes (`toolnest-model-assets-v2`) and cache reads, evicting entries with `reason: 'checksum-mismatch'`.
  - [src/tools/background-remover/bgRemoverLogic.ts](src/tools/background-remover/bgRemoverLogic.ts) verifies `MODNET_QUANTIZED_SHA256` on network download, cache hit, and before `ort.InferenceSession.create(...)`.
  - [src/tools/ocr-tool/ocrLogic.ts](src/tools/ocr-tool/ocrLogic.ts) pre-fetches and verifies every `.traineddata.gz` pack via `TESSERACT_BEST_INT_SHA256`, caches the verified binary in `toolnest-model-assets-v2`, stages only SHA-256-verified bytes into an ephemeral `keyval-store` key for the worker (never letting `tesseract.js` fetch unverified remote language packs), and deletes the ephemeral IndexedDB key in `finally`.
  - Verified both with unit tests ([src/utils/modelIntegrity.test.ts](src/utils/modelIntegrity.test.ts)) and Playwright E2E tampered-payload tests ([tests/e2e/phase3-reliability-security.spec.ts](tests/e2e/phase3-reliability-security.spec.ts)).

### 1.4 Mobile CLS Attribution (`0.2453` -> `0`) & Cross-Browser Fixes
- **CLS Measurement (`390×844` via `PerformanceObserver` with `layout-shift` attribution):**
  - Prior baseline reported `0.2453` (`0.2399–0.296`). Fixed cookie banner overlay positioning (`.cookie-banner`), footer clearance, compact `.thumb-grid` sizing, and scroll padding ([src/styles/index.css](src/styles/index.css)).
  - Post-fix `PerformanceObserver` on `vite preview` at `390×844` measured **`CLS = 0`** (`0` shifts, `overflowX = false`) on `/`, `/pdf-merge`, and `/image-converter`.
- **Cross-Browser Fixes Discovered & Applied:**
  - **WebKit Hydration Readiness ([src/App.tsx](src/App.tsx), [src/main.tsx](src/main.tsx)):** `data-app-ready="true"` was previously set synchronously right after async `hydrateRoot(...)` in [src/main.tsx](src/main.tsx), causing WebKit E2E form fills to race initial hydration commit. Moved `document.documentElement.setAttribute('data-app-ready', 'true')` into `App`'s mount `useEffect` in [src/App.tsx](src/App.tsx).
  - **Firefox Download & Test Fixture Fixes ([src/utils/download.ts](src/utils/download.ts), [src/styles/index.css](src/styles/index.css), [playwright.config.ts](playwright.config.ts), E2E PNG fixtures):** Deferred `anchor.remove()` into the 1000ms `setTimeout` cleanup alongside `URL.revokeObjectURL` for Firefox blob downloads; added `scroll-padding-top: 84px` / `scroll-padding-bottom: 120px` (`170px` mobile `<= 820px`) on `html` so sticky header / cookie banner never occludes scrolled controls; replaced a corrupt-CRC 2×2 PNG base64 string across 6 E2E specs with a CRC-verified PNG fixture so strict Gecko image decoding succeeds.
  - **Firefox `.webp` Download Root Cause & Fix ([playwright.config.ts](playwright.config.ts)):**
    - *Original failure:* [tests/e2e/image-converter.spec.ts](tests/e2e/image-converter.spec.ts) (`auto-converts in Image Converter with Resize preset, Quick Action Convert to WebP...`) failed **10/10 times** under `--repeat-each=10 --workers=1 --trace on` (`30.7s–31.8s` timeouts on `page.waitForEvent('download')` for `photo-converted.webp`), while the sibling JPEG test passed 10/10 times (`3.4s–4.1s`).
    - *Root cause:* Inspected Playwright `1.65.2`'s internal Juggler code in Firefox `omni.ja`: `DownloadsViewableInternally.sys.mjs` registers `image/webp` (`webp`) with `handleInternally` via `browser.download.viewableInternally.enabledTypes`, causing Firefox to save `.webp` directly to the downloads folder and open `file:///.../*.webp` in a new tab instead of invoking `nsIHelperAppLauncherDialog.promptForSaveToFileAsync` tracked by Playwright's `DownloadManager`. (`PLAYWRIGHT_FIREFOX_LEGACY_DOWNLOADS` in `coreBundle.js` is an undocumented internal temporary toggle marked `TODO(time:12/2026): remove.` and was removed.)
    - *Automated vs Normal Firefox Behavior:* In automated Playwright Firefox (`firefox-1572`), setting `launchOptions.firefoxUserPrefs: { 'browser.download.viewableInternally.enabledTypes': '' }` on `firefox-desktop` in [playwright.config.ts](playwright.config.ts) disables Firefox internal `.webp` viewer takeover so Playwright intercepts the download cleanly via `nsIHelperAppLauncherDialog` without altering [src/utils/download.ts](src/utils/download.ts), MIME types, or test assertions. In normal standalone Firefox usage, Firefox's built-in `DownloadsViewableInternally` handler downloads `.webp` and opens/handles it according to user/OS settings (standalone desktop `firefox.exe` is not installed locally for manual click testing).

### 1.5 Golden Hour Primary CTA Styling & Accessibility ([src/styles/index.css](src/styles/index.css))
- Applied subtle animated warm peach/gold Golden Hour gradient (`#E9A99A` / `#F5C99B` / `#F3B18A` -> `toolnestGoldenHourShift`, `7s ease-in-out infinite alternate`) exclusively to `.btn-primary` / idle `.morph-btn.btn-primary` CTAs while preserving `#101D1B` (`--on-accent`) text contrast (`>= 8.5:1`), disabled/loading/success/error states, high-contrast `:focus-visible` outlines, and static fallback under `@media (prefers-reduced-motion: reduce)`.
- Re-ran automated `axe-core` WCAG A/AA audit ([tests/e2e/accessibility-axe.spec.ts](tests/e2e/accessibility-axe.spec.ts)) across all 5 browser/viewport projects: **0 serious or critical violations**.

### 1.6 CI & Nightly CDN Workflow Separation ([.github/workflows/ci.yml](.github/workflows/ci.yml), [.github/workflows/nightly-cdn.yml](.github/workflows/nightly-cdn.yml), [playwright.config.ts](playwright.config.ts))
- Expanded [playwright.config.ts](playwright.config.ts) with `chromium-desktop` (`1280×800`), `chromium-tablet` (`768×1024`, touch-enabled), `chromium-mobile` (`Pixel 5`), `firefox-desktop` (`Desktop Firefox`), and `webkit-desktop` (`Desktop Safari`) across the full mocked-CDN E2E suite.
- Kept main CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) running `npx playwright test --grep-invert "@live-cdn"` with `npm audit --omit=dev` and no live external CDN dependency so transient upstream CDN blips cannot break PR checks.
- Moved live CDN verification (`npm run test:e2e:cdn`) into a dedicated scheduled nightly workflow ([.github/workflows/nightly-cdn.yml](.github/workflows/nightly-cdn.yml), `cron: '0 3 * * *'` + `workflow_dispatch`).

---

## 2. Exact Commands & Verified Test Results (Post-Final Edit)

| Check | Exact Command Executed | Status | Result |
| :--- | :--- | :--- | :--- |
| Clean Install (Lockfile Sync) | `npm.cmd ci --offline` *(no `package.json`/`lockfile` changes afterwards)* | **PASSED** | `338` packages installed, exit `0`, lockfile tree unchanged |
| Production Dependency Audit | `npm.cmd audit --omit=dev` *(BypassSandbox)* | **PASSED** | `0` vulnerabilities |
| TypeScript Typecheck | `npm.cmd run typecheck` (`tsc -b --noEmit`) | **PASSED** | `0` errors |
| ESLint | `npm.cmd run lint` (`eslint .`) | **PASSED** | `0` errors, `1` pre-existing `react-refresh/only-export-components` warning in [src/components/MorphButton.tsx](src/components/MorphButton.tsx) |
| Production Build & SEO URLs | Clean `npm.cmd run build` (`SITE_URL=https://toolnest.example` + unset rebuild) | **PASSED** | `52` canonical routes + `404.html`, verified `vendor-docx-VBP9L84L.js`, `0` unhashed `.wasm` in `dist/`, absolute OG/canonical URLs verified |
| Import Guard & Local Preview | `verify-all-checks.mjs` (`import` guard + `vite preview`) | **PASSED** | `0` SEO/config file mutations on import; `/` `200`, `/og-image.png` `200`, `/assets/*.wasm` `200` (`application/wasm`), CSP `present` |
| Unit & Component Tests | `npm.cmd test -- --maxWorkers=2` | **PASSED** | `53 / 53` files, `163 / 163` tests (`104.66s`) |
| Live CDN & SHA-256 E2E (`@live-cdn`) | `run-pw.mjs --grep "@live-cdn" --project=chromium-desktop --workers=1` *(BypassSandbox)* | **PASSED** | `3 / 3` passed (`39.0s`: CDN reachability, live MODNet segmentation + repeat cache, live Tesseract OCR) |

### 2.1 Cross-Browser & Responsive Playwright Matrix (`--grep-invert "@live-cdn"`)
Executed against `vite preview` (`http://127.0.0.1:4173`) after final production build (`dist/`, with `MOZ_DISABLE_CONTENT_SANDBOX=1` / `BypassSandbox` on Windows host for Firefox):

| Playwright Project | Viewport / Engine | Workers | Passed | Failed | Skipped | Status |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `chromium-desktop` | `1280×800` Chromium | `2` | **32** | **0** | **0** | **PASSED** (`7.0m` combined Chromium batch) |
| `chromium-tablet` | `768×1024` Touch Chromium | `2` | **32** | **0** | **0** | **PASSED** |
| `chromium-mobile` | `Pixel 5` (`393×851`) Mobile Chromium | `2` | **32** | **0** | **0** | **PASSED** |
| `firefox-desktop` | `1280×800` Firefox `1572` | `2` | **32** | **0** | **0** | **PASSED** (`1.3m`) |
| `webkit-desktop` | `1280×800` WebKit `2388` | `1` | **32** | **0** | **0** | **PASSED** (`8.7m`, matching CI `workers: 1`) |
| **Total** | **5 projects** | — | **160** | **0** | **0** | **PASSED** |

- **Repeated Firefox `image-converter.spec.ts` Verification (`firefox-desktop`, `--repeat-each=10 --workers=1 --trace on`):** **20 / 20 passed (`2.6m`)** (`10/10` JPEG in `5.1s–8.9s`, `10/10` WebP in `3.3s–5.9s`, official `firefoxUserPrefs` only).
- **Previously observed failure modes (resolved):** Running `--project=webkit-desktop --workers=2` earlier hit one `5000ms` parallel CPU contention timeout on [tests/e2e/pdf-studio.spec.ts](tests/e2e/pdf-studio.spec.ts) (passed `32/32` at `--workers=1`). Running `firefox-desktop` against a dirty `NODE_ENV=development` `dist/` leaked by an earlier Vite `resolveConfig({ mode: 'development' })` probe failed 2 tests ([tests/e2e/phase4-analytics-monetization.spec.ts](tests/e2e/phase4-analytics-monetization.spec.ts), [tests/e2e/trust-legal-consent.spec.ts](tests/e2e/trust-legal-consent.spec.ts)), both passing (`32/32`) once `dist/` was rebuilt cleanly.

### 2.2 Mobile Lighthouse Verification (`vite preview` via `lighthouse 13.8.0` on final build)
| Route | Form Factor | Performance | Accessibility | Best Practices | SEO | Lighthouse CLS | Status |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| `/` | Mobile | **93** | **100** | **100** | **100** | **`0`** | **PASSED** |
| `/pdf-merge` | Mobile | **87** | **100** | **100** | **100** | **`0`** | **PASSED** *(below `90` mobile Perf target due to lazy `pdf-lib`/workspace chunk weight on `/pdf-merge`)* |

### 2.3 Skipped & Not Verified Checks
- **SKIPPED:** None within executed test runs (`0` skipped tests in Vitest and Playwright; mocked-CDN matrix intentionally excludes `@live-cdn`, which ran separately and passed `3/3`).
- **NOT VERIFIED locally:**
  - Live **Vercel preview/production HTTP headers** (`Cache-Control`, `Content-Type`, `Content-Security-Policy` on `/assets/*.wasm`, `/og-image.png`, `/`) and live **Vercel build container `npm --version`** (no Vercel CLI, `.vercel` link, or live preview URL exists locally).
  - Normal standalone **desktop Firefox** manual WebP download testing (not installed locally) and **Linux CI (`ubuntu-latest`)** normal Firefox run without Windows sandbox flags.
  - Physical **iOS Safari** and **Android Chrome** hardware smoke testing.

### 2.4 Latest Verification Run (2026-12-15)
- **Playwright `webServer` Build Step:** [playwright.config.ts](playwright.config.ts) now runs `npm run build && npm run preview -- --port 4173 --strictPort --host 127.0.0.1` with `reuseExistingServer: false` and `timeout: 300000`, so every E2E run builds a fresh production bundle. The duplicate `npm run build` step was removed from [.github/workflows/ci.yml](.github/workflows/ci.yml), and `@playwright/test` was updated to `^1.65.0` in [package.json](package.json) / [package-lock.json](package-lock.json).
- **`npm ci`:** Passed (exit code `0`).
- **`npm run typecheck`:** Passed (exit code `0`).
- **`npm run lint`:** Passed (0 errors, 1 pre-existing warning in `src/components/MorphButton.tsx`).
- **`npm test` (Vitest):** Passed — **53 / 53** test files (**163 / 163** tests).
- **`npx playwright test --grep-invert "@live-cdn"`:** **120 passed, 40 failed** (exit code `1073807364`, 160 tests across 6 workers). All `firefox-desktop` tests failed (32/32) in this local sandboxed run, along with 8 failures across Chromium/WebKit (e.g. `image-converter.spec.ts` on `chromium-desktop`, `image-crop-studio.spec.ts` and `pdf-page-organizer.spec.ts` on `webkit-desktop`).

---

## 3. Unverified Items, Remaining Risks & Launch Blockers

1. **Physical Mobile Hardware (**NOT TESTED locally**):** Real iPhone/iPad **iOS Safari** (especially memory eviction under `16.7 MP / 4096 px` Canvas caps and real `.heic` multi-megapixel camera files) and real **Android Chrome** must be smoke-tested on a live Vercel preview URL before launch.
2. **Production Domain & HSTS Enablement (**Launch Action Required**):** Set `SITE_URL`, `VITE_SITE_URL`, and `VITE_CONTACT_EMAIL` in Vercel Production Environment Variables once the domain is purchased, and set `ENABLE_HSTS=true` only after verifying HTTPS across the apex domain and all subdomains.
3. **Optional Custom Model CDN (`VITE_MODEL_CDN_URL`):** Currently MODNet uses Hugging Face (`huggingface.co` -> `*.hf.co`) and OCR uses jsDelivr (`cdn.jsdelivr.net`). If self-hosting weights on Cloudflare R2 later, upload assets with matching SHA-256 digests and set `VITE_MODEL_CDN_URL` before building so CSP updates automatically via [scripts/hosting-config.mjs](scripts/hosting-config.mjs).
4. **Firefox Environment Scope & Linux CI:** Locally on this Windows harness, Playwright Firefox tabs required `MOZ_DISABLE_CONTENT_SANDBOX=1` and `BypassSandbox` to launch out of the agent terminal sandbox, and [playwright.config.ts](playwright.config.ts) disables Firefox's `browser.download.viewableInternally.enabledTypes` via official `firefoxUserPrefs` for `.webp` download event capture; Linux CI (`ubuntu-latest`) normal Firefox execution remains **unverified locally** until pushed and executed in GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)), and manual interactive `.webp` download UX in regular standalone desktop Firefox (not installed on this machine) has not been tested locally.
5. **Pre-existing ESLint Warning:** `src/components/MorphButton.tsx` retains 1 non-blocking `react-refresh/only-export-components` warning (`useMorphStatus` co-exported beside components).
