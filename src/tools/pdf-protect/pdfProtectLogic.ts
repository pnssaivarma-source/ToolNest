import {
  hasPdfMagicHeader,
  MAX_PDF_FILE_BYTES,
  readBlobAsArrayBuffer,
  stripFileExtension,
} from '../../utils/fileValidation';

export type PdfProtectionStatus = 'unprotected' | 'encrypted';

export interface InspectedPdf {
  file: File;
  bytes: Uint8Array;
  status: PdfProtectionStatus;
  pageCount: number | null;
}

export type ProtectMode = 'protect' | 'unlock';

export interface ProtectPdfOptions {
  allowPrint: boolean;
  allowExtract: boolean;
}

interface QpdfRuntimeFs {
  writeFile: (path: string, data: Uint8Array) => void;
  readFile: (path: string) => Uint8Array;
  unlink: (path: string) => void;
}

interface QpdfRuntimeInstance {
  callMain: (args: string[]) => number;
  FS: QpdfRuntimeFs;
}

export async function inspectPdfProtection(
  file: File,
): Promise<{ ok: true; pdf: InspectedPdf } | { ok: false; error: string }> {
  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty (0 bytes).` };
  }

  if (file.size > MAX_PDF_FILE_BYTES) {
    return {
      ok: false,
      error: `"${file.name}" exceeds the 50 MB PDF processing limit.`,
    };
  }

  let hasHeader = false;
  try {
    hasHeader = await hasPdfMagicHeader(file);
  } catch {
    return { ok: false, error: `Unable to read "${file.name}".` };
  }

  if (!hasHeader) {
    return {
      ok: false,
      error: `"${file.name}" is not a valid PDF file (missing %PDF- signature).`,
    };
  }

  const buffer = await readBlobAsArrayBuffer(file);
  const bytes = new Uint8Array(buffer);

  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const pageCount = doc.getPageCount();
    if (pageCount <= 0) {
      return { ok: false, error: `"${file.name}" contains no pages.` };
    }
    return {
      ok: true,
      pdf: {
        file,
        bytes,
        status: 'unprotected',
        pageCount,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('encrypt')) {
      return {
        ok: true,
        pdf: {
          file,
          bytes,
          status: 'encrypted',
          pageCount: null,
        },
      };
    }
    return {
      ok: false,
      error: `"${file.name}" appears to be corrupted or uses an unsupported PDF structure.`,
    };
  }
}

export function validateProtectPasswords(
  password: string,
  confirmPassword: string,
): { ok: true } | { ok: false; error: string } {
  if (password.length === 0) {
    return { ok: false, error: 'Please enter a password to protect the PDF.' };
  }
  if (password.length < 4) {
    return {
      ok: false,
      error: 'Password must be at least 4 characters long.',
    };
  }
  if (password !== confirmPassword) {
    return {
      ok: false,
      error: 'Passwords do not match. Please re-enter and confirm.',
    };
  }
  return { ok: true };
}

async function createQpdfRunner(stderrLines: string[]): Promise<QpdfRuntimeInstance> {
  const [qpdfMod, wasmMod] = await Promise.all([
    import('@neslinesli93/qpdf-wasm'),
    import('@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url'),
  ]);

  const createQpdf = qpdfMod.default as unknown as (opts: {
    locateFile: () => string;
    print?: (text: string) => void;
    printErr?: (text: string) => void;
  }) => Promise<QpdfRuntimeInstance>;

  const wasmUrl =
    typeof window !== 'undefined'
      ? new URL(wasmMod.default, window.location.origin).href
      : wasmMod.default;

  return createQpdf({
    locateFile: () => wasmUrl,
    print: () => undefined,
    printErr: (line: string) => {
      stderrLines.push(line);
    },
  });
}

function safeUnlink(fs: QpdfRuntimeFs, path: string): void {
  try {
    fs.unlink(path);
  } catch {
    // Ignore missing temporary virtual files.
  }
}

export async function protectPdfWithPassword(
  pdf: InspectedPdf,
  password: string,
  options: ProtectPdfOptions,
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; filename: string }> {
  if (pdf.status === 'encrypted') {
    throw new Error(
      'This PDF is already password-protected. Unlock it first before setting a new password.',
    );
  }

  onProgress?.(20);
  const stderrLines: string[] = [];
  const qpdf = await createQpdfRunner(stderrLines);
  const inPath = '/protect-in.pdf';
  const outPath = '/protect-out.pdf';

  try {
    qpdf.FS.writeFile(inPath, pdf.bytes);
    onProgress?.(55);

    const args = [
      inPath,
      '--encrypt',
      password,
      password,
      '256',
      `--print=${options.allowPrint ? 'full' : 'none'}`,
      `--extract=${options.allowExtract ? 'y' : 'n'}`,
      '--',
      outPath,
    ];

    let exitCode = 0;
    try {
      exitCode = qpdf.callMain(args);
    } catch (err) {
      const maybeStatus = (err as { status?: number } | null)?.status;
      exitCode = typeof maybeStatus === 'number' ? maybeStatus : 1;
    }

    if (exitCode !== 0 && exitCode !== 3) {
      throw new Error(
        stderrLines.join(' ').trim() || 'Failed to encrypt PDF with QPDF.',
      );
    }

    const outBytes = qpdf.FS.readFile(outPath);
    if (!outBytes || outBytes.length === 0) {
      throw new Error('Encrypted PDF output was empty.');
    }

    onProgress?.(100);
    const base = stripFileExtension(pdf.file.name).trim() || 'document';
    return {
      blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
      filename: `${base}-protected.pdf`,
    };
  } finally {
    safeUnlink(qpdf.FS, inPath);
    safeUnlink(qpdf.FS, outPath);
  }
}

export async function unlockPdfWithPassword(
  pdf: InspectedPdf,
  password: string,
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; filename: string; pageCount: number }> {
  if (password.length === 0) {
    throw new Error('Please enter the document password to unlock this PDF.');
  }

  onProgress?.(20);
  const stderrLines: string[] = [];
  const qpdf = await createQpdfRunner(stderrLines);
  const inPath = '/unlock-in.pdf';
  const outPath = '/unlock-out.pdf';

  try {
    qpdf.FS.writeFile(inPath, pdf.bytes);
    onProgress?.(55);

    let exitCode = 0;
    try {
      exitCode = qpdf.callMain([
        `--password=${password}`,
        '--decrypt',
        inPath,
        outPath,
      ]);
    } catch (err) {
      const maybeStatus = (err as { status?: number } | null)?.status;
      exitCode = typeof maybeStatus === 'number' ? maybeStatus : 1;
    }

    const stderrText = stderrLines.join(' ').toLowerCase();
    if (stderrText.includes('invalid password') || stderrText.includes('password')) {
      throw new Error('Incorrect password. Please check the password and try again.');
    }

    if (exitCode !== 0 && exitCode !== 3) {
      throw new Error(
        pdf.status === 'encrypted'
          ? 'Incorrect password or unsupported encryption. Please verify the password and try again.'
          : 'Unable to decrypt PDF. Verify the password and file integrity.',
      );
    }

    const outBytes = qpdf.FS.readFile(outPath);
    if (!outBytes || outBytes.length === 0) {
      throw new Error('Unlocked PDF output was empty.');
    }

    const { PDFDocument } = await import('pdf-lib');
    const verifiedDoc = await PDFDocument.load(outBytes, { ignoreEncryption: false });
    onProgress?.(100);

    const base = stripFileExtension(pdf.file.name).trim() || 'document';
    return {
      blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
      filename: `${base}-unlocked.pdf`,
      pageCount: verifiedDoc.getPageCount(),
    };
  } finally {
    safeUnlink(qpdf.FS, inPath);
    safeUnlink(qpdf.FS, outPath);
  }
}
