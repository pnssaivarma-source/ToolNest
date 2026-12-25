import { trackDownloadCompleted } from '../analytics/analyticsTracker';

/**
 * Triggers a browser file download for a Blob and revokes the temporary object URL
 * promptly to prevent memory leaks.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const safeName = filename.trim() || 'download';
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  anchor.click();

  trackDownloadCompleted(blob.type, safeName);

  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Downloads UTF-8 text content as a file.
 */
export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(blob, filename);
}
