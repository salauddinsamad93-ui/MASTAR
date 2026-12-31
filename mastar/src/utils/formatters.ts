import { DEFAULT_STORE_SETTINGS } from "../config/storeConfig";
import { Product, StoreInfo } from "../types/store";

export function formatTaka(amount: number): string {
  const num = Math.round(Number(amount) || 0);
  return `৳${num.toLocaleString("en-IN")}`;
}

export function getFlashSaleStockProgress(product: Product): {
  remainingStock: number;
  claimedPercent: number;
} {
  const remainingStock =
    typeof product.stock === "number" && Number.isFinite(product.stock)
      ? Math.max(0, product.stock)
      : 12;

  if (remainingStock === 0) {
    return { remainingStock: 0, claimedPercent: 100 };
  }

  const sold = Math.max(0, Number(product.sold_count) || 0);
  const claimedPercent =
    sold > 0
      ? Math.min(
          94,
          Math.max(55, Math.round((sold / (sold + remainingStock)) * 100))
        )
      : Math.min(94, Math.max(55, 100 - remainingStock * 2));

  return { remainingStock, claimedPercent };
}

export function isProductFreeDelivery(
  product: Product,
  store?: StoreInfo
): boolean {
  if (product.free_delivery) return true;
  if (
    store &&
    (store.deliveryInsideDhaka === 0 || store.deliveryOutsideDhaka === 0)
  ) {
    return true;
  }

  if (product.specs && typeof product.specs === "object") {
    const negations = [
      "no free delivery",
      "no free shipping",
      "not free",
      "not applicable",
      "paid delivery",
      "ফ্রি ডেলিভারি নেই",
      "ফ্রি ডেলিভারি না",
      "ফ্রি ডেলিভারি নয়",
      "ফ্রি ডেলিভারি নয়",
    ];
    for (const [k, v] of Object.entries(product.specs)) {
      const keyText = k.trim().toLowerCase();
      const valText = (Array.isArray(v) ? v.join(" ") : String(v))
        .trim()
        .toLowerCase();
      const combined = `${keyText} ${valText}`;
      if (negations.some((n) => combined.includes(n))) {
        continue;
      }
      const mentionsFreeKey =
        keyText.includes("free delivery") ||
        keyText.includes("free shipping") ||
        keyText.includes("ফ্রি ডেলিভারি");
      if (mentionsFreeKey) {
        if (
          valText === "no" ||
          valText === "false" ||
          valText === "0" ||
          valText === "none" ||
          valText === "n/a" ||
          valText === "না" ||
          valText === "নেই"
        ) {
          continue;
        }
        return true;
      }
      if (
        valText.includes("free delivery") ||
        valText.includes("free shipping") ||
        valText.includes("ফ্রি ডেলিভারি")
      ) {
        return true;
      }
    }
  }

  return false;
}

export function normalizeBDPhone(phone: string): string {
  const digits = (phone || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("00880") && digits.length === 15) {
    return `0${digits.slice(5)}`;
  }
  if (digits.startsWith("880") && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.length === 10 && digits.startsWith("1")) {
    return `0${digits}`;
  }
  return digits;
}

export function validateBDPhone(phone: string): boolean {
  const cleaned = normalizeBDPhone(phone);
  return /^01[3-9]\d{8}$/.test(cleaned);
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim());
}

export function calculateDeliveryFee(
  district?: string,
  fees: { insideDhaka: number; outsideDhaka: number } = DEFAULT_STORE_SETTINGS.deliveryFees
): number {
  if (!district) return fees.insideDhaka;
  const normalized = district.trim().toLowerCase();
  return normalized === "dhaka" ? fees.insideDhaka : fees.outsideDhaka;
}

export function isInsideDhaka(district?: string): boolean {
  if (!district) return true;
  return district.trim().toLowerCase() === "dhaka";
}

/**
 * Dynamically extracts filterable specification facets strictly from matching products' `specs` JSON.
 * Never returns empty or irrelevant facets.
 */
export function extractDynamicSpecFacets(
  products: Product[]
): Record<string, string[]> {
  const facetMap: Record<string, Set<string>> = {};

  products.forEach((product) => {
    if (!product.specs || typeof product.specs !== "object") return;
    Object.entries(product.specs).forEach(([specKey, specVal]) => {
      if (!facetMap[specKey]) {
        facetMap[specKey] = new Set<string>();
      }
      if (Array.isArray(specVal)) {
        specVal.forEach((v) => {
          const str = String(v).trim();
          if (str) facetMap[specKey].add(str);
        });
      } else if (specVal !== null && specVal !== undefined) {
        const str = String(specVal).trim();
        if (str) facetMap[specKey].add(str);
      }
    });
  });

  const facets: Record<string, string[]> = {};
  Object.entries(facetMap).forEach(([key, set]) => {
    if (set.size > 0) {
      facets[key] = Array.from(set).sort((a, b) => a.localeCompare(b));
    }
  });
  return facets;
}

export function productMatchesSpecFilter(
  product: Product,
  specKey: string,
  selectedValues: string[]
): boolean {
  if (!selectedValues || selectedValues.length === 0) return true;
  const val = product?.specs?.[specKey];
  if (val === undefined || val === null) return false;

  if (Array.isArray(val)) {
    return val.some((item) => selectedValues.includes(String(item)));
  }
  return selectedValues.includes(String(val));
}

export interface PaymentChip {
  id: string;
  label: string;
  tone: "cod" | "bkash" | "nagad" | "rocket" | "upay" | "bank" | "generic";
}

/**
 * Dynamically builds the list of enabled payment method badges strictly from
 * live Supabase store configuration (zero hardcoded fake payment options).
 */
export function getStorePaymentChips(
  store?: StoreInfo,
  language: "en" | "bn" = "en"
): PaymentChip[] {
  if (!store) return [];
  const chips: PaymentChip[] = [];
  const seen = new Set<string>();

  const pushChip = (id: string, label: string, tone: PaymentChip["tone"]) => {
    const key = label.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    chips.push({ id, label, tone });
  };

  if (store.codEnabled !== false) {
    pushChip("cod", language === "bn" ? "ক্যাশ অন ডেলিভারি" : "COD", "cod");
  }

  const resolveTone = (provider: string): PaymentChip["tone"] => {
    const p = provider.trim().toLowerCase();
    if (p.includes("bkash")) return "bkash";
    if (p.includes("nagad")) return "nagad";
    if (p.includes("rocket")) return "rocket";
    if (p.includes("upay")) return "upay";
    return "generic";
  };

  if (store.mobileBankingEnabled !== false && Array.isArray(store.mobileBankingAccounts)) {
    store.mobileBankingAccounts.forEach((acc, idx) => {
      const name = acc.provider?.trim();
      if (name) pushChip(`mb-${idx}`, name, resolveTone(name));
    });
  }

  if (store.paymentConfig?.bkashEnabled || store.bkashMerchant) {
    pushChip("bkash", "bKash", "bkash");
  }
  if (store.paymentConfig?.nagadEnabled || store.nagadMerchant) {
    pushChip("nagad", "Nagad", "nagad");
  }

  if (store.bankPaymentEnabled && (store.bankAccounts?.length ?? 0) > 0) {
    pushChip("bank", language === "bn" ? "ব্যাংক" : "Bank", "bank");
  }

  return chips;
}
