import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Check, Download } from 'lucide-react';
import type { MorphButtonState } from './useMorphStatus';

interface MorphButtonProps {
  idleLabel: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  state?: MorphButtonState;
  type?: 'button' | 'submit' | 'reset';
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  successIcon?: ReactNode;
  errorIcon?: ReactNode;
  ariaLabel?: string;
  className?: string;
  testId?: string;
  title?: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export function MorphButton({
  idleLabel,
  loadingLabel = 'Processing',
  successLabel = 'Completed',
  errorLabel = 'Check Input',
  state = 'idle',
  type = 'button',
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  icon,
  successIcon,
  errorIcon,
  ariaLabel,
  className = '',
  testId,
  title,
  onClick,
}: MorphButtonProps) {
  const isLoading = state === 'loading';
  const isDisabled = disabled || isLoading;

  const visibleLabel =
    state === 'success'
      ? successLabel
      : state === 'error'
        ? errorLabel
        : isLoading
          ? loadingLabel
          : idleLabel;

  const activeIcon =
    state === 'success'
      ? (successIcon ?? <Check size={16} aria-hidden="true" />)
      : state === 'error'
        ? (errorIcon ?? <AlertCircle size={16} aria-hidden="true" />)
        : icon;

  const buttonClasses = [
    'btn',
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'danger'
        ? 'btn-danger'
        : 'btn-secondary',
    size === 'sm' ? 'btn-sm morph-btn-sm' : '',
    'morph-btn',
    fullWidth ? 'morph-btn-full-el' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={`morph-btn-slot ${fullWidth ? 'morph-btn-slot-full' : ''}`}>
      <button
        type={type}
        className={buttonClasses}
        data-state={state}
        aria-busy={isLoading ? 'true' : undefined}
        aria-label={state !== 'idle' ? (ariaLabel ?? idleLabel) : ariaLabel}
        disabled={isDisabled}
        data-testid={testId}
        title={title}
        onClick={onClick}
      >
        <span className="morph-btn-spinner" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="morph-spinner-svg" width="18" height="18">
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="42 20"
            />
          </svg>
        </span>
        {activeIcon && <span className="morph-btn-icon">{activeIcon}</span>}
        <span className="morph-btn-text">{visibleLabel}</span>
      </button>
    </span>
  );
}

interface MorphDownloadButtonProps {
  label?: string;
  downloadedLabel?: string;
  onDownload: () => void | Promise<void>;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
  testId?: string;
  ariaLabel?: string;
}

/**
 * Download button with crisp tactile morph confirmation on trigger.
 */
export function MorphDownloadButton({
  label = 'Download',
  downloadedLabel = 'Downloaded',
  onDownload,
  size = 'md',
  fullWidth = false,
  disabled = false,
  icon,
  className = '',
  testId,
  ariaLabel,
}: MorphDownloadButtonProps) {
  const [dlState, setDlState] = useState<MorphButtonState>('idle');
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = useCallback(async () => {
    if (disabled || dlState === 'loading') return;
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);

    try {
      const maybePromise = onDownload();
      if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
        setDlState('loading');
        await maybePromise;
      }
      setDlState('success');
      timerRef.current = window.setTimeout(() => setDlState('idle'), 1700);
    } catch {
      setDlState('error');
      timerRef.current = window.setTimeout(() => setDlState('idle'), 2000);
    }
  }, [disabled, dlState, onDownload]);

  return (
    <MorphButton
      idleLabel={label}
      successLabel={downloadedLabel}
      errorLabel="Retry"
      state={dlState}
      size={size}
      fullWidth={fullWidth}
      disabled={disabled}
      icon={icon ?? <Download size={16} aria-hidden="true" />}
      className={className}
      testId={testId}
      ariaLabel={ariaLabel}
      onClick={() => void handleClick()}
    />
  );
}
