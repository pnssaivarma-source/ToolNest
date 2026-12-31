import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  resolveModelUploadManifest,
  uploadVerifiedModels,
  verifyTempFileSha256,
} from '../../scripts/upload-models.mjs';

describe('secure model upload script', () => {
  it('downloads to temporary file, verifies SHA-256, uploads verified file, and removes temp files', async () => {
    const sampleBytes = Buffer.from('verified-model-payload-bytes', 'utf8');
    const expectedHash = createHash('sha256').update(sampleBytes).digest('hex');

    const seenTempFiles: string[] = [];
    const uploadedTargets: Array<{ key: string; existsDuringUpload: boolean }> = [];
    const customTmp = path.join(os.tmpdir(), 'toolspear-upload-test-parent');

    const results = await uploadVerifiedModels({
      assets: [
        {
          id: 'modnet',
          upstreamUrl: 'https://example.invalid/modnet.onnx',
          objectKey: 'models/modnet/2026-12/model_quantized.onnx',
          contentType: 'application/octet-stream',
          expectedSha256: expectedHash,
        },
      ],
      bucket: 'toolspear-models',
      endpointUrl: 'https://account.r2.cloudflarestorage.com',
      tempParentDir: customTmp,
      fetchFn: vi.fn(async () => new Response(sampleBytes, { status: 200 })),
      uploadFn: (tempFilePath, asset) => {
        seenTempFiles.push(tempFilePath);
        uploadedTargets.push({
          key: asset.objectKey,
          existsDuringUpload: existsSync(tempFilePath),
        });
      },
    });

    expect(results).toHaveLength(1);
    expect(results[0].uploaded).toBe(true);
    expect(results[0].sha256).toBe(expectedHash);
    expect(uploadedTargets).toEqual([
      {
        key: 'models/modnet/2026-12/model_quantized.onnx',
        existsDuringUpload: true,
      },
    ]);
    // Temporary staging file & folder must be cleaned up automatically after upload
    for (const f of seenTempFiles) {
      expect(existsSync(f)).toBe(false);
    }
    const leftovers = readdirSync(customTmp).filter((name) => name.startsWith('toolspear-models-'));
    expect(leftovers).toEqual([]);
  });

  it('rejects mismatched or missing checksums BEFORE calling uploader and cleans up temp files', async () => {
    const tamperedBytes = Buffer.from('corrupted-or-tampered-model', 'utf8');
    const uploadSpy = vi.fn();
    const customTmp = path.join(os.tmpdir(), 'toolspear-upload-test-parent');

    await expect(
      uploadVerifiedModels({
        assets: [
          {
            id: 'eng',
            upstreamUrl: 'https://example.invalid/eng.traineddata.gz',
            objectKey: 'ocr/tessdata/2026-12/eng.traineddata.gz',
            contentType: 'application/gzip',
            expectedSha256: 'a'.repeat(64),
          },
        ],
        bucket: 'toolspear-models',
        endpointUrl: 'https://account.r2.cloudflarestorage.com',
        tempParentDir: customTmp,
        fetchFn: vi.fn(async () => new Response(tamperedBytes, { status: 200 })),
        uploadFn: uploadSpy,
      }),
    ).rejects.toThrow(/SHA-256 mismatch/);

    await expect(
      uploadVerifiedModels({
        assets: [
          {
            id: 'eng',
            upstreamUrl: 'https://example.invalid/eng.traineddata.gz',
            objectKey: 'ocr/tessdata/2026-12/eng.traineddata.gz',
            contentType: 'application/gzip',
            expectedSha256: '',
          },
        ],
        bucket: 'toolspear-models',
        endpointUrl: 'https://account.r2.cloudflarestorage.com',
        fetchFn: vi.fn(),
        uploadFn: uploadSpy,
      }),
    ).rejects.toThrow(/expected SHA-256 checksum is missing or invalid/i);

    await expect(verifyTempFileSha256('/nonexistent', 'invalid', 'test')).rejects.toThrow(
      /missing or invalid/i,
    );

    expect(uploadSpy).not.toHaveBeenCalled();
    const leftovers = readdirSync(customTmp).filter((name) => name.startsWith('toolspear-models-'));
    expect(leftovers).toEqual([]);
  });

  it('resolves all 11 trusted assets from modelChecksums.json with valid 64-hex digests', () => {
    const manifest = resolveModelUploadManifest({ assetVersion: '2026-12' });
    expect(manifest).toHaveLength(11);
    for (const item of manifest) {
      expect(item.expectedSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
