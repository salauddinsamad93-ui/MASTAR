/**
 * Color luminance, tinting, and accessible contrast utilities for dynamic merchant themes.
 */

import { DEFAULT_MASTAR_BRAND_COLOR } from './branding';

function parseHexColor(hex?: string | null): { r: number; g: number; b: number } | null {
  if (!hex || typeof hex !== 'string') return null;
  let cleaned = hex.trim().replace(/^#/, '');

  if (cleaned.length === 3) {
    cleaned = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
  } else if (cleaned.length === 8) {
    // Strip alpha channel if 8-digit hex (#RRGGBBAA)
    cleaned = cleaned.slice(0, 6);
  }

  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return null;
  }

  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return { r, g, b };
}

function getRelativeLuminance(rgb: { r: number; g: number; b: number }): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

const DARK_TEXT_LUMINANCE = getRelativeLuminance({ r: 0x18, g: 0x18, b: 0x1b });

/**
 * Returns true if '#18181B' achieves equal or better WCAG contrast ratio than '#FFFFFF'
 * on top of the given hex color (fixes sky/orange/indigo-400 dark-mode contrast failures).
 */
export function isLightHexColor(hex?: string | null): boolean {
  const rgb = parseHexColor(hex);
  if (!rgb) return false;
  const lum = getRelativeLuminance(rgb);
  const contrastWithWhite = (1.0 + 0.05) / (lum + 0.05);
  const contrastWithDark = (lum + 0.05) / (DARK_TEXT_LUMINANCE + 0.05);
  return contrastWithDark >= contrastWithWhite;
}

/**
 * Returns a high-contrast foreground hex color ('#18181B' for light backgrounds
 * like cyan/yellow/white, '#FFFFFF' for dark/saturated backgrounds).
 */
export function getContrastTextColor(hex?: string | null): string {
  return isLightHexColor(hex) ? '#18181B' : '#FFFFFF';
}

/**
 * Converts a hex color into an rgba() string with the requested alpha opacity.
 */
export function hexToRgba(hex?: string | null, alpha = 1): string {
  const rgb = parseHexColor(hex) ?? parseHexColor(DEFAULT_MASTAR_BRAND_COLOR) ?? { r: 79, g: 70, b: 229 };
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/**
 * Mixes an RGB color toward white (amount 0..1) while keeping hue crisp.
 */
function lightenRgb(rgb: { r: number; g: number; b: number }, amount: number): string {
  const r = Math.min(255, Math.round(rgb.r + (255 - rgb.r) * amount));
  const g = Math.min(255, Math.round(rgb.g + (255 - rgb.g) * amount));
  const b = Math.min(255, Math.round(rgb.b + (255 - rgb.b) * amount));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Returns a readable accent foreground color suitable for text & icons on light or dark surfaces.
 * - Light mode: darkens bright/light brand colors (like cyan, yellow, or white).
 * - Dark mode: lightens dark/saturated brand colors (like deep navy, charcoal, or forest green).
 */
export function getReadableAccentText(hex?: string | null, isDark = false): string {
  const rgb = parseHexColor(hex);
  if (!rgb) return isDark ? '#818CF8' : DEFAULT_MASTAR_BRAND_COLOR;
  const lum = getRelativeLuminance(rgb);
  const saturationSpread = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);

  if (isDark) {
    if (lum >= 0.45) {
      return `#${[rgb.r, rgb.g, rgb.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    }
    // Near-black/charcoal neutral falls back to crisp light zinc
    if (lum < 0.04 && saturationSpread < 25) {
      return '#F4F4F5';
    }
    const mixAmount = lum < 0.08 ? 0.58 : lum < 0.2 ? 0.45 : 0.32;
    return lightenRgb(rgb, mixAmount);
  }

  if (lum <= 0.15) {
    return `#${[rgb.r, rgb.g, rgb.b]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')}`;
  }
  // Very pale/near-white colors fall back to crisp zinc
  if (lum > 0.85 && saturationSpread < 30) {
    return '#18181B';
  }
  const factor = lum > 0.6 ? 0.42 : lum > 0.35 ? 0.55 : 0.72;
  const r = Math.max(0, Math.round(rgb.r * factor));
  const g = Math.max(0, Math.round(rgb.g * factor));
  const b = Math.max(0, Math.round(rgb.b * factor));
  return `rgb(${r}, ${g}, ${b})`;
}
