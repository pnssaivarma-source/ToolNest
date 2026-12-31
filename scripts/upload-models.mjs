import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CHECKSUMS_PATH = path.join(ROOT_DIR, 'src', 'utils', 'modelChecksums.json');

const SHA256_RE = /^[0-9a-f]{64}$/;

/** @typedef {{ id: string, upstreamUrl: string, objectKey: string, contentType: string, expectedSha256: string }} ModelUploadAsset */

export function loadTrustedModelChecksums() {
  return JSON.parse(readFileSync(CHECKSUMS_PATH, 'utf8'));
}

/**
 * Builds the list of versioned cloud model assets with their trusted SHA-256 checksums.
 * @param {{ assetVersion?: string, filter?: string }} [opts]
 * @returns {ModelUploadAsset[]}
 */
export function resolveModelUploadManifest(opts = {}) {
  const version = (opts.assetVersion || process.env.VITE_MODEL_ASSET_VERSION || '2026-12').trim();
  const filter = (opts.filter || 'all').trim().toLowerCase();
  const checksums = loadTrustedModelChecksums();

  /** @type {ModelUploadAsset[]} */
  const all = [
    {
      id: 'modnet',
      upstreamUrl: checksums.modnetUpstreamUrl,
      objectKey: `models/modnet/${version}/model_quantized.onnx`,
      contentType: 'application/octet-stream',
      expectedSha256: checksums.modnetQuantizedSha256,
    },
    ...Object.entries(checksums.tesseractBestIntSha256).map(([lang, digest]) => ({
      id: lang,
      upstreamUrl: `${checksums.tesseractBestIntBaseUrl}/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,
      objectKey: `ocr/tessdata/${version}/${lang}.traineddata.gz`,
      contentType: 'application/gzip',
      expectedSha256: digest,
    })),
  ];

  if (filter === 'all') return all;
  const filtered = all.filter((item) => item.id.toLowerCase() === filter);
  if (filtered.length === 0) {
    throw new Error(
      `Unknown --asset filter "${filter}". Expected "all", "modnet", or one of: ${Object.keys(checksums.tesseractBestIntSha256).join(', ')}.`,
    );
  }
  return filtered;
}

/**
 * Verifies a temporary file on disk against a trusted 64-character lowercase SHA-256 hex digest.
 * Rejects missing, malformed, or mismatched checksums before any upload happens.
 * @param {string} filePath
 * @param {string | undefined | null} expectedSha256
 * @param {string} label
 * @returns {Promise<string>}
 */
export async function verifyTempFileSha256(filePath, expectedSha256, label) {
  const expected = String(expectedSha256 || '').trim().toLowerCase();
  if (!SHA256_RE.test(expected)) {
    throw new Error(
      `Refusing upload for "${label}": trusted expected SHA-256 checksum is missing or invalid.`,
    );
  }
  const bytes = await readFile(filePath);
  if (bytes.byteLength === 0) {
    throw new Error(`Refusing upload for "${label}": downloaded temporary file is empty (0 bytes).`);
  }
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) {
    throw new Error(
      `Refusing upload for "${label}": SHA-256 mismatch (expected ${expected}, got ${actual}).`,
    );
  }
  return actual;
}

/**
 * Downloads assets into isolated temporary files, verifies SHA-256 checksums,
 * uploads verified files only, and always removes temporary files afterward.
 * Credentials are read strictly from process env by the AWS CLI and are never logged or passed via flags.
 *
 * @param {{
 *   assets: ModelUploadAsset[],
 *   bucket?: string,
 *   endpointUrl?: string,
 *   dryRun?: boolean,
 *   fetchFn?: typeof fetch,
 *   uploadFn?: (tempFilePath: string, asset: ModelUploadAsset, target: { bucket: string, endpointUrl: string }) => Promise<void> | void,
 *   tempParentDir?: string,
 * }} params
 */
export async function uploadVerifiedModels(params) {
  const {
    assets,
    bucket = (process.env.R2_BUCKET || '').trim(),
    endpointUrl = (process.env.R2_ENDPOINT || '').trim(),
    dryRun = false,
    fetchFn = fetch,
    tempParentDir = os.tmpdir(),
  } = params;

  if (!dryRun) {
    if (!bucket) {
      throw new Error('Missing R2_BUCKET environment variable (or pass --dry-run to test verification without uploading).');
    }
    if (!endpointUrl || !endpointUrl.startsWith('https://')) {
      throw new Error('Missing or invalid R2_ENDPOINT environment variable (expected https://<account-id>.r2.cloudflarestorage.com).');
    }
  }

  const uploadFn =
    params.uploadFn ??
    ((tempFilePath, asset, target) => {
      execFileSync(
        'aws',
        [
          's3',
          'cp',
          tempFilePath,
          `s3://${target.bucket}/${asset.objectKey}`,
          '--endpoint-url',
          target.endpointUrl,
          '--content-type',
          asset.contentType,
          '--cache-control',
          'public, max-age=31536000, immutable',
        ],
        { stdio: 'inherit', shell: false },
      );
    });

  await mkdir(tempParentDir, { recursive: true });
  const stagingDir = await mkdtemp(path.join(tempParentDir, 'toolspear-models-'));
  /** @type {Array<{ id: string, objectKey: string, sha256: string, bytes: number, uploaded: boolean }>} */
  const results = [];

  try {
    for (const asset of assets) {
      // Fail closed before even hitting the network if expected digest is missing/invalid.
      const expectedNormalized = String(asset.expectedSha256 || '').trim().toLowerCase();
      if (!SHA256_RE.test(expectedNormalized)) {
        throw new Error(
          `Refusing upload for "${asset.id}": trusted expected SHA-256 checksum is missing or invalid.`,
        );
      }

      const response = await fetchFn(asset.upstreamUrl);
      if (!response.ok) {
        throw new Error(`Download failed for "${asset.id}" (HTTP ${response.status}).`);
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      const safeLeaf = path.basename(asset.objectKey);
      const tempFilePath = path.join(stagingDir, `${asset.id}-${safeLeaf}`);
      await writeFile(tempFilePath, buffer);

      const verifiedHash = await verifyTempFileSha256(
        tempFilePath,
        expectedNormalized,
        asset.id,
      );

      if (!dryRun) {
        await uploadFn(tempFilePath, asset, { bucket, endpointUrl });
      }

      results.push({
        id: asset.id,
        objectKey: asset.objectKey,
        sha256: verifiedHash,
        bytes: buffer.byteLength,
        uploaded: !dryRun,
      });
    }
  } finally {
    await rm(stagingDir, { recursive: true, force: true });
  }

  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const versionArg = args.find((a) => a.startsWith('--version='))?.split('=')[1];
  const assetArg = args.find((a) => a.startsWith('--asset='))?.split('=')[1];

  const assets = resolveModelUploadManifest({ assetVersion: versionArg, filter: assetArg });
  uploadVerifiedModels({ assets, dryRun })
    .then((summary) => {
      for (const row of summary) {
        console.log(
          `[upload-models] ${row.id}: verified SHA-256 ${row.sha256.slice(0, 12)}... (${row.bytes} B) -> ${
            row.uploaded ? `uploaded ${row.objectKey}` : `dry-run skipped upload (${row.objectKey})`
          }`,
        );
      }
    })
    .catch((err) => {
      console.error('[upload-models] Aborted:', err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}
