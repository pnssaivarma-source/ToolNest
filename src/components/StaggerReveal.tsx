import type { CSSProperties, ReactNode } from 'react';

interface StaggerGroupProps {
  as?: 'div' | 'nav' | 'section';
  animateKey?: string | number;
  className?: string;
  staggerMs?: number;
  durationMs?: number;
  baseDelayMs?: number;
  children: ReactNode;
  testId?: string;
  role?: string;
  ariaLabel?: string;
}

export function StaggerGroup({
  as = 'div',
  animateKey,
  className = '',
  staggerMs = 115,
  durationMs = 540,
  baseDelayMs = 0,
  children,
  testId,
  role,
  ariaLabel,
}: StaggerGroupProps) {
  const Tag = as;
  const style = {
    '--stagger-step': `${staggerMs}ms`,
    '--stagger-duration': `${durationMs}ms`,
    '--stagger-base-delay': `${baseDelayMs}ms`,
  } as CSSProperties;

  return (
    <Tag
      key={animateKey}
      className={className}
      style={style}
      data-testid={testId}
      role={role}
      aria-label={ariaLabel}
    >
      {children}
    </Tag>
  );
}

interface StaggerItemProps {
  index: number;
  maxIndex?: number;
  direction?: 'up' | 'side';
  variant?: 'card' | 'panel';
  isCell?: boolean;
  className?: string;
  children: ReactNode;
}

export function StaggerItem({
  index,
  maxIndex = 8,
  direction = 'up',
  variant = 'card',
  isCell = true,
  className = '',
  children,
}: StaggerItemProps) {
  const clampedIndex = Math.max(0, Math.min(index, maxIndex));
  const style = {
    '--stagger-index': clampedIndex,
  } as CSSProperties;

  const baseClass = variant === 'panel' ? 'stagger-panel' : 'stagger-item';
  const cellClass = isCell ? 'stagger-cell' : '';
  const combined = [baseClass, cellClass, className].filter(Boolean).join(' ');

  return (
    <div
      className={combined}
      style={style}
      data-direction={direction}
      data-stagger-index={clampedIndex}
    >
      {children}
    </div>
  );
}
