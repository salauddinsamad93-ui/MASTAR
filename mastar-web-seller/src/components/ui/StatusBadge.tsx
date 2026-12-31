import React from 'react';

export type BadgeTone =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'accent';

const TONE_CLASSES: Record<BadgeTone, { pill: string; dot: string }> = {
  neutral: {
    pill: 'bg-surface-hover text-ink-secondary',
    dot: 'bg-ink-muted',
  },
  success: {
    pill: 'bg-emerald-100/85 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  warning: {
    pill: 'bg-amber-100/85 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  danger: {
    pill: 'bg-rose-100/85 text-rose-900 dark:bg-rose-500/15 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  info: {
    pill: 'bg-sky-100/85 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300',
    dot: 'bg-sky-500',
  },
  accent: {
    pill: 'bg-accent-soft text-accent-fg',
    dot: 'bg-accent',
  },
};

interface StatusBadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  pulseDot?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function StatusBadge({
  tone = 'neutral',
  dot = false,
  pulseDot = false,
  icon,
  children,
  className = '',
}: StatusBadgeProps) {
  const styles = TONE_CLASSES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 h-[22px] px-2 rounded-full text-[11px] font-medium leading-none whitespace-nowrap ${styles.pill} ${className}`}
    >
      {dot ? (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot} ${
            pulseDot ? 'animate-pulse' : ''
          }`}
        />
      ) : null}
      {icon ? <span className="shrink-0 flex items-center">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}
