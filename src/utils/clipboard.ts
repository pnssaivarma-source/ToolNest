export interface CopyResult {
  ok: boolean;
  error?: string;
}

/**
 * Copies plain text to the system clipboard using the modern Clipboard API
 * with a DOM textarea fallback for older or restricted contexts.
 */
export async function copyToClipboard(text: string): Promise<CopyResult> {
  if (text.length === 0) {
    return { ok: false, error: 'Nothing to copy.' };
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    } catch {
      // Fall through to execCommand fallback below.
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const succeeded = document.execCommand('copy');
    document.body.removeChild(textarea);

    if (!succeeded) {
      return {
        ok: false,
        error: 'Clipboard permission was denied by the browser.',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Unable to copy to clipboard in this browser environment.',
    };
  }
}
