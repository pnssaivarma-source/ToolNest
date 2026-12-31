export interface FetchWithTimeoutOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  timeoutMessage?: string;
}

export const DEFAULT_MODEL_DOWNLOAD_TIMEOUT_MS = 45_000;

/**
 * Fetches a URL with a bounded timeout while preserving caller-driven AbortSignal cancellation.
 */
export async function fetchWithTimeout(
  url: string,
  options: FetchWithTimeoutOptions = {},
): Promise<{ response: Response; signal: AbortSignal; cleanup: () => void }> {
  const {
    signal: callerSignal,
    timeoutMs = DEFAULT_MODEL_DOWNLOAD_TIMEOUT_MS,
    timeoutMessage = `Request timed out after ${Math.round(timeoutMs / 1000)} seconds. Please check your connection and try again.`,
  } = options;

  if (callerSignal?.aborted) {
    throw new Error('Operation was cancelled.');
  }

  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(timeoutMessage));
  }, Math.max(1, timeoutMs));

  const cleanup = () => {
    clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  };

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
    });
    return { response, signal: controller.signal, cleanup };
  } catch (err) {
    cleanup();
    if (timedOut && !callerSignal?.aborted) {
      throw new Error(timeoutMessage);
    }
    throw err;
  }
}
