import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_STORE_SETTINGS } from "../config/storeConfig";
import {
  AnnouncementDirection,
  BankAccountInfo,
  BannerLinkType,
  CustomDeliveryArea,
  CustomHomepageSection,
  CustomerNotificationRecord,
  CustomerReviewRecord,
  HomepageSectionConfig,
  HomepageSectionKey,
  MobileBankingAccount,
  LandingPageCustomZone,
  LandingPageFaq,
  LandingPagePackage,
  LandingPageRecord,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductExtraDetail,
  ProductReview,
  ProductSpecs,
  ProductVariant,
  PromoCodeRecord,
  ReturnRequestRecord,
  StoreBanner,
  StoreCustomerUpsertInput,
  StorefrontThemePresetId,
  StoreInfo,
  StoreMessageRecord,
  StorePaymentConfig,
  SupportLinks,
  VariantTreeGroup,
  VariantTreeOption,
} from "../types/store";
import { processImageFile } from "../utils/imageUpload";
import {
  applyStorefrontPreset,
  DEFAULT_THEME_PRESET_ID,
  resolveEffectiveThemePreset,
  sanitizeThemePresetId,
} from "./themePresets";

const DEFAULT_SUBDOMAIN = "deshbajar.mastarstore.com";
const TENANT_ROOT_SUFFIX = ".mastarstore.com";
const LEGACY_TENANT_SUFFIXES = [".vexiso.com"];
const DEFAULT_FALLBACK_THEME_COLOR = "#111113";

export const RESOLVED_SUPABASE_URL = (
  import.meta.env.VITE_SUPABASE_URL || ""
).trim();
const supabaseUrl = RESOLVED_SUPABASE_URL;
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY || ""
).trim();

function isConfiguredValue(val: string): boolean {
  if (!val) return false;
  if (
    val.includes("your-project-id") ||
    val.includes("your-supabase") ||
    val.startsWith("MY_")
  ) {
    return false;
  }
  return true;
}

const noCacheFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    cache: "no-store",
  });

export const supabase: SupabaseClient | null =
  isConfiguredValue(supabaseUrl) && isConfiguredValue(supabaseAnonKey)
    ? createClient(supabaseUrl, supabaseAnonKey, {
        global: { fetch: noCacheFetch },
      })
    : null;

function parseJsonIfString<T>(value: unknown, fallback: T): T {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return (value as T) ?? fallback;
}

function pickString(...values: unknown[]): string {
  for (const val of values) {
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return "";
}

function pickOptionalNumber(...values: unknown[]): number | null {
  for (const val of values) {
    if (val === null || val === undefined || val === "") continue;
    const num = Number(val);
    if (Number.isFinite(num) && num >= 0) {
      return num;
    }
  }
  return null;
}

function pickNumber(fallback: number, ...values: unknown[]): number {
  const found = pickOptionalNumber(...values);
  return found !== null ? found : fallback;
}

export function sanitizeThemeColor(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  if (
    /^(rgb|rgba|hsl|hsla)\(\s*[\d.\s%,/-]+\s*\)$/i.test(trimmed) &&
    trimmed.length <= 48
  ) {
    return trimmed;
  }
  return undefined;
}

function parseColorToRgb(color: string): [number, number, number] | null {
  const clean = color.trim();
  const shortHex = /^#([0-9a-fA-F]{3})$/.exec(clean);
  const fullHex = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(clean);
  const rgbMatch =
    /^rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)/i.exec(
      clean
    );
  const hslMatch =
    /^hsla?\(\s*(-?[\d.]+)(deg|rad|turn|grad)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%/i.exec(
      clean
    );

  if (shortHex) {
    return [
      parseInt(shortHex[1][0] + shortHex[1][0], 16),
      parseInt(shortHex[1][1] + shortHex[1][1], 16),
      parseInt(shortHex[1][2] + shortHex[1][2], 16),
    ];
  }
  if (fullHex) {
    return [
      parseInt(fullHex[1].slice(0, 2), 16),
      parseInt(fullHex[1].slice(2, 4), 16),
      parseInt(fullHex[1].slice(4, 6), 16),
    ];
  }
  if (rgbMatch) {
    const parseChannel = (token: string) => {
      const value = token.endsWith("%")
        ? (parseFloat(token) / 100) * 255
        : Number(token);
      return Math.min(255, Math.max(0, Math.round(value)));
    };
    return [
      parseChannel(rgbMatch[1]),
      parseChannel(rgbMatch[2]),
      parseChannel(rgbMatch[3]),
    ];
  }
  if (hslMatch) {
    let h = parseFloat(hslMatch[1]);
    const unit = (hslMatch[2] || "deg").toLowerCase();
    if (unit === "rad") h = (h * 180) / Math.PI;
    else if (unit === "turn") h = h * 360;
    else if (unit === "grad") h = h * 0.9;
    h = ((h % 360) + 360) % 360;
    const s = Math.min(1, Math.max(0, parseFloat(hslMatch[3]) / 100));
    const l = Math.min(1, Math.max(0, parseFloat(hslMatch[4]) / 100));
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let rPrime = 0;
    let gPrime = 0;
    let bPrime = 0;
    if (h < 60) [rPrime, gPrime, bPrime] = [c, x, 0];
    else if (h < 120) [rPrime, gPrime, bPrime] = [x, c, 0];
    else if (h < 180) [rPrime, gPrime, bPrime] = [0, c, x];
    else if (h < 240) [rPrime, gPrime, bPrime] = [0, x, c];
    else if (h < 300) [rPrime, gPrime, bPrime] = [x, 0, c];
    else [rPrime, gPrime, bPrime] = [c, 0, x];
    return [
      Math.round((rPrime + m) * 255),
      Math.round((gPrime + m) * 255),
      Math.round((bPrime + m) * 255),
    ];
  }
  return null;
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getWcagContrastRatio(lum1: number, lum2: number): number {
  return (Math.max(lum1, lum2) + 0.05) / (Math.min(lum1, lum2) + 0.05);
}

const SLATE_900_LUM = getRelativeLuminance(15, 23, 42); // #0f172a

function pickAccessibleForeground(
  r: number,
  g: number,
  b: number
): "#0f172a" | "#ffffff" {
  const lum = getRelativeLuminance(r, g, b);
  const whiteRatio = getWcagContrastRatio(lum, 1);
  const darkRatio = getWcagContrastRatio(lum, SLATE_900_LUM);
  return darkRatio > whiteRatio ? "#0f172a" : "#ffffff";
}

/**
 * Returns dark slate `#0f172a` or crisp `#ffffff` by comparing exact WCAG 2.1
 * contrast ratios so text/icons on primary buttons stay legible in both Light & Dark mode.
 */
export function getContrastTextColor(color: string): "#0f172a" | "#ffffff" {
  const rgb = parseColorToRgb(color);
  if (!rgb) return "#0f172a";
  return pickAccessibleForeground(rgb[0], rgb[1], rgb[2]);
}

/**
 * Computes the exact 180-degree opposite (complementary) color via Hex -> HSL -> +180deg -> Hex,
 * and returns a high-contrast foreground (`#FFFFFF` or `#0F172A`) based on luminance.
 */
export function getComplementaryColor(hex: string): {
  backgroundColor: string;
  color: "#FFFFFF" | "#0F172A";
} {
  const clean = (hex || "").trim();
  let r = 24;
  let g = 24;
  let b = 27;

  const shortHex = /^#([0-9a-fA-F]{3})$/.exec(clean);
  const fullHex = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(clean);
  const rgbMatch = /^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)/i.exec(clean);

  if (shortHex) {
    r = parseInt(shortHex[1][0] + shortHex[1][0], 16);
    g = parseInt(shortHex[1][1] + shortHex[1][1], 16);
    b = parseInt(shortHex[1][2] + shortHex[1][2], 16);
  } else if (fullHex) {
    r = parseInt(fullHex[1].slice(0, 2), 16);
    g = parseInt(fullHex[1].slice(2, 4), 16);
    b = parseInt(fullHex[1].slice(4, 6), 16);
  } else if (rgbMatch) {
    r = Math.min(255, Math.max(0, Number(rgbMatch[1])));
    g = Math.min(255, Math.max(0, Number(rgbMatch[2])));
    b = Math.min(255, Math.max(0, Number(rgbMatch[3])));
  }

  const rNorm = r / 255;
  const gNorm = g / 255;
  const bNorm = b / 255;

  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;

  let h = 0;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  if (delta !== 0) {
    if (max === rNorm) {
      h = 60 * (((gNorm - bNorm) / delta) % 6);
    } else if (max === gNorm) {
      h = 60 * ((bNorm - rNorm) / delta + 2);
    } else {
      h = 60 * ((rNorm - gNorm) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  // Rotate Hue 180 degrees to find exact complementary hue
  const compHue = (h + 180) % 360;
  // For pure grayscale store colors (s === 0), invert lightness so the bar clearly stands out
  const compS = s;
  const compL = s === 0 ? (l < 0.5 ? 0.94 : 0.16) : l;

  const c = (1 - Math.abs(2 * compL - 1)) * compS;
  const x = c * (1 - Math.abs(((compHue / 60) % 2) - 1));
  const m = compL - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (compHue < 60) {
    rPrime = c;
    gPrime = x;
  } else if (compHue < 120) {
    rPrime = x;
    gPrime = c;
  } else if (compHue < 180) {
    gPrime = c;
    bPrime = x;
  } else if (compHue < 240) {
    gPrime = x;
    bPrime = c;
  } else if (compHue < 300) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  const outR = Math.round((rPrime + m) * 255);
  const outG = Math.round((gPrime + m) * 255);
  const outB = Math.round((bPrime + m) * 255);

  const toHex = (val: number) =>
    Math.min(255, Math.max(0, val)).toString(16).padStart(2, "0");

  const compHex = `#${toHex(outR)}${toHex(outG)}${toHex(outB)}`.toUpperCase();
  const luminance = (0.299 * outR + 0.587 * outG + 0.114 * outB) / 255;

  return {
    backgroundColor: compHex,
    color: luminance >= 0.58 ? "#0F172A" : "#FFFFFF",
  };
}

/**
 * Formats the prefix of `store.subdomain` (before the first `.`) in Title Case.
 * Example: "deshbajar.mastarstore.com" -> "Deshbajar", "dhaka-mart.mastarstore.com" -> "Dhaka Mart".
 */
export function formatSubdomainTitleCase(subdomain: string): string {
  const trimmed = subdomain.trim();
  if (!trimmed) return "";
  const prefix = trimmed.split(".")[0]?.trim() || "";
  if (!prefix) return "";
  return prefix
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Extracts the tenant slug prefix if hostname ends with `.mastarstore.com` (or a legacy tenant suffix).
 * Example: "deshbajar.mastarstore.com" -> "deshbajar".
 */
export function extractSubdomainSlug(hostname: string): string | null {
  const cleanHost = hostname.trim().toLowerCase().replace(/:\d+$/, "");
  const matchedSuffix = [TENANT_ROOT_SUFFIX, ...LEGACY_TENANT_SUFFIXES].find((s) =>
    cleanHost.endsWith(s)
  );
  if (!matchedSuffix) return null;
  const prefix = cleanHost.slice(0, -matchedSuffix.length).trim();
  if (!prefix || prefix === "www") return null;
  return prefix;
}

export interface CachedStoreTheme {
  id: string;
  slug: string;
  name: string;
  logoUrl?: string;
  primaryColor: string;
  themePreset?: StorefrontThemePresetId;
  announcementText?: string;
}

export function resolveCurrentTenantSlugKey(): string {
  if (typeof window === "undefined") return "default";
  try {
    const params = new URLSearchParams(window.location.search);
    const storeSlug = params.get("store")?.trim().toLowerCase();
    if (storeSlug) {
      return storeSlug.endsWith(TENANT_ROOT_SUFFIX)
        ? storeSlug.slice(0, -TENANT_ROOT_SUFFIX.length)
        : storeSlug.split(".")[0] || storeSlug;
    }
    const storeId = params.get("store_id")?.trim();
    if (storeId) return storeId;
    const hostSlug = extractSubdomainSlug(window.location.hostname);
    if (hostSlug) return hostSlug;
  } catch {
    // ignore URL parse error
  }
  return "default";
}

function getThemeCacheKey(slugKey: string): string {
  const clean = slugKey.trim().toLowerCase() || "default";
  return `mastar_store_theme_${clean}`;
}

export function readCachedStoreTheme(slugKey?: string): CachedStoreTheme | null {
  if (typeof window === "undefined") return null;
  const resolvedKey = slugKey || resolveCurrentTenantSlugKey();
  try {
    const raw = localStorage.getItem(getThemeCacheKey(resolvedKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedStoreTheme>;
    const validColor = sanitizeThemeColor(parsed.primaryColor);
    if (!validColor) return null;
    return {
      id: typeof parsed.id === "string" ? parsed.id : "",
      slug: typeof parsed.slug === "string" ? parsed.slug : resolvedKey,
      name: typeof parsed.name === "string" ? parsed.name : "",
      logoUrl:
        typeof parsed.logoUrl === "string" && parsed.logoUrl.trim()
          ? parsed.logoUrl.trim()
          : undefined,
      primaryColor: validColor,
      themePreset: sanitizeThemePresetId(parsed.themePreset),
      announcementText:
        typeof parsed.announcementText === "string"
          ? parsed.announcementText
          : undefined,
    };
  } catch {
    return null;
  }
}

export function cleanupRenamedStoreThemeCache(
  storeId: string,
  oldSlug?: string | null,
  newSlug?: string | null
): void {
  if (typeof window === "undefined") return;
  const cleanId = storeId.trim();
  const cleanOld = oldSlug?.trim().toLowerCase() || "";
  const cleanNew = newSlug?.trim().toLowerCase() || "";
  try {
    if (cleanOld && cleanOld !== cleanNew) {
      localStorage.removeItem(getThemeCacheKey(cleanOld));
    }
    if (cleanId) {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith("mastar_store_theme_")) continue;
        if (cleanNew && key === getThemeCacheKey(cleanNew)) continue;
        if (key === getThemeCacheKey(cleanId)) continue;
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || "{}") as {
            id?: string;
            slug?: string;
          };
          if (
            parsed.id === cleanId &&
            cleanNew &&
            (parsed.slug || "").trim().toLowerCase() !== cleanNew
          ) {
            toRemove.push(key);
          }
        } catch {
          // ignore malformed entry
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // ignore storage errors
  }
}

export function writeCachedStoreTheme(
  store: StoreInfo,
  extraSlugKeys: (string | null | undefined)[] = []
): void {
  if (typeof window === "undefined") return;
  const validColor = sanitizeThemeColor(store.primaryColor);
  if (!validColor) return;

  cleanupRenamedStoreThemeCache(store.id, null, store.slug);

  const payload: CachedStoreTheme = {
    id: store.id,
    slug: store.slug,
    name: store.name,
    logoUrl: store.logoUrl,
    primaryColor: validColor,
    themePreset: sanitizeThemePresetId(store.themePreset),
    announcementText: store.announcementText,
  };

  const keys = new Set<string>();
  const addKey = (raw: string | null | undefined) => {
    const clean = raw?.trim().toLowerCase();
    if (!clean) return;
    keys.add(clean);
  };

  addKey(resolveCurrentTenantSlugKey());
  addKey(store.slug);
  addKey(store.id);
  extraSlugKeys.forEach(addKey);

  try {
    const serialized = JSON.stringify(payload);
    keys.forEach((k) => {
      localStorage.setItem(getThemeCacheKey(k), serialized);
    });
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeToStoreUpdates(
  storeId: string,
  onUpdate: (nextStore: StoreInfo) => void
): () => void {
  const cleanId = storeId.trim();
  if (!supabase || !cleanId) return () => {};

  const channel = supabase
    .channel(`store-live-sync-${cleanId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "stores",
        filter: `id=eq.${cleanId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (row && typeof row === "object") {
          onUpdate(normalizeSupabaseStore(row, cleanId));
        }
      }
    )
    .subscribe();

  return () => {
    if (supabase) {
      void supabase.removeChannel(channel);
    }
  };
}

export function resolveDarkModeBrandColor(color: string): {
  bg: string;
  hover: string;
  fg: "#0f172a" | "#111113" | "#ffffff";
} {
  const hex = (color || "").trim() || DEFAULT_FALLBACK_THEME_COLOR;
  const rgb = parseColorToRgb(hex);

  if (!rgb) {
    return {
      bg: hex,
      hover: `color-mix(in srgb, ${hex} 88%, white)`,
      fg: getContrastTextColor(hex),
    };
  }

  const [r, g, b] = rgb;
  const relLum = getRelativeLuminance(r, g, b);
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const saturation = maxC === 0 ? 0 : (maxC - minC) / maxC;

  // Very dark near-neutral brand accents (e.g. Nordic #111113, Kinetic #0F0F10)
  // invert to crisp off-white ink on dark canvases for accessible contrast.
  if (relLum < 0.09 && saturation < 0.25) {
    return {
      bg: "#f4f4f5",
      hover: "#e4e4e7",
      fg: "#111113",
    };
  }

  // Dark chromatic brand accents (e.g. Precision Tech #1E40AF) lighten softly
  // so borders, rings, and buttons remain clearly legible against dark surfaces.
  if (relLum < 0.14) {
    const mixWhite = (channel: number, factor: number) =>
      Math.round(channel + (255 - channel) * factor);
    const lr = mixWhite(r, 0.42);
    const lg = mixWhite(g, 0.42);
    const lb = mixWhite(b, 0.42);
    const darkHex = `#${lr.toString(16).padStart(2, "0")}${lg
      .toString(16)
      .padStart(2, "0")}${lb.toString(16).padStart(2, "0")}`;
    const fg = pickAccessibleForeground(lr, lg, lb);
    const hoverMix = fg === "#0f172a" ? "white" : "black";
    return {
      bg: darkHex,
      hover: `color-mix(in srgb, ${darkHex} 88%, ${hoverMix})`,
      fg,
    };
  }

  const fg = pickAccessibleForeground(r, g, b);
  // Keep hover state contrast strong and visually distinct:
  // lift dark-fg colors slightly toward white (unless near-white), darken white-fg colors.
  const hover =
    fg === "#0f172a"
      ? relLum > 0.85
        ? `color-mix(in srgb, ${hex} 90%, black)`
        : `color-mix(in srgb, ${hex} 88%, white)`
      : `color-mix(in srgb, ${hex} 88%, black)`;

  return {
    bg: hex,
    hover,
    fg,
  };
}

export function applyStoreThemeCssVariables(
  primaryColor?: string,
  storeName?: string,
  themePreset?: StorefrontThemePresetId
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const preset = applyStorefrontPreset(themePreset);
  const validColor = sanitizeThemeColor(primaryColor) || preset.defaultPrimary;
  if (validColor) {
    const fgColor = getContrastTextColor(validColor);
    const lightRgb = parseColorToRgb(validColor);
    const lightLum = lightRgb
      ? getRelativeLuminance(lightRgb[0], lightRgb[1], lightRgb[2])
      : 0;
    const lightHover =
      fgColor === "#0f172a" && lightLum <= 0.85
        ? `color-mix(in srgb, ${validColor} 88%, white)`
        : `color-mix(in srgb, ${validColor} 88%, black)`;
    const darkTokens = resolveDarkModeBrandColor(validColor);

    root.style.setProperty("--store-primary-light", validColor);
    root.style.setProperty("--store-primary-light-hover", lightHover);
    root.style.setProperty("--store-primary-light-fg", fgColor);

    root.style.setProperty("--store-primary-dark", darkTokens.bg);
    root.style.setProperty("--store-primary-dark-hover", darkTokens.hover);
    root.style.setProperty("--store-primary-dark-fg", darkTokens.fg);

    // Remove legacy single-mode inline overrides so html.dark switches instantly
    root.style.removeProperty("--store-primary");
    root.style.removeProperty("--store-primary-hover");
    root.style.removeProperty("--store-primary-fg");

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", validColor);
    }
  }

  const displayTitle = storeName?.trim();
  if (displayTitle) {
    document.title = displayTitle;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) {
      ogTitle.setAttribute("content", displayTitle);
    }
  }
}

export function getProductImageUrl(
  product:
    | Pick<Product, "image_url" | "image" | "images">
    | { image_url?: string; image?: string; images?: string[] }
    | null
    | undefined
): string {
  if (!product) return "";
  const direct =
    (typeof product.image_url === "string" && product.image_url.trim()) ||
    (typeof product.image === "string" && product.image.trim()) ||
    "";
  if (direct) return direct;
  if (Array.isArray(product.images)) {
    for (const img of product.images) {
      if (typeof img === "string" && img.trim().length > 0) {
        return img.trim();
      }
    }
  }
  return "";
}

function dedupeStringsCaseInsensitive(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

function parseCategoryList(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return dedupeStringsCaseInsensitive(
      raw.filter((item): item is string => typeof item === "string")
    );
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return dedupeStringsCaseInsensitive(
            parsed.filter((item): item is string => typeof item === "string")
          );
        }
      } catch {
        // fall through to comma split
      }
    }
    return dedupeStringsCaseInsensitive(trimmed.split(","));
  }
  return [];
}

function getRowStoreId(row: Record<string, unknown>): string {
  const raw = row.id ?? row.store_id;
  return raw !== null && raw !== undefined ? String(raw).trim() : "";
}

function isRowStoreActive(row: Record<string, unknown>): boolean {
  if (!row) return false;
  if (row.is_active === false || row.active === false) return false;
  if (typeof row.status === "string") {
    const st = row.status.trim().toLowerCase();
    if (st === "inactive" || st === "suspended" || st === "archived" || st === "deleted") {
      return false;
    }
  }
  return true;
}

function rowMatchesSlug(row: Record<string, unknown>, rawSlug: string): boolean {
  const cleanInput = rawSlug.trim().toLowerCase();
  if (!cleanInput) return false;

  const baseSlug = cleanInput.endsWith(TENANT_ROOT_SUFFIX)
    ? cleanInput.slice(0, -TENANT_ROOT_SUFFIX.length)
    : cleanInput.split(".")[0];
  const fullSubdomain = `${baseSlug}${TENANT_ROOT_SUFFIX}`;

  const subdomain =
    typeof row.subdomain === "string" ? row.subdomain.trim().toLowerCase() : "";
  if (subdomain) {
    if (
      subdomain === fullSubdomain ||
      subdomain === cleanInput ||
      subdomain === baseSlug ||
      subdomain.startsWith(`${baseSlug}.`)
    ) {
      return true;
    }
  }

  const slug =
    typeof row.slug === "string"
      ? row.slug.trim().toLowerCase()
      : typeof row.store_slug === "string"
      ? row.store_slug.trim().toLowerCase()
      : "";
  if (slug && (slug === baseSlug || slug === cleanInput)) {
    return true;
  }

  return false;
}

function getRowTimestamp(row: Record<string, unknown>): number {
  const created =
    typeof row.created_at === "string" ? Date.parse(row.created_at) : NaN;
  if (!Number.isNaN(created)) return created;
  const updated =
    typeof row.updated_at === "string" ? Date.parse(row.updated_at) : NaN;
  if (!Number.isNaN(updated)) return updated;
  return 0;
}

function sortRowsNewestFirst(
  rows: Record<string, unknown>[]
): Record<string, unknown>[] {
  return rows
    .map((row, idx) => ({ row, idx, ts: getRowTimestamp(row) }))
    .sort((a, b) => {
      if (b.ts !== a.ts) return b.ts - a.ts;
      return b.idx - a.idx;
    })
    .map((item) => item.row);
}

function isRowProductActive(row: Record<string, unknown>): boolean {
  if (!row) return false;
  if (row.is_active === false || row.active === false) return false;
  if (typeof row.status === "string") {
    const status = row.status.trim().toLowerCase();
    if (
      status === "archived" ||
      status === "inactive" ||
      status === "draft" ||
      status === "deleted"
    ) {
      return false;
    }
  }
  return true;
}

export function normalizeSupabaseStore(
  row: Record<string, unknown> | null,
  fallbackStoreId = ""
): StoreInfo {
  if (!row) {
    return {
      ...DEFAULT_STORE_SETTINGS,
      id: fallbackStoreId,
      primaryColor: DEFAULT_FALLBACK_THEME_COLOR,
    };
  }

  const settingsObj = parseJsonIfString<Record<string, unknown>>(row.settings, {});
  const themeObj = parseJsonIfString<Record<string, unknown>>(
    row.theme ?? settingsObj?.theme,
    {}
  );
  const deliveryObj = parseJsonIfString<Record<string, unknown>>(
    row.delivery_fees ??
      row.delivery_charges ??
      settingsObj?.delivery_fees ??
      settingsObj?.deliveryFees ??
      settingsObj?.delivery_charges,
    {}
  );

  const id = getRowStoreId(row) || fallbackStoreId;
  const subdomain = pickString(row.subdomain, settingsObj?.subdomain);
  const slug =
    pickString(row.slug, row.store_slug, settingsObj?.slug) ||
    (subdomain ? subdomain.split(".")[0] : "");

  // Prefer explicit store name saved in DB; only fall back to subdomain title case if blank
  const subdomainTitleName = formatSubdomainTitleCase(subdomain);
  const name =
    pickString(
      row.name,
      row.store_name,
      row.shop_name,
      row.business_name,
      row.title,
      settingsObj?.name,
      settingsObj?.store_name,
      settingsObj?.storeName
    ) || subdomainTitleName;

  const logoUrl =
    pickString(
      row.logo_url,
      row.logo,
      row.avatar_url,
      row.brand_logo,
      row.store_logo,
      settingsObj?.logo_url,
      settingsObj?.logo
    ) || undefined;

  const bannerUrl =
    pickString(
      row.banner_url,
      row.banner,
      row.hero_banner_url,
      row.cover_image_url,
      settingsObj?.banner_url
    ) || undefined;

  const bannerTitle =
    pickString(
      row.banner_title,
      row.hero_title,
      settingsObj?.banner_title
    ) || undefined;

  const bannerSubtitle =
    pickString(
      row.banner_subtitle,
      row.hero_subtitle,
      settingsObj?.banner_subtitle
    ) || undefined;

  const announcementText = pickString(
    row.announcement_text,
    row.announcement,
    settingsObj?.announcement_text
  );

  const rawAnnouncementDir = pickString(
    row.announcement_direction,
    settingsObj?.announcement_direction
  ).toLowerCase();
  const announcementDirection: AnnouncementDirection =
    rawAnnouncementDir === "rtl" ||
    rawAnnouncementDir === "right_to_left" ||
    rawAnnouncementDir === "left"
      ? "rtl"
      : rawAnnouncementDir === "ltr" ||
        rawAnnouncementDir === "left_to_right" ||
        rawAnnouncementDir === "right"
      ? "ltr"
      : "static";

  const parseBannerArray = (raw: unknown, prefix: string): StoreBanner[] => {
    const parsed = parseJsonIfString<unknown>(raw, []);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, idx): StoreBanner | null => {
        if (typeof item === "string" && item.trim()) {
          return {
            id: `${prefix}-${idx + 1}`,
            title: bannerTitle || name,
            subtitle: bannerSubtitle,
            image: item.trim(),
          };
        }
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          if (obj.is_active === false || obj.active === false || obj.visible === false) {
            return null;
          }
          const normalized = normalizeSupabaseBanner({
            id: `${prefix}-${idx + 1}`,
            ...obj,
          });
          if (normalized.image || normalized.title) return normalized;
        }
        return null;
      })
      .filter((b): b is StoreBanner => b !== null);
  };

  const rawHeroBannersSource = parseJsonIfString<unknown>(
    row.hero_banners ?? settingsObj?.hero_banners,
    undefined
  );
  const heroBanners = Array.isArray(rawHeroBannersSource)
    ? parseBannerArray(rawHeroBannersSource, "hero-banner")
    : undefined;
  const storeBanners = parseBannerArray(
    row.banners ?? settingsObj?.banners,
    "store-banner"
  );

  const rawIntervalSec = pickOptionalNumber(
    row.hero_banner_interval_sec,
    row.hero_interval_sec,
    row.banner_interval_sec,
    settingsObj?.hero_banner_interval_sec,
    settingsObj?.heroBannerIntervalSec
  );
  const heroBannerIntervalSec =
    rawIntervalSec !== null && rawIntervalSec > 0
      ? Math.max(2, Math.min(30, rawIntervalSec))
      : 5;

  const rawCustomSections = parseJsonIfString<unknown>(
    row.custom_sections ?? settingsObj?.custom_sections,
    []
  );
  const customSections: CustomHomepageSection[] = Array.isArray(rawCustomSections)
    ? rawCustomSections
        .map((item, idx): CustomHomepageSection | null => {
          if (!item || typeof item !== "object") return null;
          const obj = item as Record<string, unknown>;
          const visible =
            obj.visible !== false &&
            obj.active !== false &&
            obj.enabled !== false &&
            obj.is_active !== false &&
            obj.is_visible !== false &&
            obj.hidden !== true;
          if (!visible) return null;
          const title = pickString(obj.title, obj.name, obj.heading);
          if (!title) return null;
          const subtitle = pickString(obj.subtitle, obj.description, obj.subheading) || undefined;
          const rawLayout = pickString(obj.layout, obj.display_style, obj.view).toLowerCase();
          const layout: "horizontal" | "grid" =
            rawLayout === "grid" ? "grid" : "horizontal";
          const rawProductIds = parseJsonIfString<unknown>(
            obj.product_ids ?? obj.productIds ?? obj.products,
            []
          );
          const productIds = Array.isArray(rawProductIds)
            ? rawProductIds
                .map((pid) =>
                  typeof pid === "string"
                    ? pid.trim()
                    : pid && typeof pid === "object"
                    ? pickString((pid as Record<string, unknown>).id)
                    : String(pid ?? "").trim()
                )
                .filter((pid) => pid.length > 0)
            : [];
          return {
            id: pickString(obj.id, obj.key, obj.slug) || `custom-sec-${idx + 1}`,
            title,
            subtitle,
            layout,
            productIds,
            visible,
          };
        })
        .filter((s): s is CustomHomepageSection => s !== null)
    : [];

  const customCategories = parseCategoryList(
    row.custom_categories ?? settingsObj?.custom_categories
  );
  const storeCategories = parseCategoryList(
    row.category ?? settingsObj?.category
  );

  const tagline = pickString(
    row.tagline,
    settingsObj?.tagline
  );

  const domain =
    pickString(
      row.custom_domain,
      row.domain,
      row.subdomain,
      settingsObj?.custom_domain
    ) || undefined;

  const whatsappNumber = pickString(
    row.whatsapp_number,
    row.whatsapp,
    settingsObj?.whatsapp_number
  );

  const supportPhone = pickString(
    row.whatsapp_number,
    row.support_phone,
    row.phone,
    row.phone_number,
    row.contact_phone,
    settingsObj?.whatsapp_number,
    settingsObj?.support_phone
  );

  const supportEmail = pickString(
    row.support_email,
    row.email,
    row.contact_email,
    settingsObj?.support_email,
    settingsObj?.supportEmail
  );

  const address = pickString(
    row.address,
    row.store_address,
    row.business_address,
    settingsObj?.address
  );

  const rawPaymentConfig = parseJsonIfString<Record<string, unknown>>(
    row.payment_config ?? settingsObj?.payment_config,
    {}
  );

  const bkashMerchant = pickString(
    rawPaymentConfig?.bkash_number,
    rawPaymentConfig?.bkashNumber,
    rawPaymentConfig?.bkash_merchant,
    rawPaymentConfig?.bkash,
    row.bkash_number,
    row.bkash_merchant,
    row.bkash,
    settingsObj?.bkash_number
  );

  const nagadMerchant = pickString(
    rawPaymentConfig?.nagad_number,
    rawPaymentConfig?.nagadNumber,
    rawPaymentConfig?.nagad_merchant,
    rawPaymentConfig?.nagad,
    row.nagad_number,
    row.nagad_merchant,
    row.nagad,
    settingsObj?.nagad_number
  );

  const parseOptionalBool = (val: unknown): boolean | undefined => {
    if (typeof val === "boolean") return val;
    if (typeof val === "string") {
      const lower = val.trim().toLowerCase();
      if (lower === "true" || lower === "1" || lower === "yes") return true;
      if (lower === "false" || lower === "0" || lower === "no") return false;
    }
    return undefined;
  };

  const rawBkashFlag = parseOptionalBool(
    rawPaymentConfig?.bkash_enabled ?? rawPaymentConfig?.bkashEnabled
  );
  const rawNagadFlag = parseOptionalBool(
    rawPaymentConfig?.nagad_enabled ?? rawPaymentConfig?.nagadEnabled
  );

  const deliveryInsideDhaka = pickOptionalNumber(
    row.delivery_inside_dhaka,
    row.inside_dhaka_fee,
    row.inside_dhaka_charge,
    row.delivery_fee_inside_dhaka,
    row.delivery_charge_inside_dhaka,
    deliveryObj?.inside_dhaka,
    deliveryObj?.insideDhaka,
    settingsObj?.delivery_inside_dhaka
  );

  const deliveryOutsideDhaka = pickOptionalNumber(
    row.delivery_outside_dhaka,
    row.outside_dhaka_fee,
    row.outside_dhaka_charge,
    row.delivery_fee_outside_dhaka,
    row.delivery_charge_outside_dhaka,
    deliveryObj?.outside_dhaka,
    deliveryObj?.outsideDhaka,
    settingsObj?.delivery_outside_dhaka
  );

  const deliveryInsideDays =
    pickString(
      row.delivery_inside_days,
      row.inside_dhaka_days,
      deliveryObj?.inside_days,
      deliveryObj?.delivery_inside_days,
      settingsObj?.delivery_inside_days
    ) || undefined;

  const deliveryOutsideDays =
    pickString(
      row.delivery_outside_days,
      row.outside_dhaka_days,
      deliveryObj?.outside_days,
      deliveryObj?.delivery_outside_days,
      settingsObj?.delivery_outside_days
    ) || undefined;

  const deliveryTimeInside =
    deliveryInsideDays ||
    pickString(
      row.delivery_time_inside,
      row.inside_dhaka_time,
      row.delivery_inside_time,
      deliveryObj?.time_inside,
      deliveryObj?.inside_time,
      deliveryObj?.delivery_time_inside,
      settingsObj?.delivery_time_inside
    ) ||
    undefined;

  const deliveryTimeOutside =
    deliveryOutsideDays ||
    pickString(
      row.delivery_time_outside,
      row.outside_dhaka_time,
      row.delivery_outside_time,
      deliveryObj?.time_outside,
      deliveryObj?.outside_time,
      deliveryObj?.delivery_time_outside,
      settingsObj?.delivery_time_outside
    ) ||
    undefined;

  const rawCustomAreas = parseJsonIfString<unknown>(
    row.custom_delivery_areas ??
      row.delivery_areas ??
      deliveryObj?.custom_delivery_areas ??
      deliveryObj?.custom_areas ??
      settingsObj?.custom_delivery_areas,
    []
  );
  const customDeliveryAreas: CustomDeliveryArea[] = [];
  if (Array.isArray(rawCustomAreas)) {
    rawCustomAreas.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const obj = item as Record<string, unknown>;
      const areaName = pickString(
        obj.name,
        obj.area,
        obj.area_name,
        obj.zone,
        obj.title,
        obj.label
      );
      const areaCharge = pickOptionalNumber(
        obj.charge,
        obj.fee,
        obj.delivery_charge,
        obj.delivery_fee,
        obj.price,
        obj.amount
      );
      if (areaName && areaCharge !== null && areaCharge >= 0) {
        customDeliveryAreas.push({
          id: pickString(obj.id) || `area-${idx + 1}`,
          name: areaName,
          charge: areaCharge,
        });
      }
    });
  } else if (rawCustomAreas && typeof rawCustomAreas === "object") {
    Object.entries(rawCustomAreas as Record<string, unknown>).forEach(
      ([areaName, rawFee], idx) => {
        const fee = pickOptionalNumber(rawFee);
        if (areaName.trim() && fee !== null && fee >= 0) {
          customDeliveryAreas.push({
            id: `area-${idx + 1}`,
            name: areaName.trim(),
            charge: fee,
          });
        }
      }
    );
  }

  const rawAdvanceEnabled = parseOptionalBool(
    row.advance_payment_enabled ??
      row.advance_enabled ??
      rawPaymentConfig?.advance_payment_enabled ??
      rawPaymentConfig?.advance_enabled ??
      rawPaymentConfig?.advanceEnabled ??
      settingsObj?.advance_payment_enabled
  );

  const rawAdvanceAmount = pickOptionalNumber(
    row.advance_discount_amount,
    row.advance_payment_discount,
    row.advance_discount,
    rawPaymentConfig?.advance_discount_amount,
    rawPaymentConfig?.advance_discount,
    rawPaymentConfig?.advanceDiscount,
    settingsObj?.advance_discount_amount,
    settingsObj?.advance_payment_discount
  );
  const advanceDiscountAmount = rawAdvanceAmount !== null && rawAdvanceAmount > 0 ? rawAdvanceAmount : 0;

  const rawAdvanceType = pickString(
    row.advance_discount_type,
    row.advance_payment_discount_type,
    rawPaymentConfig?.advance_discount_type,
    rawPaymentConfig?.advanceDiscountType,
    rawPaymentConfig?.discount_type,
    settingsObj?.advance_discount_type
  ).toLowerCase();
  const advanceDiscountType: "fixed" | "percent" =
    rawAdvanceType === "percent" ||
    rawAdvanceType === "percentage" ||
    rawAdvanceType === "%"
      ? "percent"
      : "fixed";

  const advancePaymentEnabled =
    rawAdvanceEnabled !== undefined
      ? rawAdvanceEnabled
      : Boolean(
          (rawBkashFlag === true || rawNagadFlag === true || bkashMerchant || nagadMerchant) &&
            advanceDiscountAmount > 0
        );

  const rawFreeCancelEnabled = parseOptionalBool(
    row.free_cancel_enabled ??
      row.freeCancelEnabled ??
      settingsObj?.free_cancel_enabled ??
      settingsObj?.freeCancelEnabled
  );
  const freeCancelEnabled = rawFreeCancelEnabled !== false;

  const rawFreeCancelHours = pickOptionalNumber(
    row.free_cancel_hours,
    row.freeCancelHours,
    row.cancel_window_hours,
    settingsObj?.free_cancel_hours,
    settingsObj?.freeCancelHours
  );
  const freeCancelHours =
    rawFreeCancelHours !== null && rawFreeCancelHours > 0
      ? Math.round(rawFreeCancelHours)
      : 12;

  const codEnabled =
    parseOptionalBool(
      row.cod_enabled ??
        row.codEnabled ??
        rawPaymentConfig?.cod_enabled ??
        rawPaymentConfig?.codEnabled ??
        settingsObj?.cod_enabled
    ) !== false;

  const rawMobileBankingAccounts = parseJsonIfString<unknown>(
    row.mobile_banking_accounts ??
      rawPaymentConfig?.mobile_banking_accounts ??
      rawPaymentConfig?.mobileBankingAccounts ??
      settingsObj?.mobile_banking_accounts,
    []
  );
  const mobileBankingAccounts: MobileBankingAccount[] = [];
  if (Array.isArray(rawMobileBankingAccounts)) {
    rawMobileBankingAccounts.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const obj = item as Record<string, unknown>;
      if (obj.enabled === false || obj.is_active === false || obj.active === false) {
        return;
      }
      const provider = pickString(obj.provider, obj.name, obj.method, obj.wallet, obj.label);
      const number = pickString(obj.number, obj.account_number, obj.phone, obj.merchant_number);
      if (!provider || !number) return;
      mobileBankingAccounts.push({
        id: pickString(obj.id) || `mb-${idx + 1}`,
        provider,
        number,
        accountType: pickString(obj.account_type, obj.accountType, obj.type) || undefined,
        instruction: pickString(obj.instruction, obj.instructions, obj.note) || undefined,
      });
    });
  }

  // Fallback: map legacy bkash/nagad/rocket/upay columns if mobile_banking_accounts array is empty
  if (mobileBankingAccounts.length === 0) {
    const rocketNumber = pickString(
      rawPaymentConfig?.rocket_number,
      rawPaymentConfig?.rocketNumber,
      rawPaymentConfig?.rocket,
      row.rocket_number,
      row.rocket,
      settingsObj?.rocket_number
    );
    const upayNumber = pickString(
      rawPaymentConfig?.upay_number,
      rawPaymentConfig?.upayNumber,
      rawPaymentConfig?.upay,
      row.upay_number,
      row.upay,
      settingsObj?.upay_number
    );
    if (bkashMerchant && rawBkashFlag !== false) {
      mobileBankingAccounts.push({
        id: "mb-bkash",
        provider: "bKash",
        number: bkashMerchant,
        accountType: pickString(rawPaymentConfig?.bkash_type, rawPaymentConfig?.bkashType) || undefined,
        instruction: pickString(rawPaymentConfig?.bkash_instruction) || undefined,
      });
    }
    if (nagadMerchant && rawNagadFlag !== false) {
      mobileBankingAccounts.push({
        id: "mb-nagad",
        provider: "Nagad",
        number: nagadMerchant,
        accountType: pickString(rawPaymentConfig?.nagad_type, rawPaymentConfig?.nagadType) || undefined,
        instruction: pickString(rawPaymentConfig?.nagad_instruction) || undefined,
      });
    }
    if (rocketNumber) {
      mobileBankingAccounts.push({
        id: "mb-rocket",
        provider: "Rocket",
        number: rocketNumber,
        accountType: pickString(rawPaymentConfig?.rocket_type) || undefined,
        instruction: pickString(rawPaymentConfig?.rocket_instruction) || undefined,
      });
    }
    if (upayNumber) {
      mobileBankingAccounts.push({
        id: "mb-upay",
        provider: "Upay",
        number: upayNumber,
        accountType: pickString(rawPaymentConfig?.upay_type) || undefined,
        instruction: pickString(rawPaymentConfig?.upay_instruction) || undefined,
      });
    }
  }

  const rawMobileBankingEnabled = parseOptionalBool(
    row.mobile_banking_enabled ??
      row.mobileBankingEnabled ??
      rawPaymentConfig?.mobile_banking_enabled ??
      rawPaymentConfig?.mobileBankingEnabled ??
      settingsObj?.mobile_banking_enabled
  );
  const mobileBankingEnabled =
    rawMobileBankingEnabled === true && mobileBankingAccounts.length > 0;

  const rawBankAccounts = parseJsonIfString<unknown>(
    row.bank_accounts ??
      row.bank_payment_accounts ??
      rawPaymentConfig?.bank_accounts ??
      rawPaymentConfig?.bankAccounts ??
      settingsObj?.bank_accounts,
    []
  );
  const bankAccounts: BankAccountInfo[] = [];
  if (Array.isArray(rawBankAccounts)) {
    rawBankAccounts.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const obj = item as Record<string, unknown>;
      if (obj.enabled === false || obj.is_active === false || obj.active === false) {
        return;
      }
      const bankName = pickString(obj.bank_name, obj.bankName, obj.bank, obj.name);
      const accountNumber = pickString(obj.account_number, obj.accountNumber, obj.number, obj.ac_no);
      const accountName = pickString(obj.account_name, obj.accountName, obj.holder_name, obj.holder) || name;
      if (!bankName || !accountNumber) return;
      bankAccounts.push({
        id: pickString(obj.id) || `bank-${idx + 1}`,
        bankName,
        accountName,
        accountNumber,
        branch: pickString(obj.branch, obj.branch_name, obj.branchName) || undefined,
        routingNumber: pickString(obj.routing_number, obj.routingNumber, obj.routing) || undefined,
        instruction: pickString(obj.instruction, obj.instructions, obj.note) || undefined,
      });
    });
  }

  const rawBankPaymentEnabled = parseOptionalBool(
    row.bank_payment_enabled ??
      row.bankPaymentEnabled ??
      rawPaymentConfig?.bank_payment_enabled ??
      rawPaymentConfig?.bankPaymentEnabled ??
      settingsObj?.bank_payment_enabled
  );
  const bankPaymentEnabled =
    rawBankPaymentEnabled === true && bankAccounts.length > 0;

  const paymentConfig: StorePaymentConfig = {
    codEnabled,
    bkashEnabled:
      rawBkashFlag !== undefined ? rawBkashFlag : Boolean(bkashMerchant),
    nagadEnabled:
      rawNagadFlag !== undefined ? rawNagadFlag : Boolean(nagadMerchant),
    bkashNumber: bkashMerchant,
    nagadNumber: nagadMerchant,
  };

  const rawPayStorefront = parseJsonIfString<Record<string, unknown>>(
    rawPaymentConfig?.storefront,
    {}
  );

  const themePreset: StorefrontThemePresetId =
    sanitizeThemePresetId(
      pickString(
        row.theme_preset,
        row.themePreset,
        themeObj?.preset,
        themeObj?.theme_preset,
        themeObj?.themePreset,
        rawPayStorefront?.theme_preset,
        rawPayStorefront?.themePreset,
        settingsObj?.theme_preset,
        settingsObj?.themePreset
      )
    ) ?? DEFAULT_THEME_PRESET_ID;

  const resolvedPreset = resolveEffectiveThemePreset(themePreset);

  const primaryColor =
    sanitizeThemeColor(
      pickString(
        row.primary_color,
        row.theme_color,
        row.brand_color,
        row.color,
        row.accent_color,
        themeObj?.primary_color,
        themeObj?.primaryColor,
        themeObj?.theme_color,
        settingsObj?.primary_color,
        settingsObj?.primaryColor,
        settingsObj?.theme_color
      )
    ) || resolvedPreset.defaultPrimary || DEFAULT_FALLBACK_THEME_COLOR;

  const rawPolicies = parseJsonIfString<Record<string, unknown>>(
    row.store_policies ?? settingsObj?.store_policies,
    {}
  );

  const rawReturnEnabled =
    row.return_policy_enabled ??
    row.returnPolicyEnabled ??
    settingsObj?.return_policy_enabled ??
    settingsObj?.returnPolicyEnabled;
  const returnPolicyEnabled =
    rawReturnEnabled === true ||
    (typeof rawReturnEnabled === "string" &&
      rawReturnEnabled.trim().toLowerCase() === "true");

  const customReturnPolicy =
    pickString(
      row.custom_return_policy,
      row.return_policy,
      settingsObj?.custom_return_policy,
      rawPolicies?.return,
      rawPolicies?.return_policy
    ) || undefined;

  const customRefundPolicy =
    pickString(
      row.custom_refund_policy,
      row.refund_policy,
      settingsObj?.custom_refund_policy,
      rawPolicies?.refund,
      rawPolicies?.refund_policy,
      rawPolicies?.return_refund_policy
    ) || undefined;

  const parsedPolicies = {
    terms:
      pickString(
        row.custom_terms_policy,
        rawPolicies?.terms_conditions,
        rawPolicies?.terms,
        rawPolicies?.terms_and_conditions,
        rawPolicies?.termsConditions
      ) || undefined,
    privacy:
      pickString(
        row.custom_privacy_policy,
        rawPolicies?.privacy,
        rawPolicies?.privacy_policy
      ) || undefined,
    shipping:
      pickString(
        row.custom_shipping_policy,
        rawPolicies?.shipping,
        rawPolicies?.shipping_delivery_policy,
        rawPolicies?.shipping_policy,
        rawPolicies?.delivery_policy
      ) || undefined,
    return: customReturnPolicy,
    refund: customRefundPolicy,
  };
  const hasAnyPolicy = Boolean(
    parsedPolicies.terms ||
      parsedPolicies.privacy ||
      parsedPolicies.shipping ||
      parsedPolicies.return ||
      parsedPolicies.refund
  );

  const rawSupportLinks = parseJsonIfString<Record<string, unknown>>(
    row.support_links ?? settingsObj?.support_links,
    {}
  );
  const rawLiveChatVal =
    rawSupportLinks?.live_chat ??
    rawSupportLinks?.liveChat ??
    rawSupportLinks?.chat ??
    row.live_chat_enabled ??
    settingsObj?.live_chat_enabled;
  const liveChatEnabled =
    rawLiveChatVal === true ||
    (typeof rawLiveChatVal === "string" &&
      rawLiveChatVal.trim().length > 0 &&
      rawLiveChatVal.trim().toLowerCase() !== "false" &&
      rawLiveChatVal.trim().toLowerCase() !== "0");

  const marketingObj = parseJsonIfString<Record<string, unknown>>(
    rawPaymentConfig?.marketing,
    {}
  );
  const supportLinks: SupportLinks = {
    customerCare:
      pickString(
        rawSupportLinks?.support_phone,
        rawSupportLinks?.customer_care,
        rawSupportLinks?.customerCare,
        rawSupportLinks?.phone,
        rawSupportLinks?.care,
        row.support_phone
      ) || undefined,
    whatsapp:
      pickString(
        rawSupportLinks?.whatsapp,
        rawSupportLinks?.wa,
        rawSupportLinks?.whatsapp_url,
        whatsappNumber
      ) || undefined,
    facebook:
      pickString(
        rawSupportLinks?.facebook,
        rawSupportLinks?.facebook_page,
        rawSupportLinks?.facebookPage,
        rawSupportLinks?.fb,
        marketingObj?.facebook_url,
        row.facebook_url
      ) || undefined,
    instagram:
      pickString(
        rawSupportLinks?.instagram,
        rawSupportLinks?.instagram_url,
        marketingObj?.instagram_url,
        row.instagram_url
      ) || undefined,
    youtube:
      pickString(
        rawSupportLinks?.youtube,
        rawSupportLinks?.youtube_url,
        marketingObj?.youtube_url,
        row.youtube_url
      ) || undefined,
    messenger:
      pickString(
        rawSupportLinks?.messenger,
        rawSupportLinks?.fb_messenger,
        rawSupportLinks?.messenger_url,
        row.messenger_url
      ) || undefined,
    email:
      pickString(
        rawSupportLinks?.support_email,
        rawSupportLinks?.email,
        rawSupportLinks?.email_support,
        supportEmail
      ) || undefined,
    telegram:
      pickString(
        rawSupportLinks?.telegram,
        rawSupportLinks?.tg,
        rawSupportLinks?.telegram_url,
        row.telegram_number,
        rawSupportLinks?.telegram_number
      ) || undefined,
    liveChat: liveChatEnabled || undefined,
  };
  const telegramNumber =
    pickString(
      row.telegram_number,
      row.telegram,
      rawSupportLinks?.telegram_number,
      rawSupportLinks?.telegram,
      settingsObj?.telegram_number
    ) || undefined;

  const normalizeSectionKey = (raw: unknown): HomepageSectionKey | null => {
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.toLowerCase().startsWith("custom:")) {
      const idPart = trimmed.slice("custom:".length).trim();
      return idPart ? (`custom:${idPart}` as HomepageSectionKey) : null;
    }
    const val = trimmed.toLowerCase().replace(/[\s-]+/g, "_");
    if (["hero", "banner", "banners", "hero_banner", "slider"].includes(val)) {
      return "hero";
    }
    if (["categories", "category", "category_strip", "categories_strip"].includes(val)) {
      return "categories";
    }
    if (["flash_sale", "flash_sales", "flash", "flashsale"].includes(val)) {
      return "flash_sale";
    }
    if (["top_selling", "top_ranking", "topselling", "bestsellers", "best_sellers"].includes(val)) {
      return "top_selling";
    }
    if (["just_for_you", "justforyou", "products", "featured", "all_products"].includes(val)) {
      return "just_for_you";
    }
    return null;
  };

  const parseSectionOrder = (raw: unknown): HomepageSectionConfig[] | undefined => {
    const parsed = parseJsonIfString<unknown>(raw, null);
    if (!parsed) return undefined;

    const entries: HomepageSectionConfig[] = [];
    const seen = new Set<HomepageSectionKey>();

    const pushEntry = (keyRaw: unknown, visible: boolean) => {
      const key = normalizeSectionKey(keyRaw);
      if (!key || seen.has(key)) return;
      seen.add(key);
      entries.push({ key, visible });
    };

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === "string") {
          pushEntry(item, true);
        } else if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          const keyRaw = obj.key ?? obj.id ?? obj.section ?? obj.type ?? obj.name;
          const visible =
            obj.visible !== false &&
            obj.enabled !== false &&
            obj.active !== false &&
            obj.is_visible !== false &&
            obj.is_active !== false &&
            obj.hidden !== true;
          pushEntry(keyRaw, visible);
        }
      }
    } else if (typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.order)) {
        const hiddenSet = new Set(
          Array.isArray(obj.hidden)
            ? obj.hidden.map(normalizeSectionKey).filter(Boolean)
            : []
        );
        for (const item of obj.order) {
          const key = normalizeSectionKey(item);
          if (key) {
            pushEntry(key, !hiddenSet.has(key));
          }
        }
      }
    }

    return entries.length > 0 ? entries : undefined;
  };

  const sectionOrder = parseSectionOrder(
    row.section_order ?? settingsObj?.section_order
  );

  const autoWelcomeMessage =
    pickString(
      row.auto_welcome_message,
      row.welcome_message,
      row.chat_welcome_message,
      settingsObj?.auto_welcome_message,
      settingsObj?.welcome_message,
      rawSupportLinks?.auto_welcome_message
    ) || undefined;

  const storePixelId =
    pickString(
      row.store_pixel_id,
      row.fb_pixel_id,
      row.facebook_pixel_id,
      row.pixel_id,
      settingsObj?.store_pixel_id,
      settingsObj?.fb_pixel_id,
      settingsObj?.facebook_pixel_id
    ) || undefined;

  const tiktokPixelId =
    pickString(
      row.tiktok_pixel_id,
      row.tiktok_id,
      settingsObj?.tiktok_pixel_id,
      settingsObj?.tiktok_id
    ) || undefined;

  const ga4MeasurementId =
    pickString(
      row.ga4_measurement_id,
      row.ga4_id,
      row.google_analytics_id,
      settingsObj?.ga4_measurement_id,
      settingsObj?.ga4_id,
      settingsObj?.google_analytics_id
    ) || undefined;

  const gtmContainerId =
    pickString(
      row.gtm_container_id,
      row.gtm_id,
      row.google_tag_manager_id,
      settingsObj?.gtm_container_id,
      settingsObj?.gtm_id,
      settingsObj?.google_tag_manager_id
    ) || undefined;

  const customPixelCode =
    pickString(
      row.custom_pixel_code,
      row.custom_pixel,
      row.head_scripts,
      settingsObj?.custom_pixel_code,
      settingsObj?.custom_pixel
    ) || undefined;

  return {
    id,
    slug,
    subdomain,
    name,
    logoUrl,
    bannerUrl,
    bannerTitle,
    bannerSubtitle,
    announcementText,
    announcementDirection,
    storeBanners,
    heroBanners,
    heroBannerIntervalSec,
    customSections,
    customCategories,
    storeCategories,
    tagline,
    domain,
    whatsappNumber,
    supportPhone,
    supportEmail,
    address,
    bkashMerchant,
    nagadMerchant,
    codEnabled,
    mobileBankingEnabled,
    mobileBankingAccounts,
    bankPaymentEnabled,
    bankAccounts,
    telegramNumber,
    paymentConfig,
    deliveryInsideDhaka,
    deliveryOutsideDhaka,
    deliveryTimeInside,
    deliveryTimeOutside,
    deliveryInsideDays,
    deliveryOutsideDays,
    customDeliveryAreas,
    deliveryFees: {
      insideDhaka:
        deliveryInsideDhaka ?? DEFAULT_STORE_SETTINGS.deliveryFees.insideDhaka,
      outsideDhaka:
        deliveryOutsideDhaka ?? DEFAULT_STORE_SETTINGS.deliveryFees.outsideDhaka,
    },
    advancePaymentEnabled,
    advanceDiscountAmount,
    advanceDiscountType,
    freeCancelEnabled,
    freeCancelHours,
    primaryColor,
    themePreset,
    returnPolicyEnabled,
    customReturnPolicy,
    customRefundPolicy,
    supportLinks,
    storePolicies: hasAnyPolicy ? parsedPolicies : undefined,
    sectionOrder,
    autoWelcomeMessage,
    storePixelId,
    tiktokPixelId,
    ga4MeasurementId,
    gtmContainerId,
    customPixelCode,
    plan: pickString(row.plan, row.plan_tier, row.subscription_plan) || undefined,
  };
}

function normalizeImages(row: Record<string, unknown>): string[] {
  const primarySingle = pickString(
    row.image_url,
    row.image,
    row.thumbnail_url,
    row.thumbnail,
    row.main_image,
    row.photo_url
  );

  const rawImages = parseJsonIfString<unknown>(row.images, null);
  const arrayUrls = Array.isArray(rawImages)
    ? rawImages
        .map((img) => {
          if (typeof img === "string") return img.trim();
          if (img && typeof img === "object") {
            const obj = img as Record<string, unknown>;
            return pickString(obj.url, obj.src, obj.image_url, obj.image);
          }
          return "";
        })
        .filter((u) => u.length > 0)
    : [];

  const merged: string[] = [];
  const seen = new Set<string>();
  const addUrl = (url: string) => {
    const clean = url.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    merged.push(clean);
  };

  if (primarySingle) addUrl(primarySingle);
  arrayUrls.forEach(addUrl);
  return merged;
}

function normalizeCategory(raw: unknown): string {
  if (typeof raw === "string") {
    return raw.trim();
  }
  return "";
}

function normalizeVariants(
  row: Record<string, unknown>,
  fallbackPrice: number,
  fallbackStock: number
): ProductVariant[] {
  const parsed = parseJsonIfString<unknown>(row.variants, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === "object"))
    .map((v, idx) => ({
      id: String(v.id ?? `var-${idx + 1}`),
      label: String(v.label ?? v.name ?? `Option ${idx + 1}`),
      color: typeof v.color === "string" ? v.color : undefined,
      size: typeof v.size === "string" ? v.size : undefined,
      price: Number.isFinite(Number(v.price)) ? Number(v.price) : fallbackPrice,
      stock: Number.isFinite(Number(v.stock)) ? Number(v.stock) : fallbackStock,
      image_url:
        pickString(v.image_url, v.image, v.photo_url, v.photo) || undefined,
    }));
}

function normalizeExtraDetails(
  row: Record<string, unknown>
): ProductExtraDetail[] | undefined {
  const raw = parseJsonIfString<unknown>(
    row.extra_details ?? row.additional_details ?? row.extra_specs,
    null
  );
  if (!raw) return undefined;

  const list: ProductExtraDetail[] = [];
  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      if (!item || typeof item !== "object") return;
      const obj = item as Record<string, unknown>;
      const label = pickString(obj.label, obj.key, obj.name, obj.title);
      const value = pickString(obj.value, obj.val, obj.content, obj.detail);
      if (label && value) {
        list.push({ label, value });
      }
    });
  } else if (typeof raw === "object") {
    Object.entries(raw as Record<string, unknown>).forEach(([k, v]) => {
      const label = k.trim();
      const value =
        v !== null && v !== undefined ? String(v).trim() : "";
      if (label && value) {
        list.push({ label, value });
      }
    });
  }

  return list.length > 0 ? list : undefined;
}

function normalizeVariantTreeGroup(
  rawNode: unknown,
  depth = 0,
  fallbackGroupName = "Option"
): VariantTreeGroup | undefined {
  if (!rawNode || depth > 5) return undefined;

  let groupName = fallbackGroupName;
  let rawOptions: unknown[] = [];

  if (Array.isArray(rawNode)) {
    rawOptions = rawNode;
    const firstObj = rawNode.find(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object")
    );
    if (firstObj) {
      groupName =
        pickString(
          firstObj.group_name,
          firstObj.groupName,
          firstObj.group,
          firstObj.attribute,
          firstObj.type
        ) || fallbackGroupName;
    }
  } else if (typeof rawNode === "object") {
    const obj = rawNode as Record<string, unknown>;
    groupName =
      pickString(
        obj.group_name,
        obj.groupName,
        obj.title,
        obj.name,
        obj.label,
        obj.group
      ) || fallbackGroupName;
    const candidateArr =
      obj.options ?? obj.values ?? obj.items ?? obj.choices ?? obj.variants;
    if (Array.isArray(candidateArr)) {
      rawOptions = candidateArr;
    }
  }

  const options: VariantTreeOption[] = [];
  rawOptions.forEach((entry, idx) => {
    if (typeof entry === "string") {
      const clean = entry.trim();
      if (clean) {
        options.push({
          id: `vt-${depth}-${idx}-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          label: clean,
        });
      }
      return;
    }

    if (!entry || typeof entry !== "object") return;
    const obj = entry as Record<string, unknown>;
    const label = pickString(
      obj.label,
      obj.name,
      obj.value,
      obj.title,
      obj.option
    );
    if (!label) return;

    const rawPrice = obj.price ?? obj.selling_price;
    const parsedPrice =
      rawPrice !== undefined &&
      rawPrice !== null &&
      rawPrice !== "" &&
      Number.isFinite(Number(rawPrice)) &&
      Number(rawPrice) > 0
        ? Number(rawPrice)
        : undefined;

    const rawStock = obj.stock ?? obj.stock_quantity ?? obj.quantity;
    const parsedStock =
      rawStock !== undefined &&
      rawStock !== null &&
      rawStock !== "" &&
      Number.isFinite(Number(rawStock))
        ? Math.max(0, Number(rawStock))
        : undefined;

    const subGroupName =
      pickString(
        obj.sub_group_name,
        obj.subGroupName,
        obj.sub_title,
        obj.child_group_name,
        obj.sub_label
      ) || undefined;

    const rawSub = obj.sub_variants ?? obj.subVariants ?? obj.children ?? obj.sub_options;
    const subVariants = rawSub
      ? normalizeVariantTreeGroup(
          rawSub,
          depth + 1,
          subGroupName || "Option"
        )
      : undefined;

    options.push({
      id:
        pickString(obj.id, obj.key) ||
        `vt-${depth}-${idx}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      label,
      price: parsedPrice,
      stock: parsedStock,
      image_url:
        pickString(
          obj.image_url,
          obj.image,
          obj.photo_url,
          obj.photo,
          obj.thumbnail
        ) || undefined,
      color:
        pickString(obj.color, obj.color_hex, obj.hex) || undefined,
      sub_group_name: subGroupName,
      sub_variants:
        subVariants && subVariants.options.length > 0 ? subVariants : undefined,
    });
  });

  if (options.length === 0) return undefined;
  return {
    group_name: groupName,
    options,
  };
}

function normalizeReviews(row: Record<string, unknown>): ProductReview[] {
  const parsed = parseJsonIfString<unknown>(row.reviews, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
    .map((r, idx) => ({
      id: String(r.id ?? `rev-${idx + 1}`),
      author: String(r.author ?? r.customer_name ?? "Customer"),
      location: String(r.location ?? ""),
      rating: Number.isFinite(Number(r.rating)) ? Number(r.rating) : 5,
      date: String(r.date ?? r.created_at ?? ""),
      verified: Boolean(r.verified ?? true),
      variant: typeof r.variant === "string" ? r.variant : undefined,
      comment: String(r.comment ?? r.body ?? ""),
      photos: Array.isArray(r.photos)
        ? r.photos.filter((p): p is string => typeof p === "string")
        : [],
      videos: Array.isArray(r.videos)
        ? (r.videos as ProductReview["videos"])
        : undefined,
      seller_reply:
        typeof r.seller_reply === "string" ? r.seller_reply : undefined,
      seller_reply_date:
        typeof r.seller_reply_date === "string"
          ? r.seller_reply_date
          : undefined,
    }));
}

function normalizeSpecs(row: Record<string, unknown>): ProductSpecs {
  const parsed = parseJsonIfString<unknown>(row.specs, {});
  const specs: ProductSpecs = {};
  if (Array.isArray(parsed)) {
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const obj = entry as Record<string, unknown>;
      const k = pickString(obj.key, obj.label, obj.name, obj.title);
      const rawVal = obj.value ?? obj.val;
      if (!k || rawVal === null || rawVal === undefined) continue;
      if (Array.isArray(rawVal)) {
        specs[k] = rawVal.map(String);
      } else {
        const s = String(rawVal).trim();
        if (s) specs[k] = s;
      }
    }
    return specs;
  }
  if (!parsed || typeof parsed !== "object") {
    return {};
  }
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof v === "string") {
      specs[k] = v;
    } else if (Array.isArray(v)) {
      specs[k] = v.map(String);
    } else if (v !== null && v !== undefined) {
      specs[k] = String(v);
    }
  }
  return specs;
}

/**
 * Normalizes a Supabase products table row into the Customer Panel Product model.
 * Internal merchant fields (buying_price, min_price) are strictly zeroed out.
 */
export function normalizeSupabaseProduct(row: Record<string, unknown>): Product {
  const name = pickString(row.name, row.title, row.product_name);
  const sellingPrice = pickNumber(
    0,
    row.selling_price,
    row.sale_price,
    row.discount_price,
    row.price
  );
  const compareAtPrice = pickNumber(
    sellingPrice,
    row.compare_at_price,
    row.original_price,
    row.regular_price,
    row.mrp,
    row.price
  );
  const rawStock =
    row.stock ?? row.stock_quantity ?? row.quantity ?? row.inventory;
  const stock =
    rawStock === undefined || rawStock === null || rawStock === ""
      ? 0
      : Math.max(0, Number(rawStock) || 0);
  const reviews = normalizeReviews(row);
  const reviewCount =
    Number(row.review_count ?? reviews.length) || reviews.length;
  const rating = Number(row.rating ?? 0) || 0;
  const slug =
    typeof row.slug === "string" && row.slug.trim()
      ? row.slug.trim()
      : name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || String(row.id ?? "");

  const images = normalizeImages(row);
  const resolvedImageUrl =
    pickString(row.image_url, row.image) || images[0] || undefined;

  const rawFreeDelivery =
    row.free_delivery ?? row.free_shipping ?? row.is_free_delivery;
  const freeDelivery =
    rawFreeDelivery === true ||
    (typeof rawFreeDelivery === "string" &&
      ["true", "1", "yes"].includes(rawFreeDelivery.trim().toLowerCase()));

  const rawFlashSale =
    row.is_flash_sale ?? row.show_in_flash_sale ?? row.flash_sale;
  const isFlashSale =
    rawFlashSale === true ||
    rawFlashSale === 1 ||
    (typeof rawFlashSale === "string" &&
      ["true", "1", "yes"].includes(rawFlashSale.trim().toLowerCase()));

  const videoUrl =
    pickString(row.fb_video_url, row.video_url, row.youtube_url) || undefined;

  const rawVariantsTree = parseJsonIfString<unknown>(
    row.variants_tree ?? row.variant_tree ?? row.variantTree,
    null
  );
  const parsedVariantsObj = parseJsonIfString<unknown>(row.variants, null);
  const variantsTree =
    normalizeVariantTreeGroup(rawVariantsTree) ??
    (!Array.isArray(parsedVariantsObj) &&
    parsedVariantsObj &&
    typeof parsedVariantsObj === "object"
      ? normalizeVariantTreeGroup(parsedVariantsObj)
      : undefined);

  const warranty =
    pickString(row.warranty, row.warranty_period, row.product_warranty) ||
    undefined;
  const sku =
    pickString(row.sku, row.sku_code, row.product_sku) || undefined;

  return {
    id: String(row.id ?? ""),
    store_id: String(row.store_id ?? ""),
    name,
    slug,
    category: normalizeCategory(row.category),
    selling_price: sellingPrice,
    compare_at_price: Math.max(sellingPrice, compareAtPrice),
    buying_price: 0,
    min_price: 0,
    stock,
    sold_count: Number(row.sold_count ?? row.sales_count ?? 0) || 0,
    rating,
    review_count: reviewCount,
    image_url: resolvedImageUrl,
    image: pickString(row.image) || resolvedImageUrl,
    images,
    visualKey: typeof row.visual_key === "string" ? row.visual_key : undefined,
    fb_video_url: videoUrl,
    video_url: videoUrl,
    video_duration:
      typeof row.video_duration === "string" ? row.video_duration : undefined,
    video_highlights: Array.isArray(row.video_highlights)
      ? row.video_highlights.map(String)
      : undefined,
    description: String(row.description ?? ""),
    specs: normalizeSpecs(row),
    variants: normalizeVariants(row, sellingPrice, stock),
    variants_tree: variantsTree,
    is_flash_sale: isFlashSale || undefined,
    warranty,
    sku,
    extra_details: normalizeExtraDetails(row),
    reviews,
    free_delivery: freeDelivery || undefined,
  };
}

export function normalizeSupabaseBanner(row: Record<string, unknown>): StoreBanner {
  const rawLinkType = pickString(
    row.link_type,
    row.linkType,
    row.action_type,
    row.target_type
  ).toLowerCase();

  let linkType: BannerLinkType | undefined;
  if (rawLinkType === "section" || rawLinkType === "scroll") linkType = "section";
  else if (rawLinkType === "product") linkType = "product";
  else if (rawLinkType === "url" || rawLinkType === "link" || rawLinkType === "external" || rawLinkType === "custom_url") linkType = "url";
  else if (rawLinkType === "category") linkType = "category";
  else if (rawLinkType === "search") linkType = "search";

  const productId = pickString(row.product_id, row.productId) || undefined;
  const sectionKey = pickString(row.section_key, row.sectionKey, row.section_id, row.section) || undefined;
  const customUrl = pickString(row.custom_url, row.customUrl, row.href, row.target_url, row.link_url, row.link) || undefined;
  const linkValue = pickString(row.link_value, row.linkValue, row.target, productId, sectionKey, customUrl) || undefined;

  if (!linkType) {
    if (productId) linkType = "product";
    else if (sectionKey) linkType = "section";
    else if (customUrl) linkType = "url";
  }

  return {
    id: String(row.id ?? ""),
    kicker: typeof row.kicker === "string" ? row.kicker : undefined,
    kickerBn:
      typeof row.kicker_bn === "string"
        ? row.kicker_bn
        : typeof row.kickerBn === "string"
        ? row.kickerBn
        : undefined,
    title: String(row.title ?? ""),
    titleBn:
      typeof row.title_bn === "string"
        ? row.title_bn
        : typeof row.titleBn === "string"
        ? row.titleBn
        : undefined,
    subtitle: typeof row.subtitle === "string" ? row.subtitle : undefined,
    subtitleBn:
      typeof row.subtitle_bn === "string"
        ? row.subtitle_bn
        : typeof row.subtitleBn === "string"
        ? row.subtitleBn
        : undefined,
    cta: typeof row.cta === "string" ? row.cta : undefined,
    ctaBn:
      typeof row.cta_bn === "string"
        ? row.cta_bn
        : typeof row.ctaBn === "string"
        ? row.ctaBn
        : undefined,
    searchQuery:
      typeof row.search_query === "string"
        ? row.search_query
        : typeof row.searchQuery === "string"
        ? row.searchQuery
        : undefined,
    category:
      typeof row.category === "string" && row.category.trim()
        ? row.category.trim()
        : undefined,
    image: pickString(row.image, row.image_url, row.banner_url, row.url),
    gradient: typeof row.gradient === "string" ? row.gradient : undefined,
    linkType,
    linkValue,
    productId,
    sectionKey,
    customUrl,
  };
}

export interface ActiveStoreQuery {
  storeSlug?: string | null;
  storeId?: string | null;
  hostname?: string | null;
}

export interface SupabaseDiagnostics {
  hasUrl: boolean;
  hasAnonKey: boolean;
  urlPreview: string;
  storeCount: number;
  productCount: number;
  matchedStoreId: string;
  errorMessage: string | null;
}

export interface StorefrontBundle {
  store: StoreInfo;
  products: Product[];
  banners: StoreBanner[];
  diagnostics: SupabaseDiagnostics;
}

/**
 * Multi-tenant store resolution:
 * 1. Check `?store_id=` or `?store=` in URL, OR subdomain prefix if `hostname` ends with `.mastarstore.com`.
 * 2. Match against `stores` where `id = store_id` OR `subdomain` equals `<slug>.mastarstore.com` / starts with `<slug>.` (case-insensitive).
 * 3. If visited directly without a parameter (`mastarstore.com`), load the store with
 *    `subdomain = 'deshbajar.mastarstore.com'` or the latest active store in `stores`.
 */
function resolveStoreRowFromList(
  storeRows: Record<string, unknown>[],
  query: ActiveStoreQuery
): {
  resolvedStoreRow: Record<string, unknown> | null;
  resolvedStoreId: string;
} {
  const urlStoreId = query.storeId?.trim() || "";
  const hostSlug = query.hostname
    ? extractSubdomainSlug(query.hostname)
    : null;
  const effectiveSlug = (query.storeSlug?.trim() || hostSlug || "").toLowerCase();

  let resolvedStoreRow: Record<string, unknown> | null = null;
  let resolvedStoreId = "";

  // 1. Explicit store_id match
  if (urlStoreId) {
    resolvedStoreRow =
      storeRows.find((row) => getRowStoreId(row) === urlStoreId) || null;
    resolvedStoreId = resolvedStoreRow
      ? getRowStoreId(resolvedStoreRow)
      : urlStoreId;
    return { resolvedStoreRow, resolvedStoreId };
  }

  // 2. Explicit ?store= or *.mastarstore.com subdomain match
  if (effectiveSlug) {
    resolvedStoreRow =
      storeRows.find((row) => rowMatchesSlug(row, effectiveSlug)) || null;
    if (resolvedStoreRow) {
      resolvedStoreId = getRowStoreId(resolvedStoreRow);
      return { resolvedStoreRow, resolvedStoreId };
    }
  }

  // 3. Direct visit fallback: default subdomain, else latest active store
  if (storeRows.length > 0) {
    const defaultMatch = storeRows.find((row) =>
      rowMatchesSlug(row, DEFAULT_SUBDOMAIN)
    );
    if (defaultMatch) {
      return {
        resolvedStoreRow: defaultMatch,
        resolvedStoreId: getRowStoreId(defaultMatch),
      };
    }

    const activeStores = storeRows.filter(isRowStoreActive);
    const pool = activeStores.length > 0 ? activeStores : storeRows;
    const newestFirst = sortRowsNewestFirst(pool);
    resolvedStoreRow = newestFirst[0] || null;
    resolvedStoreId = resolvedStoreRow ? getRowStoreId(resolvedStoreRow) : "";
  }

  return { resolvedStoreRow, resolvedStoreId };
}

function formatSupabaseError(err: {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
} | null | undefined): string {
  if (!err) return "Unknown Supabase error";
  const parts = [err.message || "Supabase request failed"];
  if (err.code) parts.push(`code: ${err.code}`);
  if (err.hint) parts.push(`hint: ${err.hint}`);
  return parts.join(" | ");
}

/**
 * Fetches live multi-tenant store, products (isolated to `store_id === store.id`, newest-first),
 * and banners STRICTLY from Supabase. NEVER returns mock or fallback products.
 */
export async function fetchStorefrontDataFromSupabase(
  query: ActiveStoreQuery = {}
): Promise<StorefrontBundle> {
  const hostname =
    query.hostname ??
    (typeof window !== "undefined" ? window.location.hostname : "");

  const hasValidUrl = isConfiguredValue(supabaseUrl);
  const hasValidKey = isConfiguredValue(supabaseAnonKey);
  const urlPreview = supabaseUrl ? supabaseUrl.slice(0, 25) : "(missing)";

  // 1. Prefer sanitized server storefront endpoint (strips buying_price/min_price before reaching browser)
  try {
    const apiParams = new URLSearchParams({ _t: String(Date.now()) });
    if (query.storeId?.trim()) apiParams.set("store_id", query.storeId.trim());
    if (query.storeSlug?.trim()) apiParams.set("store", query.storeSlug.trim());
    if (hostname) apiParams.set("host", hostname);
    const apiRes = await fetch(`/api/storefront?${apiParams.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });
    if (apiRes.ok) {
      const data = (await apiRes.json()) as {
        store?: Record<string, unknown> | null;
        storeId?: string;
        storeCount?: number;
        urlPreview?: string;
        errorMessage?: string | null;
        products?: Record<string, unknown>[];
        banners?: Record<string, unknown>[];
        connected?: boolean;
      };
      if (data && data.connected) {
        const resolvedId = data.storeId || "";
        const store = normalizeSupabaseStore(data.store || null, resolvedId);
        const matchingProducts = Array.isArray(data.products)
          ? data.products
              .map(normalizeSupabaseProduct)
              .filter((p) => p.id.length > 0 && p.name.length > 0)
          : [];
        const tableBanners = Array.isArray(data.banners)
          ? data.banners
              .map(normalizeSupabaseBanner)
              .filter((b) => b.id.length > 0 && (b.title.length > 0 || b.image.length > 0))
          : [];
        return {
          store,
          products: matchingProducts,
          banners: tableBanners,
          diagnostics: {
            hasUrl: hasValidUrl,
            hasAnonKey: hasValidKey,
            urlPreview: data.urlPreview || urlPreview,
            storeCount: data.storeCount || 0,
            productCount: matchingProducts.length,
            matchedStoreId: resolvedId,
            errorMessage: data.errorMessage || null,
          },
        };
      }
    }
  } catch {
    // Fall through to direct browser Supabase query only if server route is unreachable
  }

  // 2. Fallback to direct browser Supabase client via public views (no merchant/cost/secret columns)
  if (supabase) {
    try {
      const [storesRes, productsRes] = await Promise.all([
        supabase.from("public_stores").select("*"),
        supabase.from("public_products").select("*"),
      ]);

      const storeRows =
        !storesRes.error && Array.isArray(storesRes.data)
          ? (storesRes.data as Record<string, unknown>[])
          : [];
      const rawProductRows =
        !productsRes.error && Array.isArray(productsRes.data)
          ? (productsRes.data as Record<string, unknown>[])
          : [];

      const { resolvedStoreRow, resolvedStoreId } = resolveStoreRowFromList(
        storeRows,
        { ...query, hostname }
      );

      const store = normalizeSupabaseStore(resolvedStoreRow, resolvedStoreId);

      // Filter products strictly where store_id === store.id, ordered newest-first in JS
      const matchingProducts = resolvedStoreId
        ? sortRowsNewestFirst(rawProductRows)
            .filter(
              (p) => String(p.store_id ?? "").trim() === String(resolvedStoreId)
            )
            .filter(isRowProductActive)
            .map(normalizeSupabaseProduct)
            .filter((p) => p.id.length > 0 && p.name.length > 0)
        : [];

      // Optional live banners table scoped to resolvedStoreId
      let tableBanners: StoreBanner[] = [];
      if (resolvedStoreId) {
        try {
          const bannersRes = await supabase
            .from("banners")
            .select("*")
            .eq("store_id", resolvedStoreId);
          if (!bannersRes.error && Array.isArray(bannersRes.data)) {
            tableBanners = sortRowsNewestFirst(
              bannersRes.data as Record<string, unknown>[]
            )
              .filter((row) => row && row.is_active !== false)
              .map(normalizeSupabaseBanner)
              .filter(
                (b) => b.id.length > 0 && (b.title.length > 0 || b.image.length > 0)
              );
          }
        } catch {
          tableBanners = [];
        }
      }

      let errorMessage: string | null = null;
      if (storesRes.error) {
        errorMessage = `stores query error: ${formatSupabaseError(storesRes.error)}`;
      } else if (storeRows.length === 0) {
        errorMessage =
          "Supabase query succeeded, but 0 rows were returned from 'stores' (check RLS SELECT policy or table rows).";
      } else if (productsRes.error) {
        errorMessage = `products query error: ${formatSupabaseError(productsRes.error)}`;
      }

      return {
        store,
        products: matchingProducts,
        banners: tableBanners,
        diagnostics: {
          hasUrl: hasValidUrl,
          hasAnonKey: hasValidKey,
          urlPreview,
          storeCount: storeRows.length,
          productCount: matchingProducts.length,
          matchedStoreId: resolvedStoreId,
          errorMessage,
        },
      };
    } catch (err) {
      return {
        store: normalizeSupabaseStore(null),
        products: [],
        banners: [],
        diagnostics: {
          hasUrl: hasValidUrl,
          hasAnonKey: hasValidKey,
          urlPreview,
          storeCount: 0,
          productCount: 0,
          matchedStoreId: "",
          errorMessage:
            err instanceof Error ? err.message : "Failed to connect to Supabase.",
        },
      };
    }
  }

  // Missing or placeholder VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY diagnostic message
  const missingEnvMessage = !supabaseUrl
    ? "VITE_SUPABASE_URL is missing in browser environment."
    : !hasValidUrl
    ? "VITE_SUPABASE_URL is still a placeholder value."
    : !supabaseAnonKey
    ? "VITE_SUPABASE_ANON_KEY is missing in browser environment."
    : "VITE_SUPABASE_ANON_KEY is still a placeholder value.";

  // 2. Fallback check against server-side Supabase proxy (/api/storefront) if available
  try {
    const params = new URLSearchParams();
    if (query.storeId?.trim()) params.set("store_id", query.storeId.trim());
    if (query.storeSlug?.trim()) params.set("store", query.storeSlug.trim());
    if (hostname.trim()) params.set("host", hostname.trim());
    params.set("_t", String(Date.now()));

    const response = await fetch(`/api/storefront?${params.toString()}`, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-cache",
      },
    });
    if (!response.ok) {
      return {
        store: normalizeSupabaseStore(null),
        products: [],
        banners: [],
        diagnostics: {
          hasUrl: hasValidUrl,
          hasAnonKey: hasValidKey,
          urlPreview,
          storeCount: 0,
          productCount: 0,
          matchedStoreId: "",
          errorMessage: `${missingEnvMessage} (/api/storefront returned HTTP ${response.status})`,
        },
      };
    }

    const payload = (await response.json()) as {
      store?: Record<string, unknown> | null;
      storeId?: string;
      storeCount?: number;
      errorMessage?: string | null;
      urlPreview?: string;
      products?: unknown[];
      banners?: unknown[];
      connected?: boolean;
    };

    const store = normalizeSupabaseStore(
      payload.store && typeof payload.store === "object" ? payload.store : null,
      typeof payload.storeId === "string" ? payload.storeId : ""
    );

    const products = Array.isArray(payload.products)
      ? payload.products
          .filter((row): row is Record<string, unknown> =>
            Boolean(row && typeof row === "object")
          )
          .filter(isRowProductActive)
          .map(normalizeSupabaseProduct)
          .filter((p) => p.id.length > 0 && p.name.length > 0)
      : [];

    const banners = Array.isArray(payload.banners)
      ? payload.banners
          .filter((row): row is Record<string, unknown> =>
            Boolean(row && typeof row === "object")
          )
          .filter((row) => row.is_active !== false)
          .map(normalizeSupabaseBanner)
          .filter(
            (b) => b.id.length > 0 && (b.title.length > 0 || b.image.length > 0)
          )
      : [];

    const storeCount =
      typeof payload.storeCount === "number"
        ? payload.storeCount
        : payload.store
        ? 1
        : 0;

    return {
      store,
      products,
      banners,
      diagnostics: {
        hasUrl: hasValidUrl,
        hasAnonKey: hasValidKey,
        urlPreview: hasValidUrl
          ? urlPreview
          : payload.urlPreview && payload.urlPreview !== "(missing)"
          ? payload.urlPreview
          : urlPreview,
        storeCount,
        productCount: products.length,
        matchedStoreId: store.id,
        errorMessage: payload.errorMessage || missingEnvMessage,
      },
    };
  } catch {
    return {
      store: normalizeSupabaseStore(null),
      products: [],
      banners: [],
      diagnostics: {
        hasUrl: hasValidUrl,
        hasAnonKey: hasValidKey,
        urlPreview,
        storeCount: 0,
        productCount: 0,
        matchedStoreId: "",
        errorMessage: missingEnvMessage,
      },
    };
  }
}

function normalizePhoneForMatch(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const digits = String(raw).replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("880") && digits.length >= 13) {
    return `0${digits.slice(3, 13)}`;
  }
  if (digits.length === 10 && digits.startsWith("1")) {
    return `0${digits}`;
  }
  return digits.slice(-11);
}

function mapDbPaymentMethodToUi(raw: unknown): PaymentMethod {
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (val === "bkash" || val === "advance_bkash") return "bKash";
  if (val === "nagad" || val === "advance_nagad") return "Nagad";
  if (val === "rocket") return "Rocket";
  if (val === "upay") return "Upay";
  if (val.includes("bank") || val.includes("card")) return "Bank Transfer";
  if (val.includes("mobile")) return "Mobile Banking";
  return "COD";
}

function mapUiPaymentMethodToDb(method: PaymentMethod): string {
  if (method === "bKash" || method === "ADVANCE_BKASH") return "bKash";
  if (method === "Nagad" || method === "ADVANCE_NAGAD") return "Nagad";
  if (method === "Rocket") return "Rocket";
  if (method === "Upay") return "Upay";
  if (method === "Bank Transfer") return "Bank Transfer";
  if (method === "Mobile Banking") return "Mobile Banking";
  return "COD";
}

function mapDbStatusToUi(raw: unknown): OrderStatus {
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (val === "confirmed") return "Confirmed";
  if (val === "packed") return "Packed";
  if (val === "shipped") return "Shipped";
  if (val === "delivered") return "Delivered";
  if (val === "cancelled" || val === "canceled") return "Cancelled";
  if (val === "return_requested" || val === "return requested") return "Return Requested";
  if (val === "returned") return "Returned";
  if (val === "refunded" || val === "refund_completed") return "Refunded";
  return "Pending (12h Window)";
}

function mapUiStatusToDb(status: OrderStatus | string): string {
  const val = String(status).trim().toLowerCase();
  if (val.includes("pending")) return "pending";
  if (val === "confirmed") return "confirmed";
  if (val === "packed") return "packed";
  if (val === "shipped") return "shipped";
  if (val === "delivered") return "delivered";
  if (val === "cancelled" || val === "canceled") return "cancelled";
  if (val === "return requested" || val === "return_requested") return "return_requested";
  if (val === "returned") return "returned";
  if (val === "refunded") return "refunded";
  return val;
}

export interface SupabaseOrderInsertPayload {
  store_id: string;
  order_code: string;
  order_number?: string;
  items: {
    product_id?: string;
    title: string;
    name?: string;
    price: number;
    quantity: number;
    image: string;
    variant_id?: string | null;
    variant_label?: string | null;
    variants: string | null;
    specs?: ProductSpecs;
    unit_price?: number;
    buying_cost?: number;
    package_name?: string;
    package_price?: number;
  }[];
  subtotal: number;
  delivery_charge: number;
  discount_amount: number;
  promo_code?: string;
  promo_discount?: number;
  grand_total: number;
  payment_method: string;
  payment_provider?: string;
  trx_id?: string;
  sender_phone: string;
  sender_bank?: string;
  sender_account_last4?: string;
  division?: string;
  district?: string;
  upazila?: string;
  delivery_division?: string;
  delivery_district?: string;
  delivery_upazila?: string;
  delivery_zone_label?: string;
  address_detail?: string;
  landing_page_id?: string;
  landing_package_id?: string;
  landing_package_name?: string;
  landing_package_qty?: number;
  landing_package_price?: number;
  package_discount?: number;
  delivery_address: {
    name: string;
    phone: string;
    division: string;
    district: string;
    city: string;
    upazila: string;
    address: string;
    exactAddress: string;
    delivery_area?: string;
    delivery_zone_charge?: number;
    trx_id?: string;
    customer_id?: string;
    payment_provider?: string;
    sender_bank?: string;
    sender_account_last4?: string;
  };
  status: "pending" | "Pending (12h)";
}

export function buildSupabaseOrderInsertPayload(
  order: Order,
  statusOverride?: "pending" | "Pending (12h)"
): SupabaseOrderInsertPayload {
  const orderCode = (order.order_code || order.order_id || "").trim();
  const dbPaymentMethod = mapUiPaymentMethodToDb(order.payment_method);
  const customerPhone = normalizePhoneForMatch(
    order.sender_phone || order.advance_sender_phone || order.customer_mobile
  );
  const deliveryPhone = normalizePhoneForMatch(
    order.delivery_address?.phone || order.customer_mobile || customerPhone
  );
  const fullAddress =
    order.delivery_address?.exactAddress ||
    order.delivery_address?.address ||
    "";
  const cleanPromoCode = order.promo_code?.trim().toUpperCase();
  const cleanPromoDiscount = Math.max(0, Number(order.promo_discount) || 0);
  const division =
    order.delivery_division || order.delivery_address?.division || "";
  const district =
    order.delivery_district ||
    order.delivery_address?.district ||
    order.delivery_address?.city ||
    "";
  const upazila =
    order.delivery_upazila || order.delivery_address?.upazila || "";
  const totalDiscount =
    Math.max(0, Number(order.advance_discount) || 0) + cleanPromoDiscount;
  const trxId = order.advance_trx_id || order.delivery_address?.trx_id || undefined;
  const paymentProvider =
    order.payment_provider || order.delivery_address?.payment_provider || undefined;
  const senderBank =
    order.sender_bank || order.delivery_address?.sender_bank || undefined;
  const senderAccountLast4 =
    order.sender_account_last4 ||
    order.delivery_address?.sender_account_last4 ||
    undefined;

  return {
    store_id: order.store_id.trim(),
    order_code: orderCode,
    order_number: orderCode,
    items: order.items.map((item) => ({
      product_id: item.product_id || undefined,
      title: item.name,
      name: item.name,
      price: Number(item.final_agreed_price ?? item.unit_price) || 0,
      unit_price: Number(item.unit_price ?? item.final_agreed_price) || 0,
      quantity: Math.max(1, Number(item.quantity) || 1),
      image: item.image || "",
      ...(item.variant_id ? { variant_id: item.variant_id } : {}),
      ...(item.variant_label ? { variant_label: item.variant_label } : {}),
      variants: item.variant_label ? item.variant_label : null,
      specs: item.specs,
      ...(item.buying_cost !== undefined
        ? { buying_cost: Number(item.buying_cost) || 0 }
        : {}),
      ...(item.package_name ? { package_name: item.package_name } : {}),
      ...(item.package_price !== undefined
        ? { package_price: Number(item.package_price) || 0 }
        : {}),
    })),
    subtotal: Number(order.subtotal) || 0,
    delivery_charge: Number(order.delivery_charge) || 0,
    discount_amount: totalDiscount,
    ...(cleanPromoCode
      ? {
          promo_code: cleanPromoCode,
          promo_discount: cleanPromoDiscount,
        }
      : {}),
    grand_total: Number(order.grand_total) || 0,
    payment_method: dbPaymentMethod,
    ...(paymentProvider ? { payment_provider: paymentProvider } : {}),
    ...(trxId ? { trx_id: trxId } : {}),
    sender_phone: customerPhone || deliveryPhone,
    ...(senderBank ? { sender_bank: senderBank } : {}),
    ...(senderAccountLast4 ? { sender_account_last4: senderAccountLast4 } : {}),
    ...(division ? { division, delivery_division: division } : {}),
    ...(district ? { district, delivery_district: district } : {}),
    ...(upazila ? { upazila, delivery_upazila: upazila } : {}),
    ...(order.delivery_address?.delivery_area
      ? { delivery_zone_label: order.delivery_address.delivery_area }
      : {}),
    ...(fullAddress ? { address_detail: fullAddress } : {}),
    ...(order.landing_page_id ? { landing_page_id: order.landing_page_id } : {}),
    ...(order.landing_package_id
      ? { landing_package_id: order.landing_package_id }
      : {}),
    ...(order.landing_package_name
      ? { landing_package_name: order.landing_package_name }
      : {}),
    ...(order.landing_package_qty !== undefined
      ? { landing_package_qty: Math.max(1, Number(order.landing_package_qty) || 1) }
      : {}),
    ...(order.landing_package_price !== undefined
      ? { landing_package_price: Math.max(0, Number(order.landing_package_price) || 0) }
      : {}),
    ...(order.package_discount !== undefined
      ? { package_discount: Math.max(0, Number(order.package_discount) || 0) }
      : {}),
    delivery_address: {
      name: order.delivery_address?.name || order.customer_name || "",
      phone: deliveryPhone || customerPhone,
      division,
      district,
      city: order.delivery_address?.city || district,
      upazila,
      address: fullAddress,
      exactAddress: fullAddress,
      ...(order.delivery_address?.delivery_area
        ? { delivery_area: order.delivery_address.delivery_area }
        : {}),
      ...(order.delivery_address?.delivery_zone_charge !== undefined
        ? {
            delivery_zone_charge: Math.max(
              0,
              Number(order.delivery_address.delivery_zone_charge) || 0
            ),
          }
        : {}),
      ...(trxId ? { trx_id: trxId } : {}),
      ...(order.customer_id ? { customer_id: order.customer_id } : {}),
      ...(paymentProvider ? { payment_provider: paymentProvider } : {}),
      ...(senderBank ? { sender_bank: senderBank } : {}),
      ...(senderAccountLast4 ? { sender_account_last4: senderAccountLast4 } : {}),
    },
    status: statusOverride || "pending",
  };
}

export function normalizeSupabaseOrder(row: Record<string, unknown>): Order {
  const rawAddress = parseJsonIfString<Record<string, unknown>>(
    row.delivery_address,
    {}
  );
  const rawItems = parseJsonIfString<unknown[]>(row.items, []);

  const orderCode = pickString(
    row.order_code,
    row.order_id,
    typeof row.id === "string" || typeof row.id === "number"
      ? String(row.id)
      : ""
  );
  const createdAt =
    pickString(row.created_at) || new Date().toISOString();
  const pendingUntil =
    pickString(row.pending_until) ||
    new Date(new Date(createdAt).getTime() + 12 * 60 * 60 * 1000).toISOString();

  const items: OrderItem[] = Array.isArray(rawItems)
    ? rawItems
        .filter((entry): entry is Record<string, unknown> =>
          Boolean(entry && typeof entry === "object")
        )
        .map((entry) => {
          const price = pickNumber(
            0,
            entry.price,
            entry.final_agreed_price,
            entry.unit_price
          );
          const unitPrice = pickNumber(price, entry.unit_price, entry.price);
          const variantLabel = pickString(
            entry.variants,
            entry.variant_label,
            entry.variant
          );
          const specsObj = parseJsonIfString<ProductSpecs>(entry.specs, {});
          return {
            product_id: pickString(entry.product_id, entry.id),
            name: pickString(entry.title, entry.name) || "Product",
            variant_id:
              typeof entry.variant_id === "string" ? entry.variant_id : null,
            variant_label: variantLabel,
            quantity: Math.max(1, pickNumber(1, entry.quantity)),
            unit_price: unitPrice,
            final_agreed_price: price,
            specs:
              specsObj && typeof specsObj === "object" && !Array.isArray(specsObj)
                ? specsObj
                : {},
            image: pickString(entry.image, entry.image_url, entry.thumbnail),
            visualKey: pickString(entry.visualKey) || undefined,
          };
        })
    : [];

  const senderPhone = pickString(row.sender_phone, row.advance_sender_phone);
  const addressPhone = pickString(rawAddress.phone, row.customer_mobile);
  const customerPhone = addressPhone || senderPhone;
  const district = pickString(
    rawAddress.district,
    rawAddress.city,
    row.delivery_district,
    row.district
  );
  const division = pickString(
    rawAddress.division,
    row.delivery_division,
    row.division
  );
  const upazila = pickString(
    rawAddress.upazila,
    row.delivery_upazila,
    row.upazila
  );
  const exactAddress = pickString(
    rawAddress.exactAddress,
    rawAddress.address,
    rawAddress.street,
    row.address_detail
  );
  const promoDiscount = pickNumber(0, row.promo_discount);
  const totalDiscount = pickNumber(0, row.discount_amount, row.advance_discount);
  const advanceDiscount = Math.max(
    0,
    row.advance_discount !== undefined && row.advance_discount !== null
      ? pickNumber(0, row.advance_discount)
      : totalDiscount - promoDiscount
  );
  const deliveryArea = pickString(
    rawAddress.delivery_area,
    row.delivery_zone_label
  );
  const deliveryZoneCharge = pickOptionalNumber(
    rawAddress.delivery_zone_charge,
    row.delivery_charge
  );
  const trxId = pickString(
    row.trx_id,
    row.advance_trx_id,
    rawAddress.trx_id
  );
  const paymentProvider = pickString(
    row.payment_provider,
    rawAddress.payment_provider
  );
  const senderBank = pickString(row.sender_bank, rawAddress.sender_bank);
  const senderAccountLast4 = pickString(
    row.sender_account_last4,
    rawAddress.sender_account_last4
  );

  return {
    order_id: orderCode,
    order_code: orderCode,
    db_id:
      typeof row.id === "string" || typeof row.id === "number"
        ? String(row.id)
        : undefined,
    store_id: pickString(row.store_id),
    customer_id: pickString(row.customer_id, rawAddress.customer_id),
    customer_name: pickString(row.customer_name, rawAddress.name) || "Customer",
    customer_mobile: customerPhone,
    customer_email: pickString(row.customer_email, rawAddress.email),
    sender_phone: senderPhone || undefined,
    delivery_division: division || undefined,
    delivery_district: district || undefined,
    delivery_upazila: upazila || undefined,
    delivery_address: {
      name: pickString(rawAddress.name, row.customer_name) || undefined,
      phone: customerPhone || undefined,
      division,
      district,
      city: pickString(rawAddress.city, district) || undefined,
      upazila,
      address: exactAddress || undefined,
      exactAddress,
      ...(deliveryArea ? { delivery_area: deliveryArea } : {}),
      ...(deliveryZoneCharge !== null
        ? { delivery_zone_charge: deliveryZoneCharge }
        : {}),
      trx_id: trxId || undefined,
      customer_id: pickString(rawAddress.customer_id) || undefined,
      ...(paymentProvider ? { payment_provider: paymentProvider } : {}),
      ...(senderBank ? { sender_bank: senderBank } : {}),
      ...(senderAccountLast4
        ? { sender_account_last4: senderAccountLast4 }
        : {}),
    },
    items,
    subtotal: pickNumber(0, row.subtotal),
    delivery_charge: pickNumber(0, row.delivery_charge),
    advance_discount: advanceDiscount,
    promo_code: pickString(row.promo_code) || undefined,
    promo_discount: promoDiscount || undefined,
    grand_total: pickNumber(0, row.grand_total, row.total_amount),
    payment_method: mapDbPaymentMethodToUi(row.payment_method),
    payment_provider: paymentProvider || undefined,
    sender_bank: senderBank || undefined,
    sender_account_last4: senderAccountLast4 || undefined,
    advance_sender_phone: senderPhone || undefined,
    advance_trx_id: trxId || undefined,
    landing_page_id: pickString(row.landing_page_id) || undefined,
    landing_package_name:
      pickString(row.landing_package_name, row.package_name) || undefined,
    landing_package_qty:
      pickOptionalNumber(row.landing_package_qty, row.package_qty) ?? undefined,
    landing_package_price:
      pickOptionalNumber(row.landing_package_price) ?? undefined,
    package_discount: pickOptionalNumber(row.package_discount) ?? undefined,
    status: mapDbStatusToUi(row.status),
    created_at: createdAt,
    pending_until: pendingUntil,
    cancelled_at: pickString(row.cancelled_at) || undefined,
  };
}

function formatSupabaseErrorMessage(error: {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}): string {
  const parts = [error.message || "Supabase request failed."];
  if (error.code) parts.push(`(Code: ${error.code})`);
  if (error.details) parts.push(error.details);
  if (error.hint) parts.push(`Hint: ${error.hint}`);
  return parts.join(" ");
}

export interface FetchOrdersResult {
  orders: Order[];
  errorMessage: string | null;
}

/**
 * Fetches live customer orders directly from Supabase (`orders` table) scoped to active `store_id`
 * and matching customer phone / ID. Never returns demo or localStorage-only orders.
 */
export async function fetchOrdersFromSupabase(params: {
  customerPhone?: string;
  customerId?: string;
  storeId?: string;
}): Promise<FetchOrdersResult> {
  const customerPhone = (params.customerPhone || "").trim();
  const customerId = (params.customerId || "").trim();
  const storeId = (params.storeId || "").trim();

  if (!customerPhone && !customerId) {
    return { orders: [], errorMessage: null };
  }

  // Prefer authenticated server endpoint so other customers' orders are never downloaded to the browser
  try {
    const queryParams = new URLSearchParams({
      _t: String(Date.now()),
    });
    if (storeId) queryParams.set("store_id", storeId);

    const response = await fetch(`/api/orders?${queryParams.toString()}`, {
      cache: "no-store",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-cache",
      },
    });
    if (response.status === 401 || response.status === 403) {
      return { orders: [], errorMessage: null };
    }
    const payload = (await response.json().catch(() => ({}))) as {
      orders?: Record<string, unknown>[];
      connected?: boolean;
      errorMessage?: string | null;
    };
    if (response.ok && payload.connected) {
      const rows = Array.isArray(payload.orders) ? payload.orders : [];
      return {
        orders: sortRowsNewestFirst(rows).map(normalizeSupabaseOrder),
        errorMessage: payload.errorMessage || null,
      };
    }
    return {
      orders: [],
      errorMessage: payload.errorMessage || "Failed to fetch orders.",
    };
  } catch (err) {
    return {
      orders: [],
      errorMessage:
        err instanceof Error ? err.message : "Failed to fetch orders.",
    };
  }
}

export interface CreateOrderResult {
  ok: boolean;
  order?: Order;
  errorMessage?: string;
}

export async function createOrderInSupabase(
  order: Order,
  options?: { statusOverride?: "pending" | "Pending (12h)" }
): Promise<CreateOrderResult> {
  if (!order.store_id || !order.store_id.trim()) {
    return {
      ok: false,
      errorMessage:
        "Missing active store_id. Cannot insert order into Supabase orders table.",
    };
  }

  const insertPayload = buildSupabaseOrderInsertPayload(
    order,
    options?.statusOverride
  );

  // Always submit orders through server endpoint for authoritative price, stock & promo verification
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(insertPayload),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      connected?: boolean;
      order?: Record<string, unknown>;
      error?: string;
    };
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        errorMessage:
          payload.error ||
          "Supabase is not configured or rejected the order insert.",
      };
    }
    return {
      ok: true,
      order: payload.order
        ? normalizeSupabaseOrder(payload.order)
        : {
            ...order,
            order_code: insertPayload.order_code,
            payment_method: mapDbPaymentMethodToUi(
              insertPayload.payment_method
            ),
            sender_phone: insertPayload.sender_phone,
            status: "Pending (12h Window)",
          },
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Network failure reaching orders API.",
    };
  }
}

export async function updateOrderStatusInSupabase(
  orderCode: string,
  updates: Partial<Pick<Order, "status" | "cancelled_at">>,
  storeId?: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  const dbStatus = updates.status ? mapUiStatusToDb(updates.status) : undefined;
  if (!dbStatus || !orderCode) {
    return { ok: false, errorMessage: "Missing order_code or status." };
  }

  // Prefer authenticated server endpoint so ownership, cancel window, and cancelled_at are enforced
  try {
    const response = await fetch(`/api/orders/${encodeURIComponent(orderCode)}`, {
      method: "PATCH",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: dbStatus,
        cancelled_at: updates.cancelled_at,
        store_id: storeId,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    return {
      ok: Boolean(response.ok && payload.ok),
      errorMessage:
        payload.error ||
        (response.status === 404
          ? "Order not found or update endpoint unavailable."
          : undefined),
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error
          ? err.message
          : "Unable to reach server to update order.",
    };
  }
}

export async function atomicAutoConfirmOrderInSupabase(
  order: Order
): Promise<{
  confirmed: boolean;
  order?: Order;
  errorMessage?: string;
}> {
  const dbId = (order.db_id || "").trim();
  const orderCode = (order.order_code || order.order_id || "").trim();
  const storeId = (order.store_id || "").trim();
  if (!dbId && !orderCode) {
    return { confirmed: false, errorMessage: "Missing order identifier." };
  }

  try {
    const response = await fetch("/api/orders/auto-confirm", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dbId, orderCode, store_id: storeId || undefined }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      confirmed?: boolean;
      order?: Record<string, unknown> | null;
      error?: string;
    };
    return {
      confirmed: Boolean(response.ok && payload.ok && payload.confirmed),
      order: payload.order ? normalizeSupabaseOrder(payload.order) : undefined,
      errorMessage: payload.error,
    };
  } catch (err) {
    return {
      confirmed: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to auto-confirm order.",
    };
  }
}

function parseSupabaseStorageTarget(
  rawUrl: string
): { bucket: string; path: string } | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    const expectedOrigin = RESOLVED_SUPABASE_URL
      ? new URL(RESOLVED_SUPABASE_URL).origin
      : "";
    if (
      expectedOrigin &&
      parsed.origin !== expectedOrigin &&
      !parsed.hostname.endsWith(".supabase.co")
    ) {
      return null;
    }

    const match = /^\/storage\/v1\/object\/(?:(?:public|sign|authenticated)\/)?([^/]+)\/(.+)$/.exec(
      parsed.pathname
    );
    if (!match) return null;

    const bucket = decodeURIComponent(match[1] || "").trim();
    const objectPath = decodeURIComponent(match[2] || "").replace(/^\/+/, "").trim();
    if (
      !bucket ||
      !objectPath ||
      objectPath.includes("..") ||
      /[^a-zA-Z0-9_-]/.test(bucket)
    ) {
      return null;
    }
    return { bucket, path: objectPath };
  } catch {
    return null;
  }
}

export async function deleteStorageFilesByUrls(
  urls: (string | null | undefined)[]
): Promise<{ ok: boolean; deletedCount: number; errorMessage?: string }> {
  const grouped = new Map<string, string[]>();
  const seen = new Set<string>();

  for (const raw of urls) {
    if (typeof raw !== "string") continue;
    const target = parseSupabaseStorageTarget(raw);
    if (!target) continue;
    const key = `${target.bucket}/${target.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const existing = grouped.get(target.bucket) || [];
    existing.push(target.path);
    grouped.set(target.bucket, existing);
  }

  if (grouped.size === 0) {
    return { ok: true, deletedCount: 0 };
  }

  let deletedCount = 0;
  const errors: string[] = [];

  if (supabase) {
    for (const [bucket, paths] of grouped.entries()) {
      try {
        const { error } = await supabase.storage.from(bucket).remove(paths);
        if (error) {
          errors.push(`${bucket}: ${error.message}`);
        } else {
          deletedCount += paths.length;
        }
      } catch (err) {
        errors.push(
          err instanceof Error
            ? `${bucket}: ${err.message}`
            : `${bucket}: Storage removal failed`
        );
      }
    }
    return errors.length > 0
      ? { ok: false, deletedCount, errorMessage: errors.join(" | ") }
      : { ok: true, deletedCount };
  }

  try {
    const res = await fetch("/api/storage/delete", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targets: Array.from(grouped.entries()).map(([bucket, paths]) => ({
          bucket,
          paths,
        })),
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      deletedCount?: number;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && payload.ok),
      deletedCount: payload.deletedCount || 0,
      errorMessage: payload.error,
    };
  } catch (err) {
    return {
      ok: false,
      deletedCount: 0,
      errorMessage:
        err instanceof Error ? err.message : "Failed to delete storage files.",
    };
  }
}

export async function deleteOrdersInSupabase(
  orderCodes: string[],
  options?: { storeId?: string; dbIds?: string[] }
): Promise<{
  ok: boolean;
  deletedReturnRequestIds?: string[];
  errorMessage?: string;
}> {
  const cleanCodes = orderCodes
    .map((c) => c.trim())
    .filter(Boolean);
  const cleanDbIds = (options?.dbIds || [])
    .map((id) => id.trim())
    .filter(Boolean);
  const cleanStoreId = options?.storeId?.trim() || "";

  if (cleanCodes.length === 0 && cleanDbIds.length === 0) {
    return { ok: true, deletedReturnRequestIds: [] };
  }

  try {
    const response = await fetch("/api/orders", {
      method: "DELETE",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderIds: cleanCodes,
        dbIds: cleanDbIds,
        store_id: cleanStoreId || undefined,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      deletedReturnRequestIds?: string[];
      error?: string;
    };
    return {
      ok: Boolean(response.ok && payload.ok),
      deletedReturnRequestIds: payload.deletedReturnRequestIds,
      errorMessage: payload.error,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to delete orders.",
    };
  }
}

function parseMediaUrls(raw: unknown): string[] {
  const parsed = parseJsonIfString<unknown>(raw, raw);
  if (Array.isArray(parsed)) {
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export function isVideoMediaUrl(url: string): boolean {
  const clean = url.trim().toLowerCase();
  if (!clean) return false;
  if (clean.startsWith("data:video/") || clean.includes("video/")) return true;
  return /\.(mp4|webm|mov|m4v|ogv|ogg)(\?|#|$)/i.test(clean);
}

export function normalizeSupabaseReviewRecord(
  row: Record<string, unknown>
): CustomerReviewRecord {
  const mediaUrls = parseMediaUrls(row.media_urls ?? row.media ?? row.photos);
  return {
    id:
      pickString(row.id) ||
      `rev-${pickString(row.order_id)}-${pickString(row.product_id)}-${Date.now()}`,
    store_id: pickString(row.store_id),
    product_id: pickString(row.product_id),
    product_name: pickString(row.product_name) || "Product",
    product_image: pickString(row.product_image, row.image_url, row.image),
    order_id: pickString(row.order_id),
    customer_name: pickString(row.customer_name, row.author) || "Customer",
    customer_phone: pickString(row.customer_phone, row.phone),
    rating: Math.min(5, Math.max(1, Number(row.rating) || 1)),
    comment: pickString(row.comment, row.body, row.review_text),
    media_urls: mediaUrls,
    seller_reply:
      pickString(row.seller_reply, row.reply, row.merchant_reply) || undefined,
    seller_reply_date:
      pickString(row.seller_reply_date, row.replied_at) || undefined,
    created_at: pickString(row.created_at) || new Date().toISOString(),
    updated_at: pickString(row.updated_at) || undefined,
  };
}

export async function uploadReviewMediaToSupabase(
  file: File,
  storeId: string
): Promise<{ ok: boolean; url?: string; errorMessage?: string }> {
  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (!isVideo && !isImage) {
    return {
      ok: false,
      errorMessage: "Only image and video files are supported.",
    };
  }

  if (isVideo && file.size > 15 * 1024 * 1024) {
    return {
      ok: false,
      errorMessage: "Video file must be under 15MB.",
    };
  }

  let processedImage: { dataUrl: string; base64: string; mimeType: string } | null =
    null;
  if (isImage) {
    try {
      processedImage = await processImageFile(file, 900, 0.72);
    } catch (err) {
      return {
        ok: false,
        errorMessage:
          err instanceof Error ? err.message : "Failed to compress image.",
      };
    }
  }

  if (supabase) {
    try {
      const safeStore = (storeId || "store").replace(/[^a-zA-Z0-9_-]/g, "");
      if (isImage && processedImage) {
        const blobRes = await fetch(processedImage.dataUrl);
        const compressedBlob = await blobRes.blob();
        const path = `${safeStore}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from("review-media")
          .upload(path, compressedBlob, {
            cacheControl: "3600",
            upsert: false,
            contentType: "image/jpeg",
          });

        if (!uploadError) {
          const { data } = supabase.storage
            .from("review-media")
            .getPublicUrl(path);
          if (data?.publicUrl) {
            return { ok: true, url: data.publicUrl };
          }
        }
      } else {
        const ext =
          file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ||
          "mp4";
        const path = `${safeStore}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("review-media")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type || undefined,
          });

        if (!uploadError) {
          const { data } = supabase.storage
            .from("review-media")
            .getPublicUrl(path);
          if (data?.publicUrl) {
            return { ok: true, url: data.publicUrl };
          }
        }
      }
    } catch {
      // fall through to image data-URL fallback or video error
    }
  }

  if (isImage && processedImage) {
    return { ok: true, url: processedImage.dataUrl };
  }

  return {
    ok: false,
    errorMessage:
      "Video upload requires the Supabase 'review-media' storage bucket.",
  };
}

export async function uploadAvatarImageToSupabase(
  file: File,
  storeId: string
): Promise<{ ok: boolean; url?: string; errorMessage?: string }> {
  if (!file.type.startsWith("image/")) {
    return {
      ok: false,
      errorMessage: "Only image files are supported for profile photos.",
    };
  }

  let processed: { dataUrl: string; base64: string; mimeType: string };
  try {
    processed = await processImageFile(file, 900, 0.72);
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to compress profile photo.",
    };
  }

  if (supabase) {
    try {
      const blobRes = await fetch(processed.dataUrl);
      const compressedBlob = await blobRes.blob();
      const safeStore = (storeId || "store").replace(/[^a-zA-Z0-9_-]/g, "");
      const path = `${safeStore}/avatars/avatar-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from("review-media")
        .upload(path, compressedBlob, {
          cacheControl: "3600",
          upsert: false,
          contentType: "image/jpeg",
        });

      if (!uploadError) {
        const { data } = supabase.storage
          .from("review-media")
          .getPublicUrl(path);
        if (data?.publicUrl) {
          return { ok: true, url: data.publicUrl };
        }
      }
    } catch {
      // fall back cleanly to compressed 900px / 0.72 JPEG data URL
    }
  }

  return { ok: true, url: processed.dataUrl };
}

export async function fetchReviewsFromSupabase(
  storeId: string
): Promise<{ reviews: CustomerReviewRecord[]; errorMessage: string | null }> {
  const cleanStoreId = storeId.trim();
  if (!cleanStoreId) return { reviews: [], errorMessage: null };

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("reviews")
        .select("*")
        .eq("store_id", cleanStoreId);
      if (error) {
        return {
          reviews: [],
          errorMessage: formatSupabaseErrorMessage(error),
        };
      }
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      return {
        reviews: sortRowsNewestFirst(rows).map(normalizeSupabaseReviewRecord),
        errorMessage: null,
      };
    } catch (err) {
      return {
        reviews: [],
        errorMessage:
          err instanceof Error ? err.message : "Failed to fetch reviews.",
      };
    }
  }

  try {
    const res = await fetch(
      `/api/reviews?store_id=${encodeURIComponent(cleanStoreId)}&_t=${Date.now()}`,
      { cache: "no-store" }
    );
    const payload = (await res.json()) as {
      reviews?: Record<string, unknown>[];
      errorMessage?: string | null;
    };
    const rows = Array.isArray(payload.reviews) ? payload.reviews : [];
    return {
      reviews: sortRowsNewestFirst(rows).map(normalizeSupabaseReviewRecord),
      errorMessage: payload.errorMessage || null,
    };
  } catch (err) {
    return {
      reviews: [],
      errorMessage:
        err instanceof Error ? err.message : "Failed to fetch reviews.",
    };
  }
}

export interface CreateReviewInput {
  store_id: string;
  product_id: string;
  product_name: string;
  product_image: string;
  order_id: string;
  customer_name: string;
  customer_phone: string;
  rating: number;
  comment: string;
  media_urls?: string[];
}

export async function createReviewInSupabase(
  input: CreateReviewInput
): Promise<{
  ok: boolean;
  review?: CustomerReviewRecord;
  errorMessage?: string;
}> {
  const insertPayload = {
    store_id: input.store_id.trim(),
    product_id: input.product_id.trim(),
    product_name: input.product_name.trim(),
    product_image: input.product_image.trim(),
    order_id: input.order_id.trim(),
    customer_name: input.customer_name.trim() || "Customer",
    customer_phone: normalizePhoneForMatch(input.customer_phone),
    rating: Math.min(5, Math.max(1, Math.round(Number(input.rating) || 1))),
    comment: input.comment.trim(),
    media_urls: Array.isArray(input.media_urls)
      ? input.media_urls.filter((u) => typeof u === "string" && u.trim())
      : [],
  };

  if (!insertPayload.store_id || !insertPayload.product_id) {
    return {
      ok: false,
      errorMessage: "Missing store_id or product_id for review.",
    };
  }

  try {
    const res = await fetch("/api/reviews", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(insertPayload),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      review?: Record<string, unknown>;
      error?: string;
    };
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        errorMessage: payload.error || "Failed to submit review.",
      };
    }
    return {
      ok: true,
      review: payload.review
        ? normalizeSupabaseReviewRecord(payload.review)
        : normalizeSupabaseReviewRecord({
            ...insertPayload,
            created_at: new Date().toISOString(),
          }),
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to submit review.",
    };
  }
}

export interface UpdateReviewInput {
  rating: number;
  comment: string;
  media_urls: string[];
}

export async function updateReviewInSupabase(
  reviewId: string,
  input: UpdateReviewInput
): Promise<{
  ok: boolean;
  review?: CustomerReviewRecord;
  errorMessage?: string;
}> {
  const cleanId = reviewId.trim();
  if (!cleanId) {
    return { ok: false, errorMessage: "Missing review ID." };
  }

  const updatePayload = {
    rating: Math.min(5, Math.max(1, Math.round(Number(input.rating) || 1))),
    comment: input.comment.trim(),
    media_urls: Array.isArray(input.media_urls)
      ? input.media_urls.filter((u) => typeof u === "string" && u.trim())
      : [],
    updated_at: new Date().toISOString(),
  };

  try {
    const res = await fetch(`/api/reviews/${encodeURIComponent(cleanId)}`, {
      method: "PATCH",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatePayload),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      review?: Record<string, unknown> | null;
      error?: string;
    };
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        errorMessage: payload.error || "Failed to update review.",
      };
    }
    return {
      ok: true,
      review: payload.review
        ? normalizeSupabaseReviewRecord(payload.review)
        : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to update review.",
    };
  }
}

export async function deleteReviewInSupabase(
  review: Pick<CustomerReviewRecord, "id" | "store_id" | "media_urls">,
  storeIdOverride?: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  const cleanId = (review.id || "").trim();
  const cleanStoreId = (storeIdOverride || review.store_id || "").trim();
  if (!cleanId) {
    return { ok: false, errorMessage: "Missing review ID." };
  }

  const mediaUrls = Array.isArray(review.media_urls) ? review.media_urls : [];

  try {
    const res = await fetch(`/api/reviews/${encodeURIComponent(cleanId)}`, {
      method: "DELETE",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store_id: cleanStoreId || undefined }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    if (!res.ok || !payload.ok) {
      return { ok: false, errorMessage: payload.error || "Failed to delete review." };
    }
    // Remove storage media ONLY after DB deletion succeeds
    if (mediaUrls.length > 0) {
      await deleteStorageFilesByUrls(mediaUrls);
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to delete review.",
    };
  }
}

function getReadNotifsStorageKey(storeId: string): string {
  return `mastar_read_notifs_${storeId.trim() || "default"}`;
}

function readLocallyReadNotificationIds(storeId: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(getReadNotifsStorageKey(storeId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function persistLocallyReadNotificationIds(storeId: string, ids: string[]): void {
  if (typeof window === "undefined" || ids.length === 0) return;
  try {
    const existing = readLocallyReadNotificationIds(storeId);
    ids.forEach((id) => existing.add(id));
    localStorage.setItem(
      getReadNotifsStorageKey(storeId),
      JSON.stringify(Array.from(existing).slice(-200))
    );
  } catch {
    // ignore storage errors
  }
}

function isChatLikeNotificationRow(row: Record<string, unknown>): boolean {
  const rawType = pickString(
    row.type,
    row.category,
    row.notification_type
  ).toLowerCase();
  if (
    rawType === "chat" ||
    rawType === "message" ||
    rawType === "messages" ||
    rawType === "live_chat" ||
    rawType === "seller_reply" ||
    rawType === "chat_reply"
  ) {
    return true;
  }

  const hasOrderOrProductRef = Boolean(
    pickString(row.order_id, row.order_code, row.product_id)
  );
  if (hasOrderOrProductRef) return false;

  const title = pickString(row.title, row.subject).toLowerCase();
  const body = pickString(row.message, row.body, row.description).toLowerCase();
  const combined = `${title} ${body}`;
  const hasNonChatEvent =
    /\b(order|ord-|return|refund|flash|promo|coupon|review|delivery|shipped|cancel|confirm)\b|অর্ডার|রিটার্ন|রিফান্ড|ফ্ল্যাশ|কুপন|ডেলিভারি|রিভিউ/.test(
      combined
    );
  if (hasNonChatEvent) return false;

  if (
    /\b(new chat|chat reply|chat message|live chat|seller reply|seller message|replied to your chat)\b|নতুন মেসেজ|সেলার মেসেজ|চ্যাট/.test(
      title
    )
  ) {
    return true;
  }

  return false;
}

function normalizeNotificationType(
  raw: unknown
): CustomerNotificationRecord["type"] {
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (val.includes("review") || val.includes("reply")) return "review";
  if (val.includes("promo") || val.includes("offer") || val.includes("flash"))
    return "promo";
  if (val.includes("announce")) return "announcement";
  return "order";
}

function normalizeStoreNotificationRow(
  row: Record<string, unknown>,
  localReadSet: Set<string>
): CustomerNotificationRecord {
  const id =
    pickString(row.id) ||
    `sn-${pickString(row.created_at, row.title)}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;
  const isReadDb = Boolean(row.is_read ?? row.read);
  return {
    id,
    store_id: pickString(row.store_id),
    title: pickString(row.title, row.subject) || "Store Update",
    message: pickString(row.message, row.body, row.description),
    type: normalizeNotificationType(row.type ?? row.category),
    order_id: pickString(row.order_id, row.order_code) || undefined,
    product_id: pickString(row.product_id) || undefined,
    customer_phone:
      pickString(row.customer_phone, row.phone, row.target_phone) || undefined,
    is_broadcast: row.is_broadcast === true || undefined,
    read: isReadDb || localReadSet.has(id),
    created_at: pickString(row.created_at) || new Date().toISOString(),
  };
}

function notificationMatchesCustomer(
  row: Record<string, unknown>,
  customerPhone?: string
): boolean {
  if (row.is_broadcast === true) return true;
  const rawPhone = pickString(row.customer_phone, row.phone, row.target_phone);
  // STRICT: never leak blank-phone non-broadcast rows to unrelated users
  if (!rawPhone || !rawPhone.trim()) return false;
  if (!customerPhone) return false;
  const targetNorm = normalizePhoneForMatch(customerPhone);
  const rowNorm = normalizePhoneForMatch(rawPhone);
  if (!targetNorm || !rowNorm || targetNorm.length < 10 || rowNorm.length < 10) return false;
  return rowNorm === targetNorm || rowNorm.slice(-10) === targetNorm.slice(-10);
}

export async function fetchStoreNotificationsFromSupabase(params: {
  storeId: string;
  customerPhone?: string;
}): Promise<{
  notifications: CustomerNotificationRecord[];
  errorMessage: string | null;
}> {
  const storeId = params.storeId.trim();
  if (!storeId) return { notifications: [], errorMessage: null };
  const localReadSet = readLocallyReadNotificationIds(storeId);

  try {
    const query = new URLSearchParams({
      store_id: storeId,
      _t: String(Date.now()),
    });
    if (params.customerPhone?.trim()) {
      query.set("customer_phone", params.customerPhone.trim());
    }
    const res = await fetch(`/api/notifications?${query.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });
    const payload = (await res.json().catch(() => ({}))) as {
      notifications?: Record<string, unknown>[];
      errorMessage?: string | null;
    };
    const rows = Array.isArray(payload.notifications)
      ? payload.notifications.filter((row) => !isChatLikeNotificationRow(row))
      : [];
    return {
      notifications: sortRowsNewestFirst(rows).map((row) =>
        normalizeStoreNotificationRow(row, localReadSet)
      ),
      errorMessage: payload.errorMessage || null,
    };
  } catch (err) {
    return {
      notifications: [],
      errorMessage:
        err instanceof Error
          ? err.message
          : "Failed to fetch store notifications.",
    };
  }
}

export async function markStoreNotificationsReadInSupabase(
  storeId: string,
  notificationIds: string[]
): Promise<void> {
  const cleanStoreId = storeId.trim();
  const ids = notificationIds.filter((id) => typeof id === "string" && id.trim());
  if (!cleanStoreId || ids.length === 0) return;

  persistLocallyReadNotificationIds(cleanStoreId, ids);

  try {
    await fetch("/api/notifications", {
      method: "PATCH",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store_id: cleanStoreId, ids }),
    });
  } catch {
    // local read state already persisted
  }
}

export async function deleteStoreNotificationsInSupabase(
  storeId: string,
  notificationIds: string[]
): Promise<{ ok: boolean; errorMessage?: string }> {
  const cleanStoreId = storeId.trim();
  const dbIds = notificationIds
    .map((id) => (typeof id === "string" ? id.trim() : ""))
    .filter((id) => Boolean(id) && !id.startsWith("local-") && !id.startsWith("notif-"));

  if (!cleanStoreId || dbIds.length === 0) {
    return { ok: true };
  }

  try {
    const res = await fetch("/api/notifications", {
      method: "DELETE",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store_id: cleanStoreId, ids: dbIds }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: Boolean(res.ok && payload.ok), errorMessage: payload.error };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to delete notifications.",
    };
  }
}

export async function cleanupExpiredReadNotificationsInSupabase(params: {
  storeId: string;
  customerPhone?: string;
}): Promise<{ deletedIds: string[] }> {
  const cleanStoreId = params.storeId.trim();
  const cleanPhone = normalizePhoneForMatch(params.customerPhone);
  if (!cleanStoreId || !cleanPhone || typeof window === "undefined") {
    return { deletedIds: [] };
  }

  const stampKey = `mastar_notif_cleanup_${cleanStoreId}_${cleanPhone}`;
  const oneDayMs = 24 * 60 * 60 * 1000;
  try {
    const lastRunRaw = localStorage.getItem(stampKey);
    const lastRunMs = lastRunRaw ? Number(lastRunRaw) : 0;
    if (Number.isFinite(lastRunMs) && Date.now() - lastRunMs < oneDayMs) {
      return { deletedIds: [] };
    }
  } catch {
    // proceed cleanly
  }

  const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const localReadSet = readLocallyReadNotificationIds(cleanStoreId);

  try {
    const query = new URLSearchParams({
      store_id: cleanStoreId,
      _t: String(Date.now()),
    });
    const res = await fetch(`/api/notifications?${query.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });
    if (!res.ok) {
      return { deletedIds: [] };
    }
    const payload = (await res.json().catch(() => ({}))) as {
      notifications?: Record<string, unknown>[];
      errorMessage?: string | null;
    };
    if (payload.errorMessage || !Array.isArray(payload.notifications)) {
      return { deletedIds: [] };
    }

    const expiredIds = payload.notifications
      .filter((row) => {
        if (isChatLikeNotificationRow(row)) return false;
        // Only silently delete customer-specific read alerts (not store-wide broadcasts)
        const rawPhone = pickString(row.customer_phone, row.phone, row.target_phone);
        if (!rawPhone || row.is_broadcast === true) return false;
        const rowPhone = normalizePhoneForMatch(rawPhone);
        const belongsToCustomer =
          Boolean(rowPhone) &&
          (rowPhone === cleanPhone || rowPhone.slice(-10) === cleanPhone.slice(-10));
        if (!belongsToCustomer) return false;

        const id = pickString(row.id);
        const isRead = Boolean(row.is_read ?? row.read) || (id ? localReadSet.has(id) : false);
        if (!isRead) return false;

        const createdMs = Date.parse(pickString(row.created_at));
        return !Number.isNaN(createdMs) && createdMs < cutoffMs;
      })
      .map((row) => pickString(row.id))
      .filter(Boolean);

    if (expiredIds.length > 0) {
      const delRes = await fetch("/api/notifications", {
        method: "DELETE",
        cache: "no-store",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store_id: cleanStoreId, ids: expiredIds }),
      });
      if (!delRes.ok) {
        return { deletedIds: [] };
      }
      const delPayload = (await delRes.json().catch(() => ({}))) as {
        ok?: boolean;
      };
      if (!delPayload.ok) {
        return { deletedIds: [] };
      }
    }

    try {
      localStorage.setItem(stampKey, String(Date.now()));
    } catch {
      // ignore
    }
    return { deletedIds: expiredIds };
  } catch {
    // silent auto-cleanup
  }

  return { deletedIds: [] };
}

export async function createStoreNotificationInSupabase(input: {
  store_id: string;
  customer_phone: string;
  title: string;
  message: string;
  type: "order" | "review" | "promo" | "announcement";
  order_id?: string;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  const payload = {
    store_id: input.store_id.trim(),
    customer_phone: normalizePhoneForMatch(input.customer_phone),
    title: input.title,
    message: input.message,
    type: input.type,
    order_id: input.order_id,
  };
  if (!payload.store_id) {
    return { ok: false, errorMessage: "Missing store_id." };
  }

  try {
    const res = await fetch("/api/notifications", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const resPayload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && resPayload.ok !== false),
      errorMessage: resPayload.error,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to create notification.",
    };
  }
}

function getReadMessagesStorageKey(storeId: string): string {
  return `mastar_read_chat_msgs_${storeId || "default"}`;
}

function readLocallyReadMessageIds(storeId: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(getReadMessagesStorageKey(storeId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function persistLocallyReadMessageIds(storeId: string, ids: string[]): void {
  if (typeof window === "undefined" || ids.length === 0) return;
  try {
    const existing = readLocallyReadMessageIds(storeId);
    ids.forEach((id) => existing.add(id));
    window.localStorage.setItem(
      getReadMessagesStorageKey(storeId),
      JSON.stringify(Array.from(existing).slice(-250))
    );
  } catch {
    // ignore storage errors
  }
}

function normalizeStoreMessageRow(
  row: Record<string, unknown>,
  localReadSet: Set<string> = new Set()
): StoreMessageRecord {
  const roleCandidates = [
    row.sender_role,
    row.sender_type,
    row.sender,
    row.direction,
    row.role,
  ];
  const isSellerRoleVal = (s: string): boolean =>
    s === "seller" ||
    s === "admin" ||
    s === "merchant" ||
    s === "store" ||
    s === "outbound";
  const isSeller =
    row.is_from_seller === true ||
    roleCandidates.some(
      (v) => typeof v === "string" && isSellerRoleVal(v.trim().toLowerCase())
    );
  const firstNonEmptyRole =
    roleCandidates
      .find((v): v is string => typeof v === "string" && v.trim().length > 0)
      ?.trim()
      .toLowerCase() ?? "";
  const sender_role: StoreMessageRecord["sender_role"] = isSeller
    ? "seller"
    : firstNonEmptyRole === "system"
    ? "system"
    : "customer";
  const rawId =
    typeof row.id === "number" && Number.isFinite(row.id)
      ? String(row.id)
      : pickString(row.id);
  const id =
    rawId ||
    `msg-${pickString(row.created_at)}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;
  const rawStoreId =
    typeof row.store_id === "number" && Number.isFinite(row.store_id)
      ? String(row.store_id)
      : pickString(row.store_id);
  const isReadDb = Boolean(row.is_read ?? row.read);
  return {
    id,
    store_id: rawStoreId,
    customer_name: pickString(row.customer_name) || "Customer",
    customer_phone: pickString(row.customer_phone),
    sender_role,
    message: pickString(row.message, row.body, row.content, row.text),
    is_read: isReadDb || localReadSet.has(id),
    created_at: pickString(row.created_at) || new Date().toISOString(),
  };
}

export async function fetchStoreMessagesFromSupabase(params: {
  storeId: string;
  customerPhone?: string;
}): Promise<{ messages: StoreMessageRecord[]; errorMessage: string | null }> {
  const storeId = params.storeId.trim();
  if (!storeId) return { messages: [], errorMessage: null };
  const localReadSet = readLocallyReadMessageIds(storeId);

  try {
    const query = new URLSearchParams({
      store_id: storeId,
      _t: String(Date.now()),
    });
    if (params.customerPhone?.trim()) {
      query.set("customer_phone", params.customerPhone.trim());
    }
    const res = await fetch(`/api/messages?${query.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });
    const payload = (await res.json().catch(() => ({}))) as {
      messages?: Record<string, unknown>[];
      errorMessage?: string | null;
    };
    const rows = Array.isArray(payload.messages) ? payload.messages : [];
    const normalized: StoreMessageRecord[] = [];
    for (const row of sortRowsNewestFirst(rows)) {
      const msg = normalizeStoreMessageRow(row, localReadSet);
      normalized.push(msg);
      const inlineReply = pickString(row.seller_reply, row.reply);
      if (msg.sender_role === "customer" && inlineReply) {
        const replyId = `reply:${msg.id}`;
        normalized.push({
          id: replyId,
          store_id: msg.store_id,
          customer_name: msg.customer_name,
          customer_phone: msg.customer_phone,
          sender_role: "seller",
          message: inlineReply,
          is_read: localReadSet.has(replyId),
          created_at:
            pickString(row.seller_reply_at, row.replied_at) || msg.created_at,
        });
      }
    }
    return {
      messages: normalized,
      errorMessage: payload.errorMessage || null,
    };
  } catch (err) {
    return {
      messages: [],
      errorMessage:
        err instanceof Error ? err.message : "Failed to fetch store messages.",
    };
  }
}

export async function markStoreMessagesReadInSupabase(
  storeId: string,
  messageIds: string[]
): Promise<void> {
  const cleanStoreId = storeId.trim();
  const ids = messageIds.filter((id) => typeof id === "string" && id.trim());
  if (!cleanStoreId || ids.length === 0) return;

  persistLocallyReadMessageIds(cleanStoreId, ids);
  const dbIds = ids.filter((id) => !id.startsWith("reply:"));
  if (dbIds.length === 0) return;

  try {
    await fetch("/api/messages", {
      method: "PATCH",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store_id: cleanStoreId, ids: dbIds }),
    });
  } catch {
    // local read state already persisted
  }
}

export async function createStoreMessageInSupabase(input: {
  store_id: string;
  customer_name: string;
  customer_phone: string;
  sender_role: "seller" | "customer" | "system";
  message: string;
}): Promise<{ ok: boolean; createdMessage?: StoreMessageRecord; errorMessage?: string }> {
  const payload = {
    store_id: input.store_id.trim(),
    customer_name: input.customer_name.trim() || "Customer",
    customer_phone: normalizePhoneForMatch(input.customer_phone),
    sender_role: input.sender_role,
    message: input.message.trim(),
  };
  if (!payload.store_id || !payload.message) {
    return { ok: false, errorMessage: "Missing store_id or message." };
  }

  try {
    const res = await fetch("/api/messages", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: Record<string, unknown>;
      error?: string;
    };
    return {
      ok: res.ok && body.ok !== false,
      createdMessage: body.message
        ? normalizeStoreMessageRow(body.message)
        : undefined,
      errorMessage: body.error,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to send message.",
    };
  }
}

export async function deleteStoreMessageInSupabase(
  storeId: string,
  messageId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  const cleanStoreId = storeId.trim();
  const cleanId = messageId.trim();
  if (!cleanStoreId || !cleanId) {
    return { ok: false, errorMessage: "Missing store_id or message ID." };
  }

  if (cleanId.startsWith("local-")) {
    return { ok: true };
  }

  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(cleanId)}`, {
      method: "DELETE",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store_id: cleanStoreId }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: Boolean(res.ok && payload.ok), errorMessage: payload.error };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to delete message.",
    };
  }
}

export async function uploadReturnProofImageToSupabase(
  file: File,
  storeId: string
): Promise<{ ok: boolean; url?: string; errorMessage?: string }> {
  if (!file.type.startsWith("image/")) {
    return {
      ok: false,
      errorMessage: "Only image files are allowed for return verification.",
    };
  }

  let processed: { dataUrl: string; base64: string; mimeType: string };
  try {
    processed = await processImageFile(file, 900, 0.72);
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to compress photo.",
    };
  }

  if (supabase) {
    try {
      const blobRes = await fetch(processed.dataUrl);
      const compressedBlob = await blobRes.blob();
      const safeStore = (storeId || "store").replace(/[^a-zA-Z0-9_-]/g, "");
      const path = `${safeStore}/return-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.jpg`;

      for (const bucket of ["return-proofs", "review-media"]) {
        const { error: uploadError } = await supabase.storage
          .from(bucket)
          .upload(path, compressedBlob, {
            cacheControl: "3600",
            upsert: false,
            contentType: "image/jpeg",
          });
        if (!uploadError) {
          const { data } = supabase.storage.from(bucket).getPublicUrl(path);
          if (data?.publicUrl) {
            return { ok: true, url: data.publicUrl };
          }
        }
      }
    } catch {
      // Do not fall back to storing huge base64 image payloads in the database.
    }
  }

  return {
    ok: false,
    errorMessage: "Failed to upload proof image. Please try again.",
  };
}

function normalizeReturnRequestRow(
  row: Record<string, unknown>,
  fallback?: Partial<ReturnRequestRecord>
): ReturnRequestRecord {
  const refundAmount = pickOptionalNumber(
    row.refund_amount,
    row.refunded_amount,
    fallback?.refund_amount
  );

  return {
    id: pickString(row.id, fallback?.id) || undefined,
    store_id: pickString(row.store_id, fallback?.store_id),
    order_id: pickString(row.order_id, fallback?.order_id),
    order_code: pickString(row.order_code, fallback?.order_code),
    customer_name: pickString(row.customer_name, fallback?.customer_name),
    customer_phone: pickString(row.customer_phone, fallback?.customer_phone),
    product_name: pickString(row.product_name, fallback?.product_name),
    request_type:
      pickString(row.request_type, row.type, fallback?.request_type) || "Return",
    refund_method:
      pickString(row.refund_method, row.payment_method, fallback?.refund_method) ||
      undefined,
    refund_account:
      pickString(
        row.refund_account,
        row.refund_account_number,
        row.account_number,
        fallback?.refund_account
      ) || undefined,
    reason: pickString(row.reason, fallback?.reason),
    proof_images: Array.isArray(row.proof_images)
      ? (row.proof_images as string[])
      : fallback?.proof_images || [],
    status: pickString(row.status, fallback?.status) || "Pending",
    seller_note:
      pickString(row.seller_note, row.admin_note, row.note, fallback?.seller_note) ||
      undefined,
    refund_amount: refundAmount !== null ? refundAmount : undefined,
    refund_trx_id:
      pickString(
        row.refund_trx_id,
        row.trx_id,
        row.transaction_id,
        fallback?.refund_trx_id
      ) || undefined,
    created_at:
      pickString(row.created_at, fallback?.created_at) ||
      new Date().toISOString(),
    updated_at: pickString(row.updated_at, fallback?.updated_at) || undefined,
  };
}

export async function createReturnRequestInSupabase(
  input: ReturnRequestRecord
): Promise<{ ok: boolean; request?: ReturnRequestRecord; errorMessage?: string }> {
  const basePayload = {
    store_id: input.store_id.trim(),
    order_id: input.order_id.trim(),
    order_code: input.order_code.trim(),
    customer_name: input.customer_name.trim() || "Customer",
    customer_phone: normalizePhoneForMatch(input.customer_phone),
    product_name: input.product_name.trim() || "Order Item",
    reason: input.reason.trim(),
    proof_images: Array.isArray(input.proof_images) ? input.proof_images : [],
  };

  if (!basePayload.store_id || !basePayload.order_code || !basePayload.reason) {
    return { ok: false, errorMessage: "Missing required return request details." };
  }

  if (basePayload.proof_images.length < 2 || basePayload.proof_images.length > 4) {
    return {
      ok: false,
      errorMessage: "Between 2 and 4 verification photos are required.",
    };
  }

  const requestType = (input.request_type || "Return").trim() || "Return";
  const wantsRefund = /refund/i.test(requestType);
  const refundMethod = wantsRefund ? input.refund_method?.trim() || undefined : undefined;
  const refundAccount = wantsRefund ? input.refund_account?.trim() || undefined : undefined;

  const fullPayload: Record<string, unknown> = {
    ...basePayload,
    request_type: requestType,
    status: "Pending",
  };
  if (refundMethod) fullPayload.refund_method = refundMethod;
  if (refundAccount) fullPayload.refund_account = refundAccount;

  const fallbackRecord: Partial<ReturnRequestRecord> = {
    ...basePayload,
    request_type: requestType,
    refund_method: refundMethod,
    refund_account: refundAccount,
    status: "Pending",
  };

  let saved: ReturnRequestRecord | undefined;
  let errorMsg: string | undefined;

  try {
    const res = await fetch("/api/return-requests", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fullPayload),
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      request?: Record<string, unknown>;
      error?: string;
    };
    if (!res.ok || body.ok === false) {
      errorMsg = body.error || "Failed to submit return request.";
    } else {
      saved = body.request
        ? normalizeReturnRequestRow(body.request, fallbackRecord)
        : normalizeReturnRequestRow(fullPayload, fallbackRecord);
    }
  } catch (err) {
    errorMsg =
      err instanceof Error
        ? err.message
        : "Failed to submit return request.";
  }

  if (errorMsg) {
    return { ok: false, errorMessage: errorMsg };
  }

  // Notify seller / customer notification log preserving existing store_notifications columns
  const accountSummary =
    refundMethod || refundAccount
      ? ` (${[refundMethod, refundAccount].filter(Boolean).join(": ")})`
      : "";
  void createStoreNotificationInSupabase({
    store_id: basePayload.store_id,
    customer_phone: basePayload.customer_phone,
    title: `${requestType} Request · #${basePayload.order_code}`,
    message: `${basePayload.customer_name} requested ${requestType} for ${basePayload.product_name}${accountSummary}: ${basePayload.reason}`,
    type: "order",
    order_id: basePayload.order_code,
  });

  return {
    ok: true,
    request: saved || normalizeReturnRequestRow(fullPayload, fallbackRecord),
  };
}

export async function updateReturnRequestInSupabase(
  input: ReturnRequestRecord
): Promise<{ ok: boolean; request?: ReturnRequestRecord; errorMessage?: string }> {
  const storeId = input.store_id.trim();
  const orderCode = input.order_code.trim();
  const requestId = input.id?.trim() || "";
  const reason = input.reason.trim();
  const proofImages = Array.isArray(input.proof_images) ? input.proof_images : [];

  if (!storeId || !orderCode || !reason) {
    return { ok: false, errorMessage: "Missing required return request details." };
  }

  if (proofImages.length < 2 || proofImages.length > 4) {
    return {
      ok: false,
      errorMessage: "Between 2 and 4 verification photos are required.",
    };
  }

  const requestType = (input.request_type || "Return").trim() || "Return";
  const wantsRefund = /refund/i.test(requestType);
  const refundMethod = wantsRefund ? input.refund_method?.trim() || "" : "";
  const refundAccount = wantsRefund ? input.refund_account?.trim() || "" : "";

  const fullUpdates: Record<string, unknown> = {
    request_type: requestType,
    refund_method: refundMethod || null,
    refund_account: refundAccount || null,
    reason,
    proof_images: proofImages,
    status: "Pending",
  };

  const fallbackRecord: Partial<ReturnRequestRecord> = {
    ...input,
    store_id: storeId,
    order_code: orderCode,
    request_type: requestType,
    refund_method: refundMethod || undefined,
    refund_account: refundAccount || undefined,
    reason,
    proof_images: proofImages,
    status: "Pending",
  };

  let saved: ReturnRequestRecord | undefined;
  let errorMsg: string | undefined;

  try {
    const res = await fetch("/api/return-requests", {
      method: "PATCH",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: requestId || undefined,
        store_id: storeId,
        order_code: orderCode,
        ...fullUpdates,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      request?: Record<string, unknown>;
      error?: string;
    };
    if (!res.ok || body.ok === false) {
      errorMsg = body.error || "Failed to update return request.";
    } else {
      saved = body.request
        ? normalizeReturnRequestRow(body.request, fallbackRecord)
        : normalizeReturnRequestRow(fullUpdates, fallbackRecord);
    }
  } catch (err) {
    errorMsg =
      err instanceof Error
        ? err.message
        : "Failed to update return request.";
  }

  if (errorMsg) {
    return { ok: false, errorMessage: errorMsg };
  }

  const cleanPhone = normalizePhoneForMatch(input.customer_phone);
  const cleanName = input.customer_name.trim() || "Customer";
  const accountSummary =
    refundMethod || refundAccount
      ? ` (${[refundMethod, refundAccount].filter(Boolean).join(": ")})`
      : "";

  void createStoreNotificationInSupabase({
    store_id: storeId,
    customer_phone: cleanPhone,
    title: `${requestType} Updated & Resubmitted · #${orderCode}`,
    message: `${cleanName} updated details for ${input.product_name}${accountSummary}: ${reason}`,
    type: "order",
    order_id: orderCode,
  });

  return {
    ok: true,
    request: saved || normalizeReturnRequestRow(fullUpdates, fallbackRecord),
  };
}

export async function fetchReturnRequestsFromSupabase(params: {
  storeId: string;
  customerPhone?: string;
}): Promise<{ requests: ReturnRequestRecord[]; errorMessage: string | null }> {
  const storeId = params.storeId.trim();
  if (!storeId) return { requests: [], errorMessage: null };

  const mapRows = (rows: Record<string, unknown>[]): ReturnRequestRecord[] =>
    sortRowsNewestFirst(rows)
      .filter((row) => notificationMatchesCustomer(row, params.customerPhone))
      .map((row) => normalizeReturnRequestRow(row));

  try {
    const query = new URLSearchParams({
      store_id: storeId,
      _t: String(Date.now()),
    });
    if (params.customerPhone?.trim()) {
      query.set("customer_phone", params.customerPhone.trim());
    }
    const res = await fetch(`/api/return-requests?${query.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });
    const payload = (await res.json().catch(() => ({}))) as {
      requests?: Record<string, unknown>[];
      errorMessage?: string | null;
    };
    const rows = Array.isArray(payload.requests) ? payload.requests : [];
    return {
      requests: mapRows(rows),
      errorMessage: payload.errorMessage || null,
    };
  } catch {
    return { requests: [], errorMessage: null };
  }
}

export async function deleteReturnRequestInSupabase(
  request: Pick<ReturnRequestRecord, "id" | "store_id" | "order_code" | "proof_images">
): Promise<{ ok: boolean; errorMessage?: string }> {
  const cleanStoreId = request.store_id.trim();
  const cleanId = request.id?.trim() || "";
  const cleanCode = request.order_code.trim();

  if (!cleanStoreId || (!cleanId && !cleanCode)) {
    return { ok: false, errorMessage: "Missing return request identifier." };
  }

  try {
    const res = await fetch("/api/return-requests", {
      method: "DELETE",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: cleanId || undefined,
        store_id: cleanStoreId,
        order_code: cleanCode || undefined,
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: Boolean(res.ok && payload.ok), errorMessage: payload.error };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to cancel return request.",
    };
  }
}

function normalizeLandingPageBenefits(raw: unknown): string[] {
  const parsed = parseJsonIfString<unknown>(raw, []);
  if (Array.isArray(parsed)) {
    return parsed
      .map((entry) => {
        if (typeof entry === "string") return entry.trim();
        if (entry && typeof entry === "object") {
          const obj = entry as Record<string, unknown>;
          return pickString(obj.text, obj.title, obj.label, obj.benefit, obj.description);
        }
        return "";
      })
      .filter((item) => item.length > 0);
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•✓✔]\s*/, "").trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeLandingPageFaqs(raw: unknown): LandingPageFaq[] {
  const parsed = parseJsonIfString<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  const list: LandingPageFaq[] = [];
  parsed.forEach((entry, idx) => {
    if (!entry || typeof entry !== "object") return;
    const obj = entry as Record<string, unknown>;
    const question = pickString(obj.question, obj.q, obj.title);
    const answer = pickString(obj.answer, obj.a, obj.description, obj.content);
    if (question && answer) {
      list.push({
        id: pickString(obj.id) || `faq-${idx + 1}`,
        question,
        answer,
      });
    }
  });
  return list;
}

function normalizeLandingPagePackages(
  raw: unknown,
  fallbackTitle = ""
): LandingPagePackage[] {
  const parsed = parseJsonIfString<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  const list: LandingPagePackage[] = [];
  const hadExplicitTitle: boolean[] = [];
  parsed.forEach((entry, idx) => {
    if (!entry || typeof entry !== "object") return;
    const obj = entry as Record<string, unknown>;
    const title = pickString(obj.title, obj.name, obj.label, obj.package_name);
    const price = pickOptionalNumber(
      obj.price,
      obj.total_price,
      obj.selling_price,
      obj.offer_price,
      obj.amount
    );
    if (price !== null && (title || price > 0)) {
      hadExplicitTitle.push(Boolean(title));
      const resolvedTitle = title || `Package ${idx + 1}`;
      const compareAt = pickOptionalNumber(
        obj.compare_at_price,
        obj.compareAtPrice,
        obj.regular_price,
        obj.original_price
      );
      const qty = pickOptionalNumber(obj.quantity, obj.qty);
      const rawFreeDelivery = obj.free_delivery ?? obj.freeDelivery;
      const freeDelivery =
        rawFreeDelivery === true ||
        (typeof rawFreeDelivery === "string" &&
          ["true", "1", "yes"].includes(rawFreeDelivery.trim().toLowerCase()));
      const insideDhakaFee = pickOptionalNumber(
        obj.inside_dhaka_fee,
        obj.insideDhakaFee,
        obj.delivery_inside_dhaka
      );
      const outsideDhakaFee = pickOptionalNumber(
        obj.outside_dhaka_fee,
        obj.outsideDhakaFee,
        obj.delivery_outside_dhaka
      );
      const rawCustomZones = parseJsonIfString<unknown>(
        obj.custom_zones ?? obj.customZones,
        []
      );
      const customZones: LandingPageCustomZone[] = [];
      if (Array.isArray(rawCustomZones)) {
        rawCustomZones.forEach((z, zIdx) => {
          if (!z || typeof z !== "object") return;
          const zo = z as Record<string, unknown>;
          const zName = pickString(zo.name, zo.area, zo.label, zo.title);
          const zFee = pickOptionalNumber(zo.fee, zo.charge, zo.price, zo.amount);
          if (zName && zFee !== null && zFee >= 0) {
            customZones.push({
              id: pickString(zo.id) || `pkg-${idx + 1}-zone-${zIdx + 1}`,
              name: zName,
              fee: zFee,
            });
          }
        });
      }

      list.push({
        id: pickString(obj.id) || `pkg-${idx + 1}`,
        title: resolvedTitle,
        subtitle: pickString(obj.subtitle, obj.description, obj.note) || undefined,
        price,
        compareAtPrice:
          compareAt !== null && compareAt > price ? compareAt : undefined,
        badge: pickString(obj.badge, obj.tag, obj.highlight) || undefined,
        quantity: qty !== null && qty >= 1 ? Math.round(qty) : 1,
        free_delivery: freeDelivery || undefined,
        inside_dhaka_fee: insideDhakaFee !== null && insideDhakaFee >= 0 ? insideDhakaFee : null,
        outside_dhaka_fee: outsideDhakaFee !== null && outsideDhakaFee >= 0 ? outsideDhakaFee : null,
        custom_zones: customZones.length > 0 ? customZones : undefined,
      });
    }
  });
  if (list.length === 1 && !hadExplicitTitle[0] && fallbackTitle) {
    list[0].title = fallbackTitle;
  }
  return list;
}

export function normalizeSupabaseLandingPage(
  row: Record<string, unknown>,
  fallbackAccentColor = DEFAULT_FALLBACK_THEME_COLOR
): LandingPageRecord {
  const showCountdownRaw = row.show_countdown;
  const showCountdown =
    showCountdownRaw === true ||
    (typeof showCountdownRaw === "string" &&
      ["true", "1", "yes"].includes(showCountdownRaw.trim().toLowerCase()));

  const rawCountdownMode = pickString(row.countdown_mode).toLowerCase();
  const countdownMode: "date" | "duration" | undefined =
    rawCountdownMode === "date"
      ? "date"
      : rawCountdownMode === "duration"
      ? "duration"
      : undefined;

  return {
    id: pickString(row.id),
    store_id: pickString(row.store_id),
    product_id: pickString(row.product_id, row.linked_product_id),
    slug: pickString(row.slug),
    title: pickString(row.title, row.name, row.headline) || undefined,
    is_active: row.is_active !== false && row.active !== false,
    headline: pickString(row.headline, row.title, row.hero_title),
    subheadline: pickString(
      row.subheadline,
      row.subtitle,
      row.hero_subtitle,
      row.description
    ),
    hero_image: pickString(
      row.hero_image,
      row.hero_image_url,
      row.image_url,
      row.image
    ),
    video_url:
      pickString(row.video_url, row.fb_video_url, row.youtube_url) || undefined,
    accent_color:
      sanitizeThemeColor(
        pickString(row.accent_color, row.primary_color, row.theme_color)
      ) ||
      sanitizeThemeColor(fallbackAccentColor) ||
      DEFAULT_FALLBACK_THEME_COLOR,
    cta_text: pickString(row.cta_text, row.button_text) || "অর্ডার করুন",
    show_countdown: showCountdown,
    countdown_mode: countdownMode,
    countdown_end_at:
      pickString(row.countdown_end_at, row.offer_ends_at, row.end_at) ||
      undefined,
    countdown_days:
      pickOptionalNumber(row.countdown_days, row.timer_days) ?? undefined,
    countdown_hours:
      pickOptionalNumber(row.countdown_hours, row.timer_hours) ?? undefined,
    countdown_minutes:
      pickOptionalNumber(row.countdown_minutes, row.timer_minutes) ?? undefined,
    benefits: normalizeLandingPageBenefits(row.benefits),
    faqs: normalizeLandingPageFaqs(row.faqs),
    packages: normalizeLandingPagePackages(
      row.packages,
      pickString(row.headline, row.title, row.hero_title)
    ),
    fb_pixel_id:
      pickString(row.fb_pixel_id, row.facebook_pixel_id, row.pixel_id) ||
      undefined,
    tiktok_pixel_id:
      pickString(row.tiktok_pixel_id, row.tiktok_id) || undefined,
    ga4_measurement_id:
      pickString(row.ga4_measurement_id, row.ga4_id, row.google_analytics_id) ||
      undefined,
    gtm_container_id:
      pickString(row.gtm_container_id, row.gtm_id, row.google_tag_manager_id) ||
      undefined,
    custom_pixel_code:
      pickString(row.custom_pixel_code, row.custom_pixel, row.head_scripts) ||
      undefined,
    views_count: pickNumber(0, row.views_count, row.view_count, row.views),
  };
}

export async function fetchLandingPageFromSupabase(params: {
  storeId: string;
  slug: string;
  fallbackAccentColor?: string;
}): Promise<{ landingPage: LandingPageRecord | null; errorMessage: string | null }> {
  const storeId = params.storeId.trim();
  const slug = params.slug.trim();
  if (!storeId || !slug) {
    return { landingPage: null, errorMessage: null };
  }

  // 1. Prefer sanitized server endpoint (strips packages[].buying_cost before reaching browser)
  try {
    const query = new URLSearchParams({
      store_id: storeId,
      slug,
      _t: String(Date.now()),
    });
    const res = await fetch(`/api/landing-page?${query.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const payload = (await res.json()) as {
        landingPage?: Record<string, unknown> | null;
        errorMessage?: string | null;
      };
      return {
        landingPage: payload.landingPage
          ? normalizeSupabaseLandingPage(
              payload.landingPage,
              params.fallbackAccentColor
            )
          : null,
        errorMessage: payload.errorMessage || null,
      };
    }
  } catch {
    // Fall through to direct browser public view only if server route is unreachable
  }

  // 2. Fallback to direct browser Supabase client via public view (excludes raw packages)
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("public_landing_pages")
        .select("*")
        .eq("store_id", storeId)
        .eq("slug", slug)
        .eq("is_active", true);

      if (error) {
        return {
          landingPage: null,
          errorMessage: formatSupabaseErrorMessage(error),
        };
      }

      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      if (rows.length > 0) {
        return {
          landingPage: normalizeSupabaseLandingPage(
            rows[0],
            params.fallbackAccentColor
          ),
          errorMessage: null,
        };
      }

      // Case-insensitive fallback if slug casing differs slightly in URL
      const fallbackRes = await supabase
        .from("public_landing_pages")
        .select("*")
        .eq("store_id", storeId)
        .eq("is_active", true);

      if (!fallbackRes.error && Array.isArray(fallbackRes.data)) {
        const lowerSlug = slug.toLowerCase();
        const matched = (fallbackRes.data as Record<string, unknown>[]).find(
          (row) => pickString(row.slug).toLowerCase() === lowerSlug
        );
        if (matched) {
          return {
            landingPage: normalizeSupabaseLandingPage(
              matched,
              params.fallbackAccentColor
            ),
            errorMessage: null,
          };
        }
      }

      return { landingPage: null, errorMessage: null };
    } catch (err) {
      return {
        landingPage: null,
        errorMessage:
          err instanceof Error ? err.message : "Failed to load landing page.",
      };
    }
  }

  return {
    landingPage: null,
    errorMessage: "Failed to load landing page.",
  };
}

export async function incrementLandingPageViewsInSupabase(
  landingPageId: string,
  _currentViewsCount: number
): Promise<void> {
  const cleanId = landingPageId.trim();
  if (!cleanId) return;

  try {
    await fetch("/api/landing-page/view", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cleanId }),
    });
  } catch {
    // non-fatal analytics failure
  }
}

export async function upsertStoreCustomerInSupabase(
  input: StoreCustomerUpsertInput
): Promise<{ ok: boolean; errorMessage?: string }> {
  const storeId = input.store_id.trim();
  const normalizedPhone = normalizePhoneForMatch(input.phone);
  const cleanName = input.name.trim() || "Customer";
  const cleanAddress = input.address.trim();
  const cleanDistrict = input.district?.trim() || "";

  if (!storeId || !normalizedPhone) {
    return {
      ok: false,
      errorMessage: "Missing store_id or customer phone number.",
    };
  }

  try {
    const payload: Record<string, string> = {
      store_id: storeId,
      name: cleanName,
      phone: normalizedPhone,
      address: cleanAddress,
    };
    if (cleanDistrict) {
      payload.district = cleanDistrict;
    }

    const res = await fetch("/api/store-customers", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: Boolean(res.ok && body.ok), errorMessage: body.error };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : "Failed to save store customer.",
    };
  }
}

export async function deleteCustomerAccountAndDataInSupabase(params: {
  storeId: string;
  customerPhone: string;
  avatarUrl?: string | null;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  const storeId = params.storeId.trim();
  const normalizedPhone = normalizePhoneForMatch(params.customerPhone);
  const avatarUrl = params.avatarUrl?.trim() || "";

  if (!storeId && !avatarUrl) {
    return { ok: true };
  }

  // Prefer authenticated server DELETE /api/store-customers (deletes DB + server auth + clears cookie)
  if (storeId && normalizedPhone) {
    try {
      const res = await fetch("/api/store-customers", {
        method: "DELETE",
        cache: "no-store",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: storeId,
          phone: normalizedPhone,
        }),
      });
      if (res.ok) {
        // Server DELETE /api/store-customers removes the customer's stored avatar before clearing the session cookie.
        return { ok: true };
      }
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        errorMessage: payload.error || "Failed to delete account data.",
      };
    } catch (err) {
      return {
        ok: false,
        errorMessage:
          err instanceof Error ? err.message : "Failed to delete account data.",
      };
    }
  }

  if (avatarUrl) {
    await deleteStorageFilesByUrls([avatarUrl]);
  }
  return { ok: true };
}

export interface PublicTrackOrderResult {
  ok: boolean;
  order: Order | null;
  errorMessage?: string;
}

/**
 * Public Order Tracking lookup from Supabase `orders` table (works even when logged out).
 */
export async function fetchPublicTrackedOrderFromSupabase(params: {
  orderCode: string;
  phone?: string;
  storeId?: string;
  requirePhoneMatch?: boolean;
}): Promise<PublicTrackOrderResult> {
  const rawCode = (params.orderCode || "").trim();
  const normalizedTargetCode = rawCode.replace(/^#+/, "").trim().toUpperCase();
  const targetPhone = normalizePhoneForMatch(params.phone);
  const storeId = (params.storeId || "").trim();

  if (!normalizedTargetCode) {
    return { ok: false, order: null, errorMessage: "Order code is required." };
  }
  if (!targetPhone || targetPhone.length < 10) {
    return {
      ok: false,
      order: null,
      errorMessage: "A valid 11-digit mobile number is required to track your order.",
    };
  }

  // Always verify tracking via server endpoint so browser never downloads all store orders
  try {
    const res = await fetch("/api/orders/track", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        store_id: storeId,
        order_code: normalizedTargetCode,
        phone: targetPhone,
      }),
    });
    if (res.ok) {
      const payload = (await res.json()) as {
        ok?: boolean;
        order?: Record<string, unknown> | null;
        error?: string;
      };
      return {
        ok: Boolean(payload.ok),
        order: payload.order ? normalizeSupabaseOrder(payload.order) : null,
        errorMessage: payload.error,
      };
    }
  } catch {
    // fall through if server unreachable
  }

  return {
    ok: false,
    order: null,
    errorMessage: "Order tracking service is currently unavailable.",
  };
}

export type PromoValidationResult =
  | {
      ok: true;
      promo: PromoCodeRecord;
      discount: number;
    }
  | {
      ok: false;
      reason: "invalid" | "expired" | "limit_reached" | "min_order" | "error";
      minOrderAmount?: number;
      errorMessage?: string;
    };

export function calculatePromoDiscount(
  promo: PromoCodeRecord,
  subtotal: number,
  deliveryCharge = 0
): number {
  if (promo.discount_type === "free_delivery" || promo.free_delivery) {
    return Math.max(0, Math.round(Number(deliveryCharge) || 0));
  }
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (safeSubtotal <= 0 || promo.discount_value <= 0) return 0;

  if (promo.discount_type === "percent") {
    let discount = Math.round((safeSubtotal * promo.discount_value) / 100);
    if (
      promo.max_discount !== undefined &&
      promo.max_discount !== null &&
      promo.max_discount > 0
    ) {
      discount = Math.min(discount, promo.max_discount);
    }
    return Math.max(0, Math.min(discount, safeSubtotal));
  }

  return Math.max(0, Math.min(Math.round(promo.discount_value), safeSubtotal));
}

export async function validatePromoCodeInSupabase(
  storeId: string,
  rawCode: string,
  subtotal: number,
  deliveryCharge = 0
): Promise<PromoValidationResult> {
  const cleanStoreId = storeId.trim();
  const cleanCode = rawCode.trim().toUpperCase();
  if (!cleanStoreId || !cleanCode) {
    return { ok: false, reason: "invalid" };
  }

  try {
    const res = await fetch("/api/promo/validate", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        store_id: cleanStoreId,
        code: cleanCode,
        subtotal: Math.max(0, Number(subtotal) || 0),
        deliveryCharge: Math.max(0, Number(deliveryCharge) || 0),
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      valid?: boolean;
      error?: string;
      discount?: number;
      promo?: {
        id?: string;
        code?: string;
        discount_type?: string;
        discount_value?: number;
        max_discount?: number | null;
        min_order_amount?: number | null;
        free_delivery?: boolean;
      };
    };

    if (!payload.valid || !payload.promo) {
      const msg = (payload.error || "").toLowerCase();
      if (msg.includes("expired")) return { ok: false, reason: "expired", errorMessage: payload.error };
      if (msg.includes("usage limit") || msg.includes("limit")) return { ok: false, reason: "limit_reached", errorMessage: payload.error };
      if (msg.includes("minimum")) {
        const m = /(\d+)/.exec(payload.error || "");
        return {
          ok: false,
          reason: "min_order",
          minOrderAmount: m ? Number(m[1]) : undefined,
          errorMessage: payload.error,
        };
      }
      if (!res.ok) return { ok: false, reason: "error", errorMessage: payload.error };
      return { ok: false, reason: "invalid", errorMessage: payload.error };
    }

    const rawType = String(payload.promo.discount_type || "fixed").toLowerCase();
    const isFreeDelivery =
      Boolean(payload.promo.free_delivery) ||
      rawType === "free_delivery" ||
      rawType === "free_shipping";
    const discountType: PromoCodeRecord["discount_type"] = isFreeDelivery
      ? "free_delivery"
      : rawType === "percent" || rawType === "percentage" || rawType === "%"
      ? "percent"
      : "fixed";
    const promo: PromoCodeRecord = {
      id: payload.promo.id || cleanCode,
      store_id: cleanStoreId,
      code: payload.promo.code || cleanCode,
      discount_type: discountType,
      discount_value: Math.max(0, Number(payload.promo.discount_value) || 0),
      min_order_amount: Math.max(0, Number(payload.promo.min_order_amount) || 0),
      max_discount: payload.promo.max_discount ?? null,
      expires_at: null,
      usage_limit: null,
      used_count: 0,
      is_active: true,
      free_delivery: isFreeDelivery || undefined,
    };

    const discount = Math.max(
      0,
      Number(payload.discount) ||
        calculatePromoDiscount(promo, subtotal, deliveryCharge)
    );
    return { ok: true, promo, discount };
  } catch (err) {
    return {
      ok: false,
      reason: "error",
      errorMessage:
        err instanceof Error ? err.message : "Failed to validate promo code.",
    };
  }
}



