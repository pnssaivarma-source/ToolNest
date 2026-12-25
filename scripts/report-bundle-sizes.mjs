import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '..', 'dist', 'assets');

/** @param {number} bytes */
function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} kB`;
}

/**
 * @typedef {{ name: string, bytes: number }} AssetEntry
 */
export async function collectAssetSummary() {
  const entries = await readdir(ASSETS_DIR, { withFileTypes: true });
  /** @type {AssetEntry[]} */
  const jsFiles = [];
  /** @type {AssetEntry[]} */
  const cssFiles = [];
  /** @type {AssetEntry[]} */
  const wasmAndWorkerFiles = [];
  /** @type {AssetEntry[]} */
  const fontFiles = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const full = path.join(ASSETS_DIR, entry.name);
    const info = await stat(full);
    const item = { name: entry.name, bytes: info.size };

    if (entry.name.endsWith('.ttf') || entry.name.endsWith('.woff2')) {
      fontFiles.push(item);
    } else if (entry.name.endsWith('.wasm') || entry.name.includes('worker') || entry.name.includes('ort-wasm') || entry.name.includes('tesseract-core')) {
      wasmAndWorkerFiles.push(item);
    } else if (entry.name.endsWith('.css')) {
      cssFiles.push(item);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      jsFiles.push(item);
    }
  }

  jsFiles.sort((a, b) => b.bytes - a.bytes);
  wasmAndWorkerFiles.sort((a, b) => b.bytes - a.bytes);
  fontFiles.sort((a, b) => b.bytes - a.bytes);

  return { jsFiles, cssFiles, wasmAndWorkerFiles, fontFiles };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  collectAssetSummary()
    .then(({ jsFiles, cssFiles, wasmAndWorkerFiles, fontFiles }) => {
      console.log('\n[bundle-report] Entry & Top JS Chunks:');
      for (const f of jsFiles.slice(0, 15)) {
        console.log(`  - ${f.name.padEnd(42)} ${formatKb(f.bytes)}`);
      }
      console.log(`[bundle-report] CSS (${cssFiles.length}):`);
      for (const f of cssFiles) {
        console.log(`  - ${f.name.padEnd(42)} ${formatKb(f.bytes)}`);
      }
      console.log(`[bundle-report] Lazy WASM/Workers (${wasmAndWorkerFiles.length}):`);
      for (const f of wasmAndWorkerFiles) {
        console.log(`  - ${f.name.padEnd(42)} ${formatKb(f.bytes)}`);
      }
      console.log(`[bundle-report] Lazy Unicode Fonts (${fontFiles.length}):`);
      for (const f of fontFiles) {
        console.log(`  - ${f.name.padEnd(42)} ${formatKb(f.bytes)}`);
      }
    })
    .catch((err) => {
      console.error('[bundle-report] Unable to inspect dist/assets:', err);
      process.exit(1);
    });
}
