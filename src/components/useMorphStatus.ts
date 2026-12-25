import { useEffect, useRef, useState } from 'react';

export type MorphButtonState = 'idle' | 'loading' | 'success' | 'error';

export interface UseMorphStatusOptions {
  isProcessing: boolean;
  hasResult?: boolean;
  error?: string | null;
  autoResetMs?: number;
}

/**
 * Derives authentic morph button transitions from real processing,
 * result, and error state without synthetic timers or fake outcomes.
 */
export function useMorphStatus({
  isProcessing,
  hasResult = false,
  error = null,
  autoResetMs = 2200,
}: UseMorphStatusOptions): MorphButtonState {
  const [settledState, setSettledState] = useState<'idle' | 'success' | 'error'>('idle');
  const wasProcessingRef = useRef(false);
  const prevHasResultRef = useRef(hasResult);
  const prevErrorRef = useRef<string | null>(error ?? null);

  useEffect(() => {
    let timer: number | undefined;

    if (isProcessing) {
      wasProcessingRef.current = true;
      prevErrorRef.current = error ?? null;
      prevHasResultRef.current = hasResult;
      return () => {
        if (timer !== undefined) window.clearTimeout(timer);
      };
    }

    const finishedProcessing = wasProcessingRef.current;
    wasProcessingRef.current = false;

    const newErrorOccurred = Boolean(error && error !== prevErrorRef.current);
    prevErrorRef.current = error ?? null;

    const gainedResult = !prevHasResultRef.current && hasResult;
    prevHasResultRef.current = hasResult;

    if (error && (finishedProcessing || newErrorOccurred)) {
      setSettledState('error');
      timer = window.setTimeout(() => setSettledState('idle'), autoResetMs);
    } else if (!error && hasResult && (finishedProcessing || gainedResult)) {
      setSettledState('success');
      timer = window.setTimeout(() => setSettledState('idle'), autoResetMs);
    } else if (!error && !hasResult && settledState === 'success') {
      setSettledState('idle');
    } else if (!error && settledState === 'error') {
      setSettledState('idle');
    }

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [isProcessing, hasResult, error, autoResetMs, settledState]);

  if (isProcessing) {
    return 'loading';
  }
  return settledState;
}
