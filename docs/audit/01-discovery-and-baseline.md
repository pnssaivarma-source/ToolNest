# Phase 1A — Project Discovery & Baseline Report

**Audit Date:** 2026-12-05  
**Scope:** Read-only discovery and baseline verification of `c:\Users\Sai\MUTI TOOL TASK` (no source files or dependencies modified).

---

## 1. Technology Stack & Versions

| Layer | Package / Tool | Declared (`package.json`) | Installed (`npm.cmd ls`) |
|---|---|---|---|
| Runtime | Node.js | — | `v24.18.0` |
| Package Manager | npm (`npm.cmd` required on PowerShell due to `.ps1` execution policy) | — | `11.16.0` |
| UI Framework | `react`, `react-dom` | `^19.1.0` | `19.3.1` |
| Language | `typescript` | `~5.8.3` | `5.8.3` |
| Bundler | `vite`, `@vitejs/plugin-react` | `^6.3.5` / `^4.4.1` | `6.4.6` / `4.7.0` |
| Icons | `lucide-react` | `^0.511.0` | `0.511.0` |
| PDF Engine | `pdf-lib` | `^1.17.1` | `1.17.1` |
| Unit / Component Testing | `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom` | `^3.1.3` / `^16.3.0` / `^6.6.3` / `^14.6.1` / `^26.1.0` | `3.2.7` / `16.3.3` / `6.9.1` / `14.6.14` / `26.1.0` |
| End-to-End Testing | `@playwright/test` | `^1.52.0` | `1.65.2` |
| Linting | `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` | `^9.25.1` / `^8.31.1` | `9.39.5` / `8.74.0` |

---

## 2. Repository Structure

```text
c:\Users\Sai\MUTI TOOL TASK\
├── index.html                        # Root HTML shell with generic metadata
├── package.json / package-lock.json  # Dependencies and npm scripts
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── vite.config.ts                    # Vite React bundler configuration
├── vitest.config.ts                  # Vitest jsdom configuration
├── eslint.config.js                  # ESLint 9 flat config
├── playwright.config.ts              # Desktop + Mobile Chromium E2E against vite preview
├── TOOL_TEST_REPORT.md               # Tool test verification log
├── public/favicon.svg
├── src/
│   ├── main.tsx / App.tsx / vite-env.d.ts
│   ├── styles/index.css              # CSS custom properties + light/dark themes
│   ├── components/                   # CopyButton.tsx, ErrorBanner.tsx, Layout.tsx
│   ├── utils/                        # clipboard.ts, download.ts, fileValidation.ts, numbers.ts (+ tests)
│   ├── test/setup.ts                 # Vitest + RTL setup and jsdom URL/matchMedia polyfills
│   └── tools/
│       ├── types.ts / registry.ts
│       ├── percentage-calculator/    # percentageLogic.ts, PercentageCalculator.tsx (+ tests)
│       ├── unit-converter/           # unitLogic.ts, UnitConverter.tsx (+ tests)
│       ├── json-csv/                 # jsonCsvLogic.ts, JsonCsvConverter.tsx (+ tests)
│       ├── image-converter/          # imageLogic.ts, ImageConverter.tsx (+ tests)
│       └── pdf-tools/                # pdfLogic.ts, PdfTool.tsx (+ tests)
└── tests/e2e/                        # 6 Playwright specs (platform + 5 tools)
```

---

## 3. Architecture & Infrastructure Findings

- **Routing:** Client-side URL hash routing (`#tool=<id>`) managed manually via `window.location.hash`, `window.history.pushState`, and a `hashchange` listener (`src/App.tsx:18-63`). No `react-router` or path-based routing is present.
- **State Management:** Component-local `useState` / `useRef` hooks in `App.tsx` and individual tool components; light/dark theme persisted in `localStorage` under `toolnest-theme` (`src/App.tsx:6-46`).
- **Styling System:** Pure CSS with custom properties (`--bg-page`, `--bg-surface`, `--accent`, etc.) and `[data-theme='dark']` overrides in `src/styles/index.css` (768 lines). No Tailwind or CSS modules.
- **Shared Components & Utilities:**
  - Components: `Layout` (`src/components/Layout.tsx`), `CopyButton` (`src/components/CopyButton.tsx`), `ErrorBanner` (`src/components/ErrorBanner.tsx`).
  - Utilities: `numbers.ts` (strict parsing, precision rounding, formatting), `fileValidation.ts` (`readBlobAsArrayBuffer`, PNG/JPEG/WebP/PDF magic-byte verification, size formatters), `download.ts` (`downloadBlob`, `downloadTextFile`), `clipboard.ts` (`copyToClipboard`).
  - Note: No shared `FileDropzone`, `ProgressBar`, `ErrorBoundary`, or Web Worker wrapper exists yet; dropzones and progress bars are duplicated inside `ImageConverter.tsx` and `PdfTool.tsx`.
- **Backend:** None. All 5 existing tools run 100% client-side in the browser.
- **Deployment Target:** None configured. `npm.cmd run build` outputs static assets to `dist/`.
- **CI & Version Control:** No CI pipeline (`.github/workflows/` absent). No project-level `.git` directory exists inside `c:\Users\Sai\MUTI TOOL TASK`; `git status` resolves upward to the parent folder `C:\Users\Sai\.git`.

---

## 4. Baseline Command Results (Real Observed Output)

| Check | Command | Exit Code | Real Result |
|---|---|---|---|
| Install integrity | `npm.cmd ci --dry-run` | `0` | `up to date in 4s` (`package-lock.json` in sync; 1 `esbuild` script allow warning, 0 errors) |
| Lint | `npm.cmd run lint` | `0` | `eslint .` passed with 0 errors and 0 warnings |
| Typecheck | `npm.cmd run typecheck` | `0` | `tsc -b --noEmit` passed with 0 errors |
| Unit & Component Tests | `npm.cmd run test` | `0` | `Test Files 12 passed (12)`, `Tests 43 passed (43)` in Vitest `3.2.7` (`jsdom`) |
| Production Build | `npm.cmd run build` | `0` | `✓ 1829 modules transformed`, `dist/index.html` (`0.68 kB`), `index-C0TsBRZX.css` (`11.62 kB`), `index-CgObinfh.js` (`276.72 kB`), `PdfTool-D49BQe1o.js` (`443.08 kB`) |
| End-to-End Tests | `npm.cmd run test:e2e` | `0` | `12 passed (15.3s)` across `chromium-desktop` (`1280x800`) and `chromium-mobile` (`Pixel 5`); Firefox and WebKit are not configured in `playwright.config.ts` |
