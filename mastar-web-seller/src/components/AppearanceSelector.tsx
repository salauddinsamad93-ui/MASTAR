import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { getReadableAccentText } from '../lib/colorUtils';
import { useIsDarkClass, type SellerThemeMode } from '../lib/theme';
import type { Language } from '../types/mastar';

interface AppearanceSelectorProps {
  mode: SellerThemeMode;
  onChange: (mode: SellerThemeMode) => void;
  lang: Language;
  primaryColor?: string;
  compact?: boolean;
}

const OPTIONS: Array<{
  value: SellerThemeMode;
  labelEn: string;
  labelBn: string;
  shortEn: string;
  shortBn: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    value: 'light',
    labelEn: 'Light',
    labelBn: 'লাইট',
    shortEn: 'Light',
    shortBn: 'লাইট',
    icon: Sun,
  },
  {
    value: 'dark',
    labelEn: 'Dark',
    labelBn: 'ডার্ক',
    shortEn: 'Dark',
    shortBn: 'ডার্ক',
    icon: Moon,
  },
  {
    value: 'system',
    labelEn: 'System Default',
    labelBn: 'সিস্টেম ডিফল্ট',
    shortEn: 'System',
    shortBn: 'সিস্টেম',
    icon: Monitor,
  },
];

export const AppearanceSelector: React.FC<AppearanceSelectorProps> = ({
  mode,
  onChange,
  lang,
  primaryColor,
  compact = false,
}) => {
  const isDark = useIsDarkClass();
  const safeAccent = primaryColor ? getReadableAccentText(primaryColor, isDark) : undefined;
  return (
    <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-surface-hover border border-border">
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.value;
        const fullLabel = lang === 'bn' ? opt.labelBn : opt.labelEn;
        const shortLabel = lang === 'bn' ? opt.shortBn : opt.shortEn;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            aria-label={fullLabel}
            className={`flex items-center justify-center gap-1.5 min-w-0 rounded-md font-medium transition-all cursor-pointer whitespace-nowrap ${
              compact ? 'px-1.5 py-1.5 text-[11px]' : 'px-2 py-2 text-xs'
            } ${
              active
                ? 'bg-surface text-ink shadow-[var(--shadow-card)] ring-1 ring-border'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span
              className="shrink-0 flex items-center justify-center"
              style={active && safeAccent ? { color: safeAccent } : undefined}
            >
              <Icon className={compact ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5'} />
            </span>
            {compact ? (
              <span>{shortLabel}</span>
            ) : (
              <>
                <span className="sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{fullLabel}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
};
