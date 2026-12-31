import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  subtle?: boolean;
}

export function Card({
  className = '',
  padded = false,
  subtle = false,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`${
        subtle ? 'bg-surface-subtle' : 'bg-surface'
      } border border-border rounded-xl shadow-[var(--shadow-card)] ${
        padded ? 'p-4 sm:p-5' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function CardHeader({
  title,
  description,
  action,
  className = '',
}: CardHeaderProps) {
  return (
    <div
      className={`flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 border-b border-border-subtle ${className}`}
    >
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold text-ink leading-snug tracking-[-0.01em] truncate">
          {title}
        </h3>
        {description ? (
          <p className="text-[12px] text-ink-muted mt-0.5 leading-relaxed">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

interface SectionTitleProps {
  children: React.ReactNode;
  className?: string;
}

export function SectionTitle({ children, className = '' }: SectionTitleProps) {
  return (
    <p
      className={`text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted ${className}`}
    >
      {children}
    </p>
  );
}
