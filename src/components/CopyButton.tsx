import { useEffect, useState } from 'react';
import { Check, Copy, AlertCircle } from 'lucide-react';
import { copyToClipboard } from '../utils/clipboard';

interface CopyButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function CopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  disabled = false,
  className = '',
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    if (status === 'idle') {
      return;
    }
    const timer = window.setTimeout(() => {
      setStatus('idle');
      setErrorMessage('');
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function handleCopy() {
    if (disabled || value.length === 0) {
      return;
    }
    const result = await copyToClipboard(value);
    if (result.ok) {
      setStatus('copied');
      setErrorMessage('');
    } else {
      setStatus('error');
      setErrorMessage(result.error ?? 'Copy failed.');
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={disabled || value.length === 0}
      className={`btn btn-secondary btn-sm ${className}`.trim()}
      aria-label={status === 'copied' ? copiedLabel : label}
      title={status === 'error' ? errorMessage : undefined}
    >
      {status === 'copied' ? (
        <>
          <Check size={15} aria-hidden="true" />
          <span>{copiedLabel}</span>
        </>
      ) : status === 'error' ? (
        <>
          <AlertCircle size={15} aria-hidden="true" />
          <span>Copy Failed</span>
        </>
      ) : (
        <>
          <Copy size={15} aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
