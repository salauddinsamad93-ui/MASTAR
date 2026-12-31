export type StorefrontThemePresetId =
  | "nordic"
  | "heritage"
  | "kinetic"
  | "precision";

export interface ThemePaletteTokens {
  canvas: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  price: string;
  sale: string;
  saleSoft: string;
  rating: string;
  trust: string;
  trustSoft: string;
  link: string;
  backdrop: string;
  headerBg: string;
  headerFg: string;
  headerBorder: string;
  footerBg: string;
  footerFg: string;
  footerMuted: string;
  footerBorder: string;
  promoBg: string;
  promoFg: string;
}

export interface StorefrontThemePreset {
  id: StorefrontThemePresetId;
  name: string;
  nameBn: string;
  tagline: string;
  taglineBn: string;
  defaultPrimary: string;
  radiusCard: string;
  radiusBtn: string;
  light: ThemePaletteTokens;
  dark: ThemePaletteTokens;
}

export const DEFAULT_THEME_PRESET_ID: StorefrontThemePresetId = "nordic";

export const STOREFRONT_THEME_PRESETS: Record<
  StorefrontThemePresetId,
  StorefrontThemePreset
> = {
  nordic: {
    id: "nordic",
    name: "Nordic Gallery",
    nameBn: "নর্ডিক গ্যালারি",
    tagline: "Ultra-clean minimal luxury for any multi-category brand",
    taglineBn: "যে কোনো ব্র্যান্ডের জন্য মিনিমাল ও পরিচ্ছন্ন প্রিমিয়াম লুক",
    defaultPrimary: "#111113",
    radiusCard: "1rem",
    radiusBtn: "9999px",
    light: {
      canvas: "#f5f5f7",
      surface: "#ffffff",
      surfaceMuted: "#f2f2f4",
      border: "#e5e5ea",
      borderStrong: "#d1d1d6",
      text: "#1d1d1f",
      textSecondary: "#515154",
      textMuted: "#6e6e73",
      price: "#111113",
      sale: "#c81e1e",
      saleSoft: "#fef2f2",
      rating: "#d97706",
      trust: "#15803d",
      trustSoft: "#f0fdf4",
      link: "#0066cc",
      backdrop: "rgba(255, 255, 255, 0.92)",
      headerBg: "rgba(255, 255, 255, 0.92)",
      headerFg: "#1d1d1f",
      headerBorder: "#e5e5ea",
      footerBg: "#ffffff",
      footerFg: "#1d1d1f",
      footerMuted: "#6e6e73",
      footerBorder: "#e5e5ea",
      promoBg: "#111113",
      promoFg: "#ffffff",
    },
    dark: {
      canvas: "#0b0d10",
      surface: "#14171c",
      surfaceMuted: "#1b2028",
      border: "#272c36",
      borderStrong: "#363d4a",
      text: "#f4f4f5",
      textSecondary: "#d4d4d8",
      textMuted: "#9ca3af",
      price: "#f4f4f5",
      sale: "#f87171",
      saleSoft: "rgba(239, 68, 68, 0.14)",
      rating: "#fbbf24",
      trust: "#34d399",
      trustSoft: "rgba(16, 185, 129, 0.14)",
      link: "#60a5fa",
      backdrop: "rgba(20, 23, 28, 0.92)",
      headerBg: "rgba(20, 23, 28, 0.92)",
      headerFg: "#f4f4f5",
      headerBorder: "#272c36",
      footerBg: "#11141a",
      footerFg: "#f4f4f5",
      footerMuted: "#9ca3af",
      footerBorder: "#272c36",
      promoBg: "#1b2028",
      promoFg: "#f4f4f5",
    },
  },
  heritage: {
    id: "heritage",
    name: "Warm Heritage",
    nameBn: "ওয়ার্ম হেরিটেজ",
    tagline: "Warm editorial craft tone for fashion, home & lifestyle",
    taglineBn: "ফ্যাশন, হোম ও লাইফস্টাইলের জন্য উষ্ণ বুটিক অনুভূতি",
    defaultPrimary: "#c85a28",
    radiusCard: "0.875rem",
    radiusBtn: "0.75rem",
    light: {
      canvas: "#f5f2ec",
      surface: "#fcfbf9",
      surfaceMuted: "#efeae1",
      border: "#e5ded2",
      borderStrong: "#d2c8b8",
      text: "#1c1917",
      textSecondary: "#44403c",
      textMuted: "#78716c",
      price: "#1c1917",
      sale: "#b91c1c",
      saleSoft: "#fef2f2",
      rating: "#d97706",
      trust: "#166534",
      trustSoft: "#f0fdf4",
      link: "#9a3412",
      backdrop: "rgba(252, 251, 249, 0.94)",
      headerBg: "rgba(252, 251, 249, 0.94)",
      headerFg: "#1c1917",
      headerBorder: "#e5ded2",
      footerBg: "#f5f2ec",
      footerFg: "#1c1917",
      footerMuted: "#57534e",
      footerBorder: "#e5ded2",
      promoBg: "#1c1917",
      promoFg: "#fcfbf9",
    },
    dark: {
      canvas: "#12100e",
      surface: "#1a1714",
      surfaceMuted: "#24201c",
      border: "#322c26",
      borderStrong: "#443b33",
      text: "#f5f0e8",
      textSecondary: "#d6cfc3",
      textMuted: "#a89f92",
      price: "#f5f0e8",
      sale: "#f87171",
      saleSoft: "rgba(220, 38, 38, 0.16)",
      rating: "#fbbf24",
      trust: "#4ade80",
      trustSoft: "rgba(22, 163, 74, 0.16)",
      link: "#fb923c",
      backdrop: "rgba(26, 23, 20, 0.94)",
      headerBg: "rgba(26, 23, 20, 0.94)",
      headerFg: "#f5f0e8",
      headerBorder: "#322c26",
      footerBg: "#15120f",
      footerFg: "#f5f0e8",
      footerMuted: "#a89f92",
      footerBorder: "#322c26",
      promoBg: "#24201c",
      promoFg: "#f5f0e8",
    },
  },
  kinetic: {
    id: "kinetic",
    name: "Kinetic DTC",
    nameBn: "কাইনেটিক ডিটিসি",
    tagline: "Bold high-contrast energy for athletic, streetwear & DTC",
    taglineBn: "অ্যাথলেটিক, স্ট্রিটওয়্যার ও ডিটিসি ব্র্যান্ডের জন্য বোল্ড কনট্রাস্ট",
    defaultPrimary: "#0f0f10",
    radiusCard: "0.75rem",
    radiusBtn: "9999px",
    light: {
      canvas: "#f6f6f6",
      surface: "#ffffff",
      surfaceMuted: "#efefef",
      border: "#e2e2e2",
      borderStrong: "#c8c8c8",
      text: "#0f0f10",
      textSecondary: "#3f3f46",
      textMuted: "#71717a",
      price: "#0f0f10",
      sale: "#d01345",
      saleSoft: "#fff1f2",
      rating: "#f59e0b",
      trust: "#0d9488",
      trustSoft: "#f0fdfa",
      link: "#0284c7",
      backdrop: "rgba(255, 255, 255, 0.94)",
      headerBg: "rgba(255, 255, 255, 0.94)",
      headerFg: "#0f0f10",
      headerBorder: "#e2e2e2",
      footerBg: "#0f0f10",
      footerFg: "#f4f4f5",
      footerMuted: "#a1a1aa",
      footerBorder: "#27272a",
      promoBg: "#e0f2fe",
      promoFg: "#0c4a6e",
    },
    dark: {
      canvas: "#09090b",
      surface: "#121215",
      surfaceMuted: "#1a1a1f",
      border: "#27272a",
      borderStrong: "#3f3f46",
      text: "#fafafa",
      textSecondary: "#d4d4d8",
      textMuted: "#a1a1aa",
      price: "#fafafa",
      sale: "#fb7185",
      saleSoft: "rgba(208, 19, 69, 0.18)",
      rating: "#fbbf24",
      trust: "#2dd4bf",
      trustSoft: "rgba(13, 148, 136, 0.16)",
      link: "#38bdf8",
      backdrop: "rgba(18, 18, 21, 0.94)",
      headerBg: "rgba(18, 18, 21, 0.94)",
      headerFg: "#fafafa",
      headerBorder: "#27272a",
      footerBg: "#09090b",
      footerFg: "#fafafa",
      footerMuted: "#a1a1aa",
      footerBorder: "#27272a",
      promoBg: "#0c4a6e",
      promoFg: "#e0f2fe",
    },
  },
  precision: {
    id: "precision",
    name: "Precision Tech",
    nameBn: "প্রিসিশন টেক",
    tagline: "Crisp slate-blue retail for gadgets, electronics & B2B",
    taglineBn: "গ্যাজেট, ইলেকট্রনিক্স ও টেক স্টোরের জন্য পরিপাটি স্লেট-ব্লু থিম",
    defaultPrimary: "#1e40af",
    radiusCard: "0.75rem",
    radiusBtn: "0.625rem",
    light: {
      canvas: "#f1f5f9",
      surface: "#ffffff",
      surfaceMuted: "#f8fafc",
      border: "#e2e8f0",
      borderStrong: "#cbd5e1",
      text: "#0f172a",
      textSecondary: "#334155",
      textMuted: "#64748b",
      price: "#0f172a",
      sale: "#dc2626",
      saleSoft: "#fef2f2",
      rating: "#f59e0b",
      trust: "#059669",
      trustSoft: "#ecfdf5",
      link: "#1d4ed8",
      backdrop: "rgba(255, 255, 255, 0.94)",
      headerBg: "rgba(255, 255, 255, 0.94)",
      headerFg: "#0f172a",
      headerBorder: "#e2e8f0",
      footerBg: "#0b1524",
      footerFg: "#f8fafc",
      footerMuted: "#94a3b8",
      footerBorder: "#1e293b",
      promoBg: "#0b1524",
      promoFg: "#f8fafc",
    },
    dark: {
      canvas: "#070c14",
      surface: "#0f172a",
      surfaceMuted: "#172033",
      border: "#223047",
      borderStrong: "#334155",
      text: "#f8fafc",
      textSecondary: "#cbd5e1",
      textMuted: "#94a3b8",
      price: "#f8fafc",
      sale: "#f87171",
      saleSoft: "rgba(220, 38, 38, 0.16)",
      rating: "#fbbf24",
      trust: "#34d399",
      trustSoft: "rgba(5, 150, 105, 0.16)",
      link: "#60a5fa",
      backdrop: "rgba(15, 23, 42, 0.94)",
      headerBg: "rgba(15, 23, 42, 0.94)",
      headerFg: "#f8fafc",
      headerBorder: "#223047",
      footerBg: "#050a12",
      footerFg: "#f8fafc",
      footerMuted: "#94a3b8",
      footerBorder: "#1e293b",
      promoBg: "#172033",
      promoFg: "#f8fafc",
    },
  },
};

export const STOREFRONT_THEME_PRESET_LIST: StorefrontThemePreset[] = [
  STOREFRONT_THEME_PRESETS.nordic,
  STOREFRONT_THEME_PRESETS.heritage,
  STOREFRONT_THEME_PRESETS.kinetic,
  STOREFRONT_THEME_PRESETS.precision,
];

export function sanitizeThemePresetId(
  raw: unknown
): StorefrontThemePresetId | undefined {
  if (typeof raw !== "string") return undefined;
  const clean = raw.trim().toLowerCase();
  if (
    clean === "nordic" ||
    clean === "heritage" ||
    clean === "kinetic" ||
    clean === "precision"
  ) {
    return clean;
  }
  return undefined;
}

export function resolveEffectiveThemePreset(
  raw?: unknown
): StorefrontThemePreset {
  const id = sanitizeThemePresetId(raw) ?? DEFAULT_THEME_PRESET_ID;
  return STOREFRONT_THEME_PRESETS[id];
}

/**
 * Sets `data-theme-preset` and updates radius tokens on `:root`.
 * Light/dark surface variables are driven cleanly via `[data-theme-preset="..."]`
 * and `html.dark[data-theme-preset="..."]` in `src/index.css` so light/dark
 * switching works instantaneously with zero inline style staleness.
 */
export function applyStorefrontPreset(
  rawPreset?: unknown
): StorefrontThemePreset {
  const preset = resolveEffectiveThemePreset(rawPreset);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.themePreset = preset.id;
    root.style.setProperty("--sf-radius-card", preset.radiusCard);
    root.style.setProperty("--sf-radius-btn", preset.radiusBtn);
  }
  return preset;
}
