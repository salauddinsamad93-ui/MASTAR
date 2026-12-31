import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  AuthStoreError,
  clearGuestChatCookie,
  clearSessionCookie,
  configureServerAuthSupabase,
  createCustomerAuth,
  deleteCustomerAuthByPhone,
  findCustomerAuthById,
  findCustomerAuthByIdentifier,
  getGuestChatSession,
  getGuestThreadMessageIds,
  getRequestSession,
  hasDuplicateCustomerAuth,
  normalizeBDPhoneServer,
  phonesMatchServer,
  recordGuestThreadMessageId,
  requireCustomerSession,
  setGuestChatCookie,
  setSessionCookie,
  toPublicUser,
  updateCustomerAuth,
  updateCustomerPassword,
  verifyPassword,
} from "./serverAuth.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";
const ALLOWED_STORAGE_BUCKETS = new Set(["review-media", "return-proofs"]);

interface CatalogItemPayload {
  id: string;
  name: string;
  category: string;
  specs?: Record<string, string | string[]>;
}

function isConfiguredEnv(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (
    trimmed.includes("your-project-id") ||
    trimmed.includes("your-supabase") ||
    trimmed.startsWith("MY_")
  ) {
    return false;
  }
  return true;
}

function setNoCacheHeaders(res: express.Response): void {
  res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
}

let cachedSupabaseClient: SupabaseClient | null = null;
let cachedSupabaseKeySig = "";

let warnedMissingServiceKey = false;

function getServerSupabase(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!isConfiguredEnv(serviceKey) && !warnedMissingServiceKey) {
    warnedMissingServiceKey = true;
    console.warn(
      "[MASTAR server] SUPABASE_SERVICE_ROLE_KEY is not configured; falling back to anon key. Do NOT apply 0003_rls_hardening.sql until SUPABASE_SERVICE_ROLE_KEY is set."
    );
  }
  // Prefer privileged service role key on server when configured; fall back to anon key.
  const key = (
    serviceKey ||
    process.env.SUPABASE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!isConfiguredEnv(url) || !isConfiguredEnv(key)) {
    return null;
  }

  const sig = `${url}|${key}`;
  if (cachedSupabaseClient && cachedSupabaseKeySig === sig) {
    return cachedSupabaseClient;
  }

  cachedSupabaseClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
  cachedSupabaseKeySig = sig;
  return cachedSupabaseClient;
}

configureServerAuthSupabase(getServerSupabase, () =>
  isConfiguredEnv((process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim())
);

const DEFAULT_SUBDOMAIN = "deshbajar.mastarstore.com";
const TENANT_ROOT_SUFFIX = ".mastarstore.com";
const LEGACY_TENANT_SUFFIXES = [".vexiso.com"];

function getServerStoreId(row: Record<string, unknown>): string {
  const raw = row.id ?? row.store_id;
  return raw !== null && raw !== undefined ? String(raw).trim() : "";
}

function extractServerTenantSlug(hostname: string): string | null {
  const cleanHost = hostname.trim().toLowerCase().replace(/:\d+$/, "");
  const matchedSuffix = [TENANT_ROOT_SUFFIX, ...LEGACY_TENANT_SUFFIXES].find((s) =>
    cleanHost.endsWith(s)
  );
  if (!matchedSuffix) return null;
  const prefix = cleanHost.slice(0, -matchedSuffix.length).trim();
  if (!prefix || prefix === "www") return null;
  return prefix;
}

function isServerStoreActive(row: Record<string, unknown>): boolean {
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

function serverRowMatchesSlug(row: Record<string, unknown>, rawSlug: string): boolean {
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

function getServerRowTimestamp(row: Record<string, unknown>): number {
  const created =
    typeof row.created_at === "string" ? Date.parse(row.created_at) : NaN;
  if (!Number.isNaN(created)) return created;
  const updated =
    typeof row.updated_at === "string" ? Date.parse(row.updated_at) : NaN;
  if (!Number.isNaN(updated)) return updated;
  return 0;
}

function sortServerRowsNewestFirst(
  rows: Record<string, unknown>[]
): Record<string, unknown>[] {
  return rows
    .map((row, idx) => ({ row, idx, ts: getServerRowTimestamp(row) }))
    .sort((a, b) => {
      if (b.ts !== a.ts) return b.ts - a.ts;
      return b.idx - a.idx;
    })
    .map((item) => item.row);
}

function isServerProductActive(row: Record<string, unknown>): boolean {
  if (!row) return false;
  if (row.is_active === false || row.active === false) return false;
  if (typeof row.status === "string") {
    const st = row.status.trim().toLowerCase();
    if (
      st === "archived" ||
      st === "inactive" ||
      st === "draft" ||
      st === "deleted"
    ) {
      return false;
    }
  }
  return true;
}

function resolveStoreRowOnServer(
  storeRows: Record<string, unknown>[],
  opts: { storeId?: string; storeSlug?: string; hostname?: string }
): {
  store: Record<string, unknown> | null;
  storeId: string;
} {
  const urlStoreId = (opts.storeId || "").trim();
  const hostSlug = opts.hostname ? extractServerTenantSlug(opts.hostname) : null;
  const effectiveSlug = ((opts.storeSlug || "").trim() || hostSlug || "").toLowerCase();

  if (urlStoreId) {
    const match =
      storeRows.find((row) => getServerStoreId(row) === urlStoreId) || null;
    return {
      store: match,
      storeId: match ? getServerStoreId(match) : urlStoreId,
    };
  }

  if (effectiveSlug) {
    const match =
      storeRows.find((row) => serverRowMatchesSlug(row, effectiveSlug)) || null;
    if (match) {
      return {
        store: match,
        storeId: getServerStoreId(match),
      };
    }
  }

  if (storeRows.length > 0) {
    const defaultMatch = storeRows.find((row) =>
      serverRowMatchesSlug(row, DEFAULT_SUBDOMAIN)
    );
    if (defaultMatch) {
      return {
        store: defaultMatch,
        storeId: getServerStoreId(defaultMatch),
      };
    }

    const activeStores = storeRows.filter(isServerStoreActive);
    const pool = activeStores.length > 0 ? activeStores : storeRows;
    const newestFirst = sortServerRowsNewestFirst(pool);
    const picked = newestFirst[0] || null;
    return {
      store: picked,
      storeId: picked ? getServerStoreId(picked) : "",
    };
  }

  return { store: null, storeId: "" };
}

function stripMerchantPricing(row: Record<string, unknown>): Record<string, unknown> {
  const sanitized = { ...row };
  delete sanitized.buying_price;
  delete sanitized.buying_cost;
  delete sanitized.cost_price;
  delete sanitized.purchase_price;
  delete sanitized.min_price;
  return sanitized;
}

function stripOrderForPublic(row: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!row) return null;
  const out: Record<string, unknown> = { ...row };
  if (Array.isArray(out.items)) {
    out.items = (out.items as unknown[]).map((it) => {
      if (!it || typeof it !== "object" || Array.isArray(it)) return it;
      return stripMerchantPricing(it as Record<string, unknown>);
    });
  }
  return out;
}

function stripLandingPageForPublic(row: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!row) return null;
  const out: Record<string, unknown> = { ...row };
  if (Array.isArray(out.packages)) {
    out.packages = (out.packages as unknown[]).map((pk) => {
      if (!pk || typeof pk !== "object" || Array.isArray(pk)) return pk;
      return stripMerchantPricing(pk as Record<string, unknown>);
    });
  }
  return out;
}

function getServerProductTitle(p: Record<string, unknown>): string {
  for (const cand of [p.title, p.name, p.product_name]) {
    if (typeof cand === "string" && cand.trim()) return cand.trim();
  }
  return "Product";
}

function parseJsonObjectSafe(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function parseJsonArraySafe(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
}

function isPhoneBlockedByStore(storeRec: Record<string, unknown>, phone: string): boolean {
  const cleanPhone = normalizeBDPhoneServer(phone);
  if (!cleanPhone || cleanPhone.length < 10) return false;
  const paymentCfg = parseJsonObjectSafe(storeRec.payment_config) || {};
  const blockedRaw = paymentCfg.blocked_phones;
  const list = parseJsonArraySafe(blockedRaw);
  return list.some((entry) => {
    if (typeof entry === "string" || typeof entry === "number") {
      return phonesMatchServer(entry, cleanPhone);
    }
    if (entry && typeof entry === "object") {
      const rec = entry as Record<string, unknown>;
      return phonesMatchServer(rec.phone ?? rec.mobile ?? rec.number, cleanPhone);
    }
    return false;
  });
}

function computeStoreAdvanceDiscountServer(
  storeRec: Record<string, unknown>,
  subtotal: number,
  isAdvance: boolean
): number {
  if (!isAdvance || subtotal <= 0) return 0;
  const paymentCfg = parseJsonObjectSafe(storeRec.payment_config) || {};
  const rawEnabled =
    storeRec.advance_payment_enabled ??
    paymentCfg.advance_payment_enabled ??
    paymentCfg.advance_enabled;
  const enabled =
    rawEnabled === true ||
    (typeof rawEnabled === "string" &&
      ["true", "1", "yes"].includes(rawEnabled.trim().toLowerCase()));
  if (!enabled) return 0;

  const rawAmount = Number(
    storeRec.advance_discount_amount ??
      paymentCfg.advance_discount_amount ??
      storeRec.advance_payment_discount ??
      0
  );
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) return 0;

  const rawType = String(
    storeRec.advance_discount_type ??
      paymentCfg.advance_discount_type ??
      "fixed"
  )
    .trim()
    .toLowerCase();
  if (rawType === "percentage" || rawType === "percent" || rawType === "%") {
    return Math.min(subtotal, Math.round((subtotal * Math.min(100, rawAmount)) / 100));
  }
  return Math.min(subtotal, Math.round(rawAmount));
}

interface VariantResolution {
  matched: boolean;
  price: number;
  stock: number | null;
  pathIds: string[];
  label: string;
}

function resolveVariantFromTree(
  rawTree: unknown,
  variantIdRaw: unknown,
  variantLabelRaw: unknown,
  basePrice: number,
  baseStock: number | null
): VariantResolution {
  const tree = parseJsonObjectSafe(rawTree);
  if (!tree || !Array.isArray(tree.options) || tree.options.length === 0) {
    return {
      matched: false,
      price: basePrice,
      stock: baseStock,
      pathIds: [],
      label: typeof variantLabelRaw === "string" ? variantLabelRaw.trim() : "",
    };
  }

  const idSegments =
    typeof variantIdRaw === "string" && variantIdRaw.trim()
      ? variantIdRaw
          .trim()
          .split("__")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const labelStr = typeof variantLabelRaw === "string" ? variantLabelRaw.trim() : "";
  const labelSegments = labelStr
    ? labelStr
        .split(/\s*[•|/]\s*/)
        .map((part) => {
          const idx = part.indexOf(":");
          return (idx >= 0 ? part.slice(idx + 1) : part).trim().toLowerCase();
        })
        .filter(Boolean)
    : [];

  let currentGroup: Record<string, unknown> | null = tree;
  let resolvedPrice = basePrice;
  let resolvedStock = baseStock;
  const pathIds: string[] = [];
  const labelParts: string[] = [];
  let depth = 0;

  while (currentGroup && Array.isArray(currentGroup.options) && currentGroup.options.length > 0) {
    const opts = currentGroup.options as Record<string, unknown>[];
    let picked: Record<string, unknown> | undefined;

    if (idSegments[depth]) {
      picked = opts.find((o) => String(o.id ?? "").trim() === idSegments[depth]);
    }
    if (!picked && labelSegments[depth]) {
      picked = opts.find(
        (o) => String(o.label ?? o.name ?? "").trim().toLowerCase() === labelSegments[depth]
      );
    }
    if (!picked) {
      break;
    }

    const optId = String(picked.id ?? "").trim();
    if (optId) pathIds.push(optId);
    const groupName = String(currentGroup.group_name ?? "Option").trim();
    const optLabel = String(picked.label ?? picked.name ?? "").trim();
    if (optLabel) labelParts.push(`${groupName}: ${optLabel}`);

    if (picked.price !== undefined && picked.price !== null && picked.price !== "") {
      const p = Number(picked.price);
      if (Number.isFinite(p) && p > 0) resolvedPrice = p;
    }
    if (picked.stock !== undefined && picked.stock !== null && picked.stock !== "") {
      const s = Number(picked.stock);
      if (Number.isFinite(s)) resolvedStock = s;
    }

    currentGroup = parseJsonObjectSafe(picked.sub_variants);
    depth += 1;
  }

  if (pathIds.length === 0) {
    return {
      matched: false,
      price: basePrice,
      stock: baseStock,
      pathIds: [],
      label: labelStr,
    };
  }

  return {
    matched: true,
    price: resolvedPrice,
    stock: resolvedStock,
    pathIds,
    label: labelStr || labelParts.join(" • "),
  };
}

function mutateVariantTreeStock(
  rawTree: unknown,
  pathIds: string[],
  delta: number
): Record<string, unknown> | null {
  const tree = parseJsonObjectSafe(rawTree);
  if (!tree || pathIds.length === 0) return null;
  const clone = JSON.parse(JSON.stringify(tree)) as Record<string, unknown>;
  let currentGroup: Record<string, unknown> | null = clone;
  let lastStockNode: Record<string, unknown> | null = null;

  for (const targetId of pathIds) {
    if (!currentGroup || !Array.isArray(currentGroup.options)) break;
    const opts = currentGroup.options as Record<string, unknown>[];
    const match = opts.find((o) => String(o.id ?? "").trim() === targetId);
    if (!match) break;
    if (match.stock !== undefined && match.stock !== null && match.stock !== "") {
      const n = Number(match.stock);
      if (Number.isFinite(n)) lastStockNode = match;
    }
    const parsedSub = parseJsonObjectSafe(match.sub_variants);
    if (parsedSub) {
      match.sub_variants = parsedSub;
      currentGroup = parsedSub;
    } else {
      currentGroup = null;
    }
  }

  if (!lastStockNode) return null;
  const current = Number(lastStockNode.stock);
  lastStockNode.stock = Math.max(0, Math.round((Number.isFinite(current) ? current : 0) + delta));
  return clone;
}

function getAllowedDeliveryCharges(
  storeRec: Record<string, unknown>,
  matchedPkg: Record<string, unknown> | null,
  allProductsFreeDelivery: boolean
): Set<number> {
  const allowed = new Set<number>();
  if (allProductsFreeDelivery) {
    allowed.add(0);
  }
  const addFee = (val: unknown) => {
    if (val === null || val === undefined || val === "") return;
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0) allowed.add(Math.round(n));
  };

  if (matchedPkg) {
    const pkgFree =
      matchedPkg.free_delivery === true ||
      String(matchedPkg.free_delivery ?? "").toLowerCase() === "true";
    if (pkgFree) {
      allowed.add(0);
    }
    addFee(matchedPkg.inside_dhaka_fee ?? matchedPkg.insideDhakaFee ?? matchedPkg.delivery_inside_dhaka);
    addFee(matchedPkg.outside_dhaka_fee ?? matchedPkg.outsideDhakaFee ?? matchedPkg.delivery_outside_dhaka);
    for (const z of parseJsonArraySafe(matchedPkg.custom_zones ?? matchedPkg.customZones)) {
      const zo = parseJsonObjectSafe(z);
      if (zo) addFee(zo.fee ?? zo.charge ?? zo.price ?? zo.amount);
    }
  }

  addFee(storeRec.delivery_inside_dhaka ?? 60);
  addFee(storeRec.delivery_outside_dhaka ?? 120);
  for (const area of parseJsonArraySafe(storeRec.custom_delivery_areas)) {
    const ao = parseJsonObjectSafe(area);
    if (ao) addFee(ao.charge ?? ao.fee ?? ao.delivery_charge ?? ao.delivery_fee ?? ao.price);
  }

  return allowed;
}

let warnedMissingStockRpc = false;

function isMissingRpcError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST202" ||
    err.code === "42883" ||
    /could not find the function.*apply_order_stock_deltas_atomic/i.test(String(err.message || "")) ||
    /function .*apply_order_stock_deltas_atomic.* does not exist/i.test(String(err.message || ""))
  );
}

const DECIMAL_QTY_RE = /^-?[0-9]+(\.[0-9]+)?$/;

function parseStrictStockQuantity(rawQty: unknown): number | null {
  if (rawQty === undefined) return 1;
  let num: number;
  if (typeof rawQty === "number") {
    num = rawQty;
  } else if (typeof rawQty === "string") {
    const trimmed = rawQty.trim();
    if (!DECIMAL_QTY_RE.test(trimmed)) return null;
    num = Number(trimmed);
  } else {
    return null;
  }
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 1000000) return null;
  return rounded;
}

function buildStockRpcItems(items: unknown[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const rawItem of items) {
    const item = parseJsonObjectSafe(rawItem);
    if (!item) continue;
    const prodId = String(item.product_id ?? item.id ?? "").trim();
    if (!prodId) continue;
    const rawQty = item.quantity;
    const qtyValue =
      typeof rawQty === "number" && !Number.isFinite(rawQty)
        ? String(rawQty)
        : rawQty;
    const rawVPath = Array.isArray(item.variant_path)
      ? (item.variant_path as unknown[]).filter(
          (s): s is string => typeof s === "string" && s.trim().length > 0
        )
      : [];
    const vPath =
      rawVPath.length > 0
        ? rawVPath
        : typeof item.variant_id === "string" && item.variant_id.trim()
        ? item.variant_id
            .trim()
            .split("__")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    out.push({
      product_id: prodId,
      ...(qtyValue !== undefined ? { quantity: qtyValue } : {}),
      title: typeof item.title === "string" ? item.title : typeof item.name === "string" ? item.name : undefined,
      ...(vPath.length > 0 ? { variant_path: vPath } : {}),
    });
  }
  return out;
}

async function reserveOrderStockAtomic(
  supabase: SupabaseClient,
  storeId: string,
  items: unknown[]
): Promise<{ ok: true; usedRpc: boolean } | { ok: false; status: number; error: string }> {
  const rpcItems = buildStockRpcItems(items);
  if (rpcItems.length === 0) {
    return { ok: true, usedRpc: false };
  }
  const { data, error } = await supabase.rpc("apply_order_stock_deltas_atomic", {
    p_store_id: storeId,
    p_items: rpcItems,
    p_direction: "decrement",
  });
  if (error) {
    if (isMissingRpcError(error)) {
      if (!warnedMissingStockRpc) {
        warnedMissingStockRpc = true;
        console.warn(
          "[MASTAR server] apply_order_stock_deltas_atomic RPC not found; falling back to non-atomic stock updates. Apply supabase/migrations/0006_postgres_auth_atomic_stock_public_views.sql to prevent concurrent overselling."
        );
      }
      return { ok: true, usedRpc: false };
    }
    return {
      ok: false,
      status: 500,
      error: "Unable to verify inventory right now. Please try again.",
    };
  }
  const res = parseJsonObjectSafe(data);
  if (!res || typeof res.ok !== "boolean") {
    return {
      ok: false,
      status: 500,
      error: "Unable to verify inventory right now. Please try again.",
    };
  }
  if (res.ok === true) {
    return { ok: true, usedRpc: true };
  }
  const code = String(res.code ?? "");
  const title = String(res.title ?? "Product");
  if (code === "insufficient_stock") {
    const avail = Number(res.available ?? 0);
    return {
      ok: false,
      status: 409,
      error:
        avail <= 0
          ? `Product "${title}" is out of stock.`
          : `Only ${avail} unit(s) available for "${title}".`,
    };
  }
  if (code === "inactive") {
    return {
      ok: false,
      status: 409,
      error: `Product "${title}" is no longer available.`,
    };
  }
  if (code === "not_found") {
    return {
      ok: false,
      status: 400,
      error: `Product "${title}" was not found in this store.`,
    };
  }
  return {
    ok: false,
    status: 400,
    error: String(res.error ?? "Invalid order item."),
  };
}

interface StockDeltaResult {
  ok: boolean;
  usedRpc: boolean;
  error?: string;
}

const PENDING_ORDER_STATUSES = new Set([
  "pending",
  "pending_12h",
  "pending (12h)",
  "pending (12h window)",
]);

const PENDING_ORDER_STATUS_VALUES = [
  "pending",
  "Pending",
  "PENDING",
  "pending_12h",
  "Pending_12h",
  "pending (12h)",
  "Pending (12h)",
  "pending (12h window)",
  "Pending (12h Window)",
  "Pending (12h window)",
];

const CANCELLED_ORDER_STATUS_VALUES = [
  "cancelled",
  "Cancelled",
  "CANCELLED",
  "canceled",
  "Canceled",
  "CANCELED",
];

async function applyProductStockDeltas(
  supabase: SupabaseClient,
  storeId: string,
  items: unknown[],
  direction: "decrement" | "restore"
): Promise<StockDeltaResult> {
  const rpcItems = buildStockRpcItems(items);
  if (rpcItems.length > 0) {
    try {
      const { data, error } = await supabase.rpc("apply_order_stock_deltas_atomic", {
        p_store_id: storeId,
        p_items: rpcItems,
        p_direction: direction,
      });
      if (!error) {
        const res = parseJsonObjectSafe(data);
        if (!res || res.ok !== true) {
          const msg = String(res?.error ?? `Atomic stock ${direction} rejected.`);
          console.error(
            `[MASTAR server] Atomic stock ${direction} rejected:`,
            res || data
          );
          return { ok: false, usedRpc: true, error: msg };
        }
        return { ok: true, usedRpc: true };
      }
      if (!isMissingRpcError(error)) {
        console.error(`[MASTAR server] Atomic stock ${direction} failed:`, error.message);
        return { ok: false, usedRpc: true, error: error.message };
      }
      if (!warnedMissingStockRpc) {
        warnedMissingStockRpc = true;
        console.warn(
          "[MASTAR server] apply_order_stock_deltas_atomic RPC not found; falling back to non-atomic stock updates. Apply supabase/migrations/0006_postgres_auth_atomic_stock_public_views.sql."
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[MASTAR server] Atomic stock ${direction} threw:`, msg);
      return { ok: false, usedRpc: true, error: msg };
    }
  }

  const sign = direction === "decrement" ? -1 : 1;
  const failures: string[] = [];
  for (const rawItem of items) {
    const item = parseJsonObjectSafe(rawItem);
    if (!item) continue;
    const prodId = String(item.product_id ?? item.id ?? "").trim();
    if (!prodId) continue;
    const qty = parseStrictStockQuantity(item.quantity);
    if (qty === null) continue;
    try {
      const { data: prodRow, error: fetchErr } = await supabase
        .from("products")
        .select("id, stock, sold_count, variants_tree")
        .eq("store_id", storeId)
        .eq("id", prodId)
        .maybeSingle();
      if (fetchErr) {
        failures.push(`product ${prodId}: ${fetchErr.message}`);
        console.error(
          `[MASTAR server] Fallback stock ${direction} fetch failed for ${prodId}:`,
          fetchErr.message
        );
        continue;
      }
      if (!prodRow || typeof prodRow !== "object") continue;
      const prod = prodRow as Record<string, unknown>;
      const patch: Record<string, unknown> = {};
      const currentStock = getServerProductStock(prod);
      if (currentStock !== null) {
        patch.stock = Math.max(0, Math.round(currentStock + sign * qty));
      }
      const currentSold = Number(prod.sold_count ?? 0);
      if (Number.isFinite(currentSold)) {
        patch.sold_count = Math.max(0, Math.round(currentSold - sign * qty));
      }
      const rawVPath = Array.isArray(item.variant_path)
        ? (item.variant_path as unknown[]).filter(
            (s): s is string => typeof s === "string" && s.trim().length > 0
          )
        : [];
      const vPath =
        rawVPath.length > 0
          ? rawVPath
          : typeof item.variant_id === "string" && item.variant_id.trim()
          ? item.variant_id
              .trim()
              .split("__")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
      if (vPath.length > 0 && prod.variants_tree) {
        const nextTree = mutateVariantTreeStock(prod.variants_tree, vPath, sign * qty);
        if (nextTree) patch.variants_tree = nextTree;
      }
      if (Object.keys(patch).length > 0) {
        const { error: updateErr } = await supabase
          .from("products")
          .update(patch)
          .eq("store_id", storeId)
          .eq("id", prodId);
        if (updateErr) {
          failures.push(`product ${prodId}: ${updateErr.message}`);
          console.error(
            `[MASTAR server] Fallback stock ${direction} update failed for ${prodId}:`,
            updateErr.message
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failures.push(`product ${prodId}: ${msg}`);
      console.error(
        `[MASTAR server] Fallback stock ${direction} threw for ${prodId}:`,
        msg
      );
    }
  }

  return failures.length > 0
    ? { ok: false, usedRpc: false, error: failures.join("; ") }
    : { ok: true, usedRpc: false };
}

async function insertSellerNotificationServer(
  supabase: SupabaseClient,
  input: { store_id: string; title: string; message: string; type?: string }
): Promise<void> {
  try {
    await supabase.from("notifications").insert([
      {
        store_id: input.store_id,
        title: input.title,
        message: input.message,
        type: input.type || "new_orders",
        is_read: false,
      },
    ]);
  } catch {
    // non-blocking
  }
}

async function insertCustomerNotificationServer(
  supabase: SupabaseClient,
  input: {
    store_id: string;
    customer_phone?: string | null;
    customer_name?: string | null;
    order_id?: string | null;
    title: string;
    message: string;
    type?: string;
    source?: string;
  }
): Promise<void> {
  try {
    await supabase.from("store_notifications").insert([
      {
        store_id: input.store_id,
        customer_phone: input.customer_phone || null,
        customer_name: input.customer_name || null,
        order_id: input.order_id || null,
        title: input.title,
        message: input.message,
        type: input.type || "order",
        source: input.source || "system",
        is_broadcast: false,
        is_read: false,
      },
    ]);
  } catch {
    // non-blocking
  }
}

async function verifySellerBearerForStore(
  supabase: SupabaseClient,
  req: express.Request,
  storeId: string
): Promise<boolean> {
  const authHeader =
    typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  const accessToken = match ? match[1].trim() : "";
  if (!accessToken || !storeId) return false;
  try {
    const { data: userData, error: authErr } = await supabase.auth.getUser(accessToken);
    const userId = userData?.user?.id;
    if (authErr || !userId) return false;
    const { data: storeRow } = await supabase
      .from("stores")
      .select("id, owner_id, user_id")
      .eq("id", storeId)
      .maybeSingle();
    if (!storeRow) return false;
    const rec = storeRow as Record<string, unknown>;
    const ownerId =
      typeof rec.owner_id === "string" && rec.owner_id.trim()
        ? rec.owner_id.trim()
        : typeof rec.user_id === "string" && rec.user_id.trim()
        ? rec.user_id.trim()
        : "";
    return Boolean(ownerId && ownerId === userId);
  } catch {
    return false;
  }
}

const SENSITIVE_GATEWAY_KEYS = [
  "api_key",
  "apiKey",
  "api_secret",
  "apiSecret",
  "secret_key",
  "secretKey",
  "store_id",
  "storeId",
  "store_password",
  "storePassword",
  "webhook_url",
  "webhookUrl",
  "webhook_secret",
  "webhookSecret",
];

// Explicit allowlist matching `public.public_stores` in migration 0006.
// `payment_config` is included separately after sanitization.
const PUBLIC_STORE_ALLOWED_KEYS = [
  "id",
  "name",
  "slug",
  "subdomain",
  "tagline",
  "category",
  "custom_categories",
  "is_active",
  "status",
  "logo_url",
  "banner_url",
  "banner_title",
  "banner_subtitle",
  "hero_banners",
  "hero_banner_interval_sec",
  "custom_sections",
  "section_order",
  "primary_color",
  "custom_domain",
  "theme",
  "theme_id",
  "announcement_text",
  "announcement_bar",
  "announcement_direction",
  "auto_welcome_message",
  "whatsapp_number",
  "telegram_number",
  "support_email",
  "address",
  "support_links",
  "delivery_inside_dhaka",
  "delivery_outside_dhaka",
  "delivery_time_inside",
  "delivery_time_outside",
  "delivery_inside_days",
  "delivery_outside_days",
  "custom_delivery_areas",
  "free_cancel_enabled",
  "free_cancel_hours",
  "cod_enabled",
  "mobile_banking_enabled",
  "mobile_banking_accounts",
  "bank_payment_enabled",
  "bank_accounts",
  "advance_payment_enabled",
  "advance_discount_type",
  "advance_discount_amount",
  "return_policy_enabled",
  "custom_return_policy",
  "custom_refund_policy",
  "store_policies",
  "store_pixel_id",
  "tiktok_pixel_id",
  "ga4_measurement_id",
  "gtm_container_id",
  "custom_pixel_code",
  "created_at",
  "updated_at",
] as const;

function sanitizePaymentConfigForPublic(raw: unknown): unknown {
  if (raw === null || raw === undefined) return raw;
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      } else {
        return {};
      }
    } catch {
      return {};
    }
  } else if (typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else {
    return {};
  }

  const out: Record<string, unknown> = { ...obj };
  delete out.blocked_phones;
  delete out.courier_config;
  delete out.coupons;
  delete out.promo_codes;
  for (const secretKey of SENSITIVE_GATEWAY_KEYS) {
    delete out[secretKey];
  }

  for (const sectionKey of ["personal_auto", "official_gateway"] as const) {
    const section = out[sectionKey];
    if (section && typeof section === "object" && !Array.isArray(section)) {
      const cleanSection: Record<string, unknown> = {
        ...(section as Record<string, unknown>),
      };
      for (const secretKey of SENSITIVE_GATEWAY_KEYS) {
        delete cleanSection[secretKey];
      }
      out[sectionKey] = cleanSection;
    }
  }

  return out;
}

function pickAllowlistedPublicStoreFields(
  source: Record<string, unknown>
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const key of PUBLIC_STORE_ALLOWED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      clean[key] = source[key];
    }
  }
  if (Object.prototype.hasOwnProperty.call(source, "payment_config")) {
    clean.payment_config = sanitizePaymentConfigForPublic(source.payment_config);
  }
  return clean;
}

function sanitizeStoreForPublic(
  row: Record<string, unknown> | null
): Record<string, unknown> | null {
  if (!row) return null;
  const sanitized = pickAllowlistedPublicStoreFields(row);

  // Also sanitize legacy nested `settings` object/JSON with the exact same allowlist
  if (Object.prototype.hasOwnProperty.call(row, "settings") && row.settings != null) {
    let settingsObj: Record<string, unknown> | null = null;
    if (typeof row.settings === "string") {
      try {
        const parsed = JSON.parse(row.settings);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          settingsObj = parsed as Record<string, unknown>;
        }
      } catch {
        settingsObj = null;
      }
    } else if (
      typeof row.settings === "object" &&
      !Array.isArray(row.settings)
    ) {
      settingsObj = row.settings as Record<string, unknown>;
    }
    if (settingsObj) {
      sanitized.settings = pickAllowlistedPublicStoreFields(settingsObj);
    }
  }

  return sanitized;
}

async function fetchStoreProductsOnServer(
  supabase: SupabaseClient,
  storeId: string
): Promise<{
  products: Record<string, unknown>[];
  errorMessage: string | null;
}> {
  if (!storeId) return { products: [], errorMessage: null };

  const res = await supabase.from("products").select("*").eq("store_id", storeId);
  if (res.error || !Array.isArray(res.data)) {
    return {
      products: [],
      errorMessage: res.error ? res.error.message : "Failed to fetch products.",
    };
  }

  const products = sortServerRowsNewestFirst(
    res.data as Record<string, unknown>[]
  )
    .filter(isServerProductActive)
    .map(stripMerchantPricing);

  return { products, errorMessage: null };
}

function getRequestHostname(req: express.Request): string {
  if (typeof req.query.host === "string" && req.query.host.trim()) {
    return req.query.host.trim();
  }
  const forwarded = req.headers["x-forwarded-host"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return typeof req.headers.host === "string" ? req.headers.host : "";
}

function extractOrderAddress(row: Record<string, unknown>): Record<string, unknown> {
  if (typeof row.delivery_address === "string") {
    try {
      const parsed = JSON.parse(row.delivery_address);
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  } else if (row.delivery_address && typeof row.delivery_address === "object") {
    return row.delivery_address as Record<string, unknown>;
  }
  return {};
}

function orderMatchesCustomer(
  row: Record<string, unknown>,
  customerId: string,
  customerPhone: string
): boolean {
  const addr = extractOrderAddress(row);
  if (customerId) {
    const cid =
      typeof row.customer_id === "string"
        ? row.customer_id.trim()
        : typeof addr.customer_id === "string"
        ? addr.customer_id.trim()
        : "";
    if (cid && cid === customerId) return true;
  }
  if (customerPhone && customerPhone.length >= 10) {
    const phones = [
      row.sender_phone,
      row.customer_phone,
      row.customer_mobile,
      addr.phone,
    ];
    if (phones.some((p) => phonesMatchServer(p, customerPhone))) {
      return true;
    }
  }
  return false;
}

function getStoreCancelWindowMs(storeRow: Record<string, unknown> | null): {
  enabled: boolean;
  windowMs: number;
} {
  if (!storeRow) return { enabled: true, windowMs: 12 * 60 * 60 * 1000 };
  const enabled =
    storeRow.free_cancel_enabled !== false &&
    storeRow.enable_free_cancel !== false;
  const rawHours = Number(
    storeRow.free_cancel_hours ?? storeRow.cancel_window_hours ?? 12
  );
  const hours = Number.isFinite(rawHours) && rawHours > 0 ? rawHours : 12;
  return { enabled, windowMs: hours * 60 * 60 * 1000 };
}

function normalizeSafeStoragePath(raw: string): string | null {
  if (typeof raw !== "string") return null;
  let candidate = raw.trim();
  if (!candidate) return null;
  try {
    // Reject double-encoded traversal too
    candidate = decodeURIComponent(candidate).trim();
  } catch {
    return null;
  }
  const clean = candidate.replace(/^\/+/, "");
  if (
    !clean ||
    clean.includes("..") ||
    clean.includes("\\") ||
    clean.includes("//") ||
    clean.includes("\0")
  ) {
    return null;
  }
  return clean;
}

function getConfiguredSupabaseOrigin(): string {
  const raw = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
  if (!isConfiguredEnv(raw)) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

function isStoragePathScopedToStore(objPath: string, storeId: string): boolean {
  const safeStore = storeId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeStore) return false;
  if (!objPath.includes("/")) return true;
  const firstSegment = objPath.split("/")[0];
  return firstSegment === safeStore;
}

function parseStorageObjectPath(rawUrl: string): { bucket: string; path: string } | null {
  try {
    const parsed = new URL(rawUrl);
    const expectedOrigin = getConfiguredSupabaseOrigin();
    if (expectedOrigin && parsed.origin !== expectedOrigin) {
      return null;
    }
    const m = /^\/storage\/v1\/object\/(?:(?:public|sign|authenticated)\/)?([^/]+)\/(.+)$/.exec(
      parsed.pathname
    );
    if (!m) return null;
    const bucket = decodeURIComponent(m[1]).trim();
    const objPath = normalizeSafeStoragePath(m[2]);
    if (!ALLOWED_STORAGE_BUCKETS.has(bucket) || !objPath) {
      return null;
    }
    return { bucket, path: objPath };
  } catch {
    return null;
  }
}

function collectMediaRefs(
  value: unknown,
  fallbackBucket: string,
  into: Map<string, Set<string>>
): void {
  if (!Array.isArray(value)) return;
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) continue;
    const trimmed = item.trim();
    const parsed = parseStorageObjectPath(trimmed);
    const target = parsed
      ? parsed
      : !/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("data:")
      ? { bucket: fallbackBucket, path: normalizeSafeStoragePath(trimmed) }
      : null;
    if (!target || !target.path || !ALLOWED_STORAGE_BUCKETS.has(target.bucket)) continue;
    let set = into.get(target.bucket);
    if (!set) {
      set = new Set<string>();
      into.set(target.bucket, set);
    }
    set.add(target.path);
  }
}

async function verifyMediaUrlsNotHijacked(
  supabase: SupabaseClient,
  opts: {
    storeId: string;
    sessionSub: string;
    sessionPhone: string;
    urls: string[];
    fallbackBucket: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const candidateTargets: Array<{ bucket: string; path: string }> = [];
  for (const raw of opts.urls) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("data:")) continue;
    const parsed = parseStorageObjectPath(trimmed);
    if (parsed) {
      if (!isStoragePathScopedToStore(parsed.path, opts.storeId)) {
        return { ok: false, error: "Media URL does not belong to this store." };
      }
      candidateTargets.push(parsed);
      continue;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      // Reject URLs pointing to disallowed Supabase storage buckets on our project origin
      const expectedOrigin = getConfiguredSupabaseOrigin();
      try {
        const u = new URL(trimmed);
        if (
          expectedOrigin &&
          u.origin === expectedOrigin &&
          u.pathname.startsWith("/storage/v1/object/")
        ) {
          return { ok: false, error: "Unsupported or disallowed storage media URL." };
        }
      } catch {
        return { ok: false, error: "Invalid media URL." };
      }
      continue;
    }
    const cleanRel = normalizeSafeStoragePath(trimmed);
    if (!cleanRel || !isStoragePathScopedToStore(cleanRel, opts.storeId)) {
      return { ok: false, error: "Invalid media reference path." };
    }
    candidateTargets.push({ bucket: opts.fallbackBucket, path: cleanRel });
  }

  if (candidateTargets.length === 0) return { ok: true };

  const [reviewsRes, returnsRes] = await Promise.all([
    supabase
      .from("reviews")
      .select("customer_id, customer_phone, media_urls")
      .eq("store_id", opts.storeId),
    supabase
      .from("return_requests")
      .select("customer_phone, proof_images, photos")
      .eq("store_id", opts.storeId),
  ]);
  if (reviewsRes.error || returnsRes.error) {
    return { ok: false, error: "Unable to verify media ownership." };
  }

  const otherRefs = new Map<string, Set<string>>();
  for (const row of (Array.isArray(reviewsRes.data) ? reviewsRes.data : []) as Record<string, unknown>[]) {
    const owns =
      (typeof row.customer_id === "string" && row.customer_id.trim() === opts.sessionSub) ||
      phonesMatchServer(row.customer_phone, opts.sessionPhone);
    if (!owns) collectMediaRefs(row.media_urls, "review-media", otherRefs);
  }
  for (const row of (Array.isArray(returnsRes.data) ? returnsRes.data : []) as Record<string, unknown>[]) {
    const owns = phonesMatchServer(row.customer_phone, opts.sessionPhone);
    if (!owns) {
      collectMediaRefs(row.proof_images, "return-proofs", otherRefs);
      collectMediaRefs(row.photos, "return-proofs", otherRefs);
    }
  }

  for (const t of candidateTargets) {
    if (otherRefs.get(t.bucket)?.has(t.path)) {
      return { ok: false, error: "One or more media URLs belong to another customer." };
    }
  }
  return { ok: true };
}

async function removeUnsharedStoreStorageObjects(
  supabase: SupabaseClient,
  storeId: string,
  urls: string[],
  fallbackBucket: string
): Promise<void> {
  if (urls.length === 0) return;
  const candidateByBucket = new Map<string, string[]>();
  for (const raw of urls) {
    const parsed = parseStorageObjectPath(raw);
    const target = parsed
      ? parsed
      : !/^https?:\/\//i.test(raw.trim())
      ? { bucket: fallbackBucket, path: normalizeSafeStoragePath(raw) }
      : null;
    if (!target || !target.path || !ALLOWED_STORAGE_BUCKETS.has(target.bucket)) continue;
    if (!isStoragePathScopedToStore(target.path, storeId)) continue;
    const list = candidateByBucket.get(target.bucket) || [];
    if (!list.includes(target.path)) list.push(target.path);
    candidateByBucket.set(target.bucket, list);
  }
  if (candidateByBucket.size === 0) return;

  const [reviewsRes, returnsRes] = await Promise.all([
    supabase.from("reviews").select("media_urls").eq("store_id", storeId),
    supabase.from("return_requests").select("proof_images, photos").eq("store_id", storeId),
  ]);
  const stillReferenced = new Map<string, Set<string>>();
  for (const row of (Array.isArray(reviewsRes.data) ? reviewsRes.data : []) as Record<string, unknown>[]) {
    collectMediaRefs(row.media_urls, "review-media", stillReferenced);
  }
  for (const row of (Array.isArray(returnsRes.data) ? returnsRes.data : []) as Record<string, unknown>[]) {
    collectMediaRefs(row.proof_images, "return-proofs", stillReferenced);
    collectMediaRefs(row.photos, "return-proofs", stillReferenced);
  }

  for (const [bucket, paths] of candidateByBucket.entries()) {
    const safePaths = paths.filter((p) => !stillReferenced.get(bucket)?.has(p));
    if (safePaths.length > 0) {
      await supabase.storage.from(bucket).remove(safePaths);
    }
  }
}

async function upsertStoreCustomerInSupabase(
  supabase: SupabaseClient,
  input: {
    store_id: string;
    name?: string;
    phone: string;
    email?: string;
    district?: string;
    address?: string;
    allowUpdate?: boolean;
  }
): Promise<{ ok: boolean; error?: string }> {
  const cleanPhone = normalizeBDPhoneServer(input.phone);
  if (!input.store_id || cleanPhone.length < 10) {
    return { ok: false, error: "Invalid store_id or customer phone." };
  }

  const { data: existingRows, error: selectErr } = await supabase
    .from("store_customers")
    .select("*")
    .eq("store_id", input.store_id);

  if (selectErr) {
    return { ok: false, error: selectErr.message };
  }

  const rows = Array.isArray(existingRows)
    ? (existingRows as Record<string, unknown>[])
    : [];
  const matched = rows.find((row) =>
    phonesMatchServer(row.phone ?? row.mobile ?? "", cleanPhone)
  );

  if (matched && matched.id) {
    if (!input.allowUpdate) {
      // Guest/unverified callers are insert-only: never overwrite an existing customer row
      return { ok: true };
    }
    const updatePayload: Record<string, unknown> = { phone: cleanPhone };
    if (typeof input.name === "string" && input.name.trim()) {
      const cleanName = input.name.trim().slice(0, 120);
      updatePayload.name = cleanName;
      updatePayload.full_name = cleanName;
    }
    if (input.address !== undefined) {
      updatePayload.address = input.address.trim().slice(0, 500);
    }
    if (input.email) updatePayload.email = input.email.trim().slice(0, 180);
    if (input.district) updatePayload.district = input.district.trim().slice(0, 100);
    if (Object.keys(updatePayload).length <= 1) {
      return { ok: true };
    }
    const { error: updErr } = await supabase
      .from("store_customers")
      .update(updatePayload)
      .eq("store_id", input.store_id)
      .eq("id", String(matched.id));
    if (updErr) {
      // Do NOT fall through and insert a duplicate row on update error.
      return { ok: false, error: updErr.message };
    }
    return { ok: true };
  }

  const cleanName =
    typeof input.name === "string" && input.name.trim()
      ? input.name.trim().slice(0, 120)
      : "Customer";
  const insertPayload: Record<string, unknown> = {
    store_id: input.store_id,
    name: cleanName,
    full_name: cleanName,
    phone: cleanPhone,
    address: (input.address ?? "").trim().slice(0, 500),
  };
  if (input.email) insertPayload.email = input.email.trim().slice(0, 180);
  if (input.district) insertPayload.district = input.district.trim().slice(0, 100);

  const { error: insErr } = await supabase
    .from("store_customers")
    .insert([insertPayload]);
  if (insErr) {
    return { ok: false, error: insErr.message };
  }
  return { ok: true };
}

async function computePromoDiscountOnServer(
  supabase: SupabaseClient,
  storeId: string,
  codeRaw: string,
  subtotal: number,
  deliveryCharge: number
): Promise<{
  valid: boolean;
  promoRow: Record<string, unknown> | null;
  discount: number;
  freeDelivery: boolean;
  minOrderAmount: number;
  maxDiscount: number;
  error?: string;
}> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) {
    return { valid: false, promoRow: null, discount: 0, freeDelivery: false, minOrderAmount: 0, maxDiscount: 0, error: "Enter a promo code." };
  }

  const { data, error } = await supabase
    .from("promo_codes")
    .select("*")
    .eq("store_id", storeId);

  if (error || !Array.isArray(data)) {
    return { valid: false, promoRow: null, discount: 0, freeDelivery: false, minOrderAmount: 0, maxDiscount: 0, error: "Unable to validate promo code." };
  }

  const row = (data as Record<string, unknown>[]).find(
    (r) => String(r.code ?? "").trim().toUpperCase() === code
  );
  if (!row) {
    return { valid: false, promoRow: null, discount: 0, freeDelivery: false, minOrderAmount: 0, maxDiscount: 0, error: "Promo code not found." };
  }
  if (row.is_active === false || row.active === false) {
    return { valid: false, promoRow: null, discount: 0, freeDelivery: false, minOrderAmount: 0, maxDiscount: 0, error: "This promo code is inactive." };
  }

  const expiresRaw = row.expires_at ?? row.expiry_date ?? row.valid_until;
  if (typeof expiresRaw === "string" && expiresRaw.trim()) {
    const expTs = Date.parse(expiresRaw);
    if (!Number.isNaN(expTs) && Date.now() > expTs) {
      return { valid: false, promoRow: null, discount: 0, freeDelivery: false, minOrderAmount: 0, maxDiscount: 0, error: "This promo code has expired." };
    }
  }

  const maxUses = Number(row.usage_limit ?? row.max_uses ?? 0);
  const usedCount = Math.max(
    Number(row.used_count ?? 0) || 0,
    Number(row.usage_count ?? 0) || 0,
    Number(row.times_used ?? 0) || 0
  );
  if (maxUses > 0 && usedCount >= maxUses) {
    return { valid: false, promoRow: null, discount: 0, freeDelivery: false, minOrderAmount: 0, maxDiscount: 0, error: "This promo code has reached its usage limit." };
  }

  const minSpend = Math.max(
    0,
    Number(row.min_order_amount ?? 0) || 0,
    Number(row.min_order ?? 0) || 0,
    Number(row.min_spend ?? 0) || 0,
    Number(row.minimum_spend ?? 0) || 0
  );
  if (minSpend > 0 && subtotal < minSpend) {
    return {
      valid: false,
      promoRow: null,
      discount: 0,
      freeDelivery: false,
      minOrderAmount: minSpend,
      maxDiscount: 0,
      error: `Minimum order of ৳${Math.round(minSpend)} required for this promo code.`,
    };
  }

  const dType = String(row.discount_type ?? row.type ?? "fixed").trim().toLowerCase();
  const dValue = Math.max(0, Number(row.discount_value ?? row.value ?? 0));
  const maxDiscount = Math.max(
    0,
    Number(row.max_discount ?? 0) || 0,
    Number(row.max_discount_amount ?? 0) || 0
  );

  if (dType === "free_delivery" || dType === "free_shipping") {
    return {
      valid: true,
      promoRow: row,
      discount: Math.max(0, deliveryCharge),
      freeDelivery: true,
      minOrderAmount: minSpend,
      maxDiscount,
    };
  }

  let discount = 0;
  if (dType === "percentage" || dType === "percent" || dType === "%") {
    discount = (subtotal * Math.min(100, dValue)) / 100;
    if (maxDiscount > 0) discount = Math.min(discount, maxDiscount);
  } else {
    discount = dValue;
  }

  discount = Math.min(subtotal, Math.max(0, Math.round(discount)));
  return { valid: true, promoRow: row, discount, freeDelivery: false, minOrderAmount: minSpend, maxDiscount };
}

function getServerProductPrice(p: Record<string, unknown>): number {
  const candidates = [
    p.selling_price,
    p.sale_price,
    p.discount_price,
    p.offer_price,
    p.price,
  ];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function getServerProductStock(p: Record<string, unknown>): number | null {
  const raw = p.stock ?? p.stock_quantity ?? p.inventory_count ?? p.qty;
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  // Lightweight health check for Render / uptime probes
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // =========================================================================
  // Customer Authentication (Express HTTP-only sessions + scrypt hashing)
  // =========================================================================
  app.get("/api/auth/session", async (req, res) => {
    setNoCacheHeaders(res);
    const session = getRequestSession(req);
    const requestedStoreId =
      typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";

    if (!session) {
      res.json({ authenticated: false, user: null });
      return;
    }
    if (requestedStoreId && session.store_id !== requestedStoreId) {
      res.json({ authenticated: false, user: null, storeMismatch: true });
      return;
    }
    try {
      const rec = await findCustomerAuthById(session.store_id, session.sub);
      if (!rec) {
        clearSessionCookie(req, res);
        res.json({ authenticated: false, user: null });
        return;
      }
      res.json({ authenticated: true, user: toPublicUser(rec) });
    } catch {
      res.status(500).json({ authenticated: false, user: null, error: "Failed to verify session." });
    }
  });

  app.post("/api/auth/register", async (req, res) => {
    setNoCacheHeaders(res);
    const body = (req.body || {}) as Record<string, unknown>;
    const storeId = typeof body.store_id === "string" ? body.store_id.trim() : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const mobile = normalizeBDPhoneServer(body.mobile);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const addressRaw = (body.address && typeof body.address === "object"
      ? body.address
      : {}) as Record<string, unknown>;
    const division = typeof addressRaw.division === "string" ? addressRaw.division.trim() : "";
    const district = typeof addressRaw.district === "string" ? addressRaw.district.trim() : "";
    const upazila = typeof addressRaw.upazila === "string" ? addressRaw.upazila.trim() : "";
    const exactAddress =
      typeof addressRaw.exactAddress === "string" ? addressRaw.exactAddress.trim() : "";

    if (!storeId) {
      res.status(400).json({ ok: false, error: "Active store is required." });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ ok: false, error: "Please enter your full name." });
      return;
    }
    if (!/^01[3-9]\d{8}$/.test(mobile)) {
      res.status(400).json({
        ok: false,
        error: "Enter a valid 11-digit Bangladesh mobile number starting with 01.",
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ ok: false, error: "Please enter a valid email address." });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ ok: false, error: "Password must be at least 6 characters long." });
      return;
    }
    if (!division || !district || !upazila || exactAddress.length < 5) {
      res.status(400).json({
        ok: false,
        error: "Please provide your Division, District, Upazila, and exact delivery address.",
      });
      return;
    }

    let user;
    try {
      if (await hasDuplicateCustomerAuth(storeId, mobile, email)) {
        res.status(409).json({
          ok: false,
          error: "An account with this mobile number or email already exists. Please Sign In.",
        });
        return;
      }

      user = await createCustomerAuth({
        store_id: storeId,
        fullName,
        mobile,
        email,
        password,
        address: { division, district, upazila, exactAddress },
      });
    } catch (err) {
      if (err instanceof AuthStoreError) {
        const status =
          err.code === "DUPLICATE_ACCOUNT" ? 409 : err.code === "INVALID_INPUT" ? 400 : 500;
        res.status(status).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: "Failed to create customer account." });
      return;
    }

    const supabase = getServerSupabase();
    if (supabase) {
      try {
        await upsertStoreCustomerInSupabase(supabase, {
          store_id: storeId,
          name: fullName,
          phone: mobile,
          email,
          district,
          address: `${exactAddress}, ${upazila}, ${district}, ${division}`,
        });
      } catch {
        // non-blocking profile sync
      }
    }

    setSessionCookie(req, res, user);
    res.status(201).json({ ok: true, user: toPublicUser(user) });
  });

  app.post("/api/auth/login", async (req, res) => {
    setNoCacheHeaders(res);
    const body = (req.body || {}) as Record<string, unknown>;
    const storeId = typeof body.store_id === "string" ? body.store_id.trim() : "";
    const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!storeId || !identifier || !password) {
      res.status(400).json({
        ok: false,
        error: "Please enter your mobile number or email and password.",
      });
      return;
    }

    try {
      const rec = await findCustomerAuthByIdentifier(storeId, identifier);
      if (!rec || !verifyPassword(password, rec.passwordSalt, rec.passwordDigest)) {
        res.status(401).json({
          ok: false,
          error: "Account not found or incorrect password. New customer? Switch to Register.",
        });
        return;
      }

      setSessionCookie(req, res, rec);
      res.json({ ok: true, user: toPublicUser(rec) });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to sign in. Please try again." });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    setNoCacheHeaders(res);
    clearSessionCookie(req, res);
    clearGuestChatCookie(req, res);
    res.json({ ok: true });
  });

  app.post("/api/auth/change-password", async (req, res) => {
    setNoCacheHeaders(res);
    const session = requireCustomerSession(req, res);
    if (!session) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const currentPassword =
      typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";
    if (!currentPassword || !newPassword) {
      res.status(400).json({ ok: false, error: "Current and new passwords are required." });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ ok: false, error: "New password must be at least 6 characters long." });
      return;
    }
    try {
      const result = await updateCustomerPassword(
        session.store_id,
        session.sub,
        currentPassword,
        newPassword
      );
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error || "Unable to change password." });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: "Unable to change password." });
    }
  });

  app.patch("/api/auth/profile", async (req, res) => {
    setNoCacheHeaders(res);
    const session = requireCustomerSession(req, res);
    if (!session) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const patch: {
      fullName?: string;
      mobile?: string;
      email?: string;
      address?: { division: string; district: string; upazila: string; exactAddress: string };
      avatarUrl?: string;
    } = {};

    if (typeof body.fullName === "string" && body.fullName.trim().length >= 2) {
      patch.fullName = body.fullName.trim();
    }
    if (typeof body.mobile === "string") {
      const cleanPhone = normalizeBDPhoneServer(body.mobile);
      if (!/^01[3-9]\d{8}$/.test(cleanPhone)) {
        res.status(400).json({ ok: false, error: "Invalid Bangladesh mobile number." });
        return;
      }
      patch.mobile = cleanPhone;
    }
    if (typeof body.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
      patch.email = body.email.trim().toLowerCase();
    }
    if (body.address && typeof body.address === "object") {
      const a = body.address as Record<string, unknown>;
      if (
        typeof a.division === "string" &&
        typeof a.district === "string" &&
        typeof a.upazila === "string" &&
        typeof a.exactAddress === "string"
      ) {
        patch.address = {
          division: a.division.trim(),
          district: a.district.trim(),
          upazila: a.upazila.trim(),
          exactAddress: a.exactAddress.trim(),
        };
      }
    }
    if (typeof body.avatarUrl === "string") {
      patch.avatarUrl = body.avatarUrl.trim();
    }

    let updated;
    try {
      if (patch.mobile !== undefined || patch.email !== undefined) {
        const hasDup = await hasDuplicateCustomerAuth(
          session.store_id,
          patch.mobile || "",
          patch.email || "",
          session.sub
        );
        if (hasDup) {
          res.status(409).json({
            ok: false,
            error: "Another account already uses this mobile number or email address.",
          });
          return;
        }
      }

      updated = await updateCustomerAuth(session.store_id, session.sub, patch);
    } catch (err) {
      if (err instanceof AuthStoreError) {
        const status =
          err.code === "DUPLICATE_ACCOUNT" ? 409 : err.code === "INVALID_INPUT" ? 400 : 500;
        res.status(status).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: "Failed to update customer profile." });
      return;
    }
    if (!updated) {
      res.status(404).json({ ok: false, error: "Customer account not found." });
      return;
    }

    const supabase = getServerSupabase();
    if (supabase) {
      try {
        const addrStr = updated.address
          ? `${updated.address.exactAddress}, ${updated.address.upazila}, ${updated.address.district}, ${updated.address.division}`
          : "";
        await upsertStoreCustomerInSupabase(supabase, {
          store_id: updated.store_id,
          name: updated.fullName,
          phone: updated.mobile,
          email: updated.email,
          district: updated.address?.district,
          address: addrStr,
          allowUpdate: true,
        });
      } catch {
        // non-blocking
      }
    }

    // Refresh cookie in case phone/email changed
    setSessionCookie(req, res, updated);
    res.json({ ok: true, user: toPublicUser(updated) });
  });

  // =========================================================================
  // Unified Live Multi-Tenant Supabase Storefront Endpoint
  // =========================================================================
  app.get("/api/storefront", async (req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    if (!supabase) {
      res.json({
        store: null,
        storeId: "",
        storeCount: 0,
        urlPreview: "",
        errorMessage: "Store backend is not configured.",
        products: [],
        banners: [],
        connected: false,
      });
      return;
    }

    try {
      const storeId =
        typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
      const storeSlug =
        typeof req.query.store === "string" ? req.query.store.trim() : "";
      const hostname = getRequestHostname(req);

      const storesRes = await supabase.from("stores").select("*");
      const storeRows =
        !storesRes.error && Array.isArray(storesRes.data)
          ? (storesRes.data as Record<string, unknown>[])
          : [];

      const resolved = resolveStoreRowOnServer(storeRows, {
        storeId,
        storeSlug,
        hostname,
      });

      const productResult = await fetchStoreProductsOnServer(
        supabase,
        resolved.storeId
      );

      let banners: Record<string, unknown>[] = [];
      if (resolved.storeId) {
        try {
          const bannersRes = await supabase
            .from("banners")
            .select("*")
            .eq("store_id", resolved.storeId);
          if (!bannersRes.error && Array.isArray(bannersRes.data)) {
            banners = (bannersRes.data as Record<string, unknown>[])
              .filter((row) => row && row.is_active !== false)
              .sort((a, b) => {
                const orderA = Number.isFinite(Number(a.sort_order))
                  ? Number(a.sort_order)
                  : Number.MAX_SAFE_INTEGER;
                const orderB = Number.isFinite(Number(b.sort_order))
                  ? Number(b.sort_order)
                  : Number.MAX_SAFE_INTEGER;
                if (orderA !== orderB) return orderA - orderB;
                return getServerRowTimestamp(b) - getServerRowTimestamp(a);
              });
          }
        } catch {
          banners = [];
        }
      }

      let errorMessage: string | null = null;
      if (storesRes.error) {
        errorMessage = "Unable to load store details.";
      } else if (storeRows.length === 0) {
        errorMessage = "No active store is available right now.";
      } else if (productResult.errorMessage) {
        errorMessage = "Unable to load store products.";
      }

      res.json({
        store: sanitizeStoreForPublic(resolved.store),
        storeId: resolved.storeId,
        storeCount: storeRows.length,
        urlPreview: "",
        errorMessage,
        products: productResult.products,
        banners,
        connected: true,
      });
    } catch {
      res.json({
        store: null,
        storeId: "",
        storeCount: 0,
        urlPreview: "",
        errorMessage: "Unexpected error loading storefront.",
        products: [],
        banners: [],
        connected: true,
      });
    }
  });

  // =========================================================================
  // Server-side Promo Validation & Public Order Tracking (no full-table leaks)
  // =========================================================================
  app.post("/api/promo/validate", async (req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({ valid: false, error: "Backend is not configured." });
      return;
    }
    const storeId = typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    const subtotal = Math.max(0, Number(req.body?.subtotal) || 0);
    const deliveryCharge = Math.max(0, Number(req.body?.deliveryCharge) || 0);

    if (!storeId || !code) {
      res.status(400).json({ valid: false, error: "Store ID and promo code are required." });
      return;
    }

    const result = await computePromoDiscountOnServer(
      supabase,
      storeId,
      code,
      subtotal,
      deliveryCharge
    );
    if (!result.valid || !result.promoRow) {
      res.json({ valid: false, error: result.error || "Invalid promo code." });
      return;
    }

    res.json({
      valid: true,
      promo: {
        id: result.promoRow.id,
        code: String(result.promoRow.code ?? code).trim().toUpperCase(),
        discount_type: result.promoRow.discount_type ?? result.promoRow.type ?? "fixed",
        discount_value: Number(result.promoRow.discount_value ?? result.promoRow.value ?? 0),
        max_discount: result.maxDiscount > 0 ? result.maxDiscount : null,
        min_order_amount: result.minOrderAmount > 0 ? result.minOrderAmount : null,
        free_delivery: result.freeDelivery,
      },
      discount: result.discount,
    });
  });

  app.post("/api/orders/track", async (req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({ ok: false, order: null, error: "Backend is not configured." });
      return;
    }
    const storeId = typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const orderCode = typeof req.body?.order_code === "string" ? req.body.order_code.trim() : "";
    const phone = normalizeBDPhoneServer(req.body?.phone);

    if (!storeId || !orderCode || phone.length < 10) {
      res.status(400).json({
        ok: false,
        order: null,
        error: "Please provide order code and a valid 11-digit mobile number.",
      });
      return;
    }

    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("store_id", storeId)
        .eq("order_code", orderCode);

      if (error || !Array.isArray(data)) {
        res.json({ ok: true, order: null });
        return;
      }

      const matched = (data as Record<string, unknown>[]).find((row) =>
        orderMatchesCustomer(row, "", phone)
      );
      if (!matched) {
        res.json({ ok: true, order: null });
        return;
      }

      res.json({ ok: true, order: stripOrderForPublic(matched) });
    } catch {
      res.status(500).json({ ok: false, order: null, error: "Failed to track order." });
    }
  });

  // =========================================================================
  // Live Supabase Orders Endpoints (Auth + Tenant + Ownership + Server Totals)
  // =========================================================================
  app.get("/api/orders", async (req, res) => {
    setNoCacheHeaders(res);
    const requestedStoreId =
      typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({
        orders: [],
        connected: false,
        errorMessage: "Supabase credentials are missing on the server.",
      });
      return;
    }

    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("store_id", session.store_id);

      if (error) {
        res.status(400).json({
          orders: [],
          connected: true,
          errorMessage: error.message,
        });
        return;
      }

      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      const matched = rows.filter((row) =>
        orderMatchesCustomer(row, session.sub, session.phone)
      );

      res.json({
        orders: sortServerRowsNewestFirst(matched).map((o) => stripOrderForPublic(o)),
        connected: true,
        errorMessage: null,
      });
    } catch {
      res.status(500).json({
        orders: [],
        connected: false,
        errorMessage: "Failed to fetch orders.",
      });
    }
  });

  app.post("/api/orders", async (req, res) => {
    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({
        ok: false,
        connected: false,
        error: "Supabase credentials are not configured.",
      });
      return;
    }
    const rawOrder = req.body as Record<string, unknown> | undefined;
    if (
      !rawOrder ||
      typeof rawOrder !== "object" ||
      typeof rawOrder.order_code !== "string" ||
      !rawOrder.order_code.trim() ||
      typeof rawOrder.store_id !== "string" ||
      !rawOrder.store_id.trim()
    ) {
      res.status(400).json({
        ok: false,
        error: "Invalid order payload (missing store_id or order_code).",
      });
      return;
    }

    const storeId = rawOrder.store_id.trim();
    const session = getRequestSession(req);
    if (session && session.store_id !== storeId) {
      res.status(403).json({ ok: false, error: "Access denied for this store." });
      return;
    }

    const rawItems = Array.isArray(rawOrder.items) ? rawOrder.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ ok: false, error: "Order must include at least one item." });
      return;
    }

    try {
      // Load authoritative store & product rows for server-side verification
      const [{ data: storeRow }, { data: storeProducts }] = await Promise.all([
        supabase.from("stores").select("*").eq("id", storeId).maybeSingle(),
        supabase.from("products").select("*").eq("store_id", storeId),
      ]);

      const productMap = new Map<string, Record<string, unknown>>();
      if (Array.isArray(storeProducts)) {
        for (const p of storeProducts as Record<string, unknown>[]) {
          productMap.set(String(p.id ?? "").trim(), p);
        }
      }

      const storeRec = (storeRow || {}) as Record<string, unknown>;
      const rawAddrObj = extractOrderAddress(rawOrder);

      // Enforce seller phone blocklist
      const customerPhone = normalizeBDPhoneServer(
        rawOrder.customer_phone ?? rawOrder.sender_phone ?? rawAddrObj.phone ?? session?.phone ?? ""
      );
      if (customerPhone && isPhoneBlockedByStore(storeRec, customerPhone)) {
        res.status(403).json({
          ok: false,
          error: "This mobile number is restricted from placing orders at this store.",
        });
        return;
      }

      // Check landing page package override if provided
      let validLandingPage: Record<string, unknown> | null = null;
      if (typeof rawOrder.landing_page_id === "string" && rawOrder.landing_page_id.trim()) {
        const { data: lpRow } = await supabase
          .from("landing_pages")
          .select("*")
          .eq("store_id", storeId)
          .eq("id", rawOrder.landing_page_id.trim())
          .eq("is_active", true)
          .maybeSingle();
        if (lpRow && typeof lpRow === "object") {
          validLandingPage = lpRow as Record<string, unknown>;
        }
      }

      const verifiedItems: Record<string, unknown>[] = [];
      let serverSubtotal = 0;
      let matchedLandingPkg: Record<string, unknown> | null = null;
      let allItemsFreeDelivery = rawItems.length > 0;

      for (const rawItem of rawItems) {
        if (!rawItem || typeof rawItem !== "object") continue;
        const item = rawItem as Record<string, unknown>;
        const qty = parseStrictStockQuantity(item.quantity);
        if (qty === null) {
          const itemDisplayHint = String(
            item.title || item.name || item.product_id || item.id || "Product"
          );
          res.status(400).json({
            ok: false,
            error: `Invalid quantity for product "${itemDisplayHint}".`,
          });
          return;
        }
        const prodId =
          typeof item.product_id === "string" && item.product_id.trim()
            ? item.product_id.trim()
            : typeof item.id === "string" && item.id.trim()
            ? item.id.trim()
            : "";

        const matchedProd = prodId ? productMap.get(prodId) : undefined;
        const itemDisplayHint = String(item.title || item.name || prodId || "Product");
        if (!matchedProd) {
          res.status(400).json({
            ok: false,
            error: `Product "${itemDisplayHint}" was not found in this store.`,
          });
          return;
        }
        const prodTitle = getServerProductTitle(matchedProd);
        if (!isServerProductActive(matchedProd)) {
          res.status(409).json({
            ok: false,
            error: `Product "${prodTitle}" is no longer available.`,
          });
          return;
        }

        // Verify landing page belongs to the ordered product
        if (
          validLandingPage &&
          validLandingPage.product_id &&
          String(validLandingPage.product_id).trim() &&
          String(validLandingPage.product_id).trim() !== String(matchedProd.id).trim()
        ) {
          res.status(400).json({
            ok: false,
            error: `Product "${prodTitle}" does not match the selected landing page.`,
          });
          return;
        }

        if (matchedProd.free_delivery !== true) {
          allItemsFreeDelivery = false;
        }

        const basePrice = getServerProductPrice(matchedProd);
        const baseStock = getServerProductStock(matchedProd);
        const rawVariantLabel =
          typeof item.variant_label === "string" && item.variant_label.trim()
            ? item.variant_label.trim()
            : typeof item.variants === "string" && item.variants.trim()
            ? item.variants.trim()
            : typeof item.variant === "string" && item.variant.trim()
            ? item.variant.trim()
            : "";

        const variantRes = resolveVariantFromTree(
          matchedProd.variants_tree,
          item.variant_id,
          rawVariantLabel,
          basePrice,
          baseStock
        );

        const stock = variantRes.stock;
        if (stock !== null && stock <= 0) {
          res.status(409).json({
            ok: false,
            error: `Product "${prodTitle}" is out of stock.`,
          });
          return;
        }
        if (stock !== null && qty > stock) {
          res.status(409).json({
            ok: false,
            error: `Only ${stock} unit(s) available for "${prodTitle}".`,
          });
          return;
        }

        let unitPrice = variantRes.price;
        const clientUnitPrice = Number(
          item.unit_price ?? item.price ?? item.final_agreed_price ?? unitPrice
        );

        // Allow authoritative landing-page package price when matching DB landing page
        const reqPkgId =
          typeof rawOrder.landing_package_id === "string"
            ? rawOrder.landing_package_id.trim()
            : "";
        const reqPkgName =
          typeof rawOrder.landing_package_name === "string"
            ? rawOrder.landing_package_name.trim()
            : "";
        let matchedPackageForItem = false;
        if (validLandingPage) {
          const pkgPriceOf = (pk: Record<string, unknown>): number | null => {
            const rawCandidates = [
              pk.price,
              pk.total_price,
              pk.selling_price,
              pk.offer_price,
              pk.amount,
            ];
            for (const c of rawCandidates) {
              if (c === undefined || c === null || c === "") continue;
              const n = Number(c);
              if (Number.isFinite(n)) return n;
            }
            return null;
          };
          const pkgTitleOf = (pk: Record<string, unknown>): string =>
            String(pk.title ?? pk.name ?? pk.label ?? pk.package_name ?? "").trim();

          const pkgList = parseJsonArraySafe(validLandingPage.packages).filter(
            (pk): pk is Record<string, unknown> => {
              if (!pk || typeof pk !== "object") return false;
              const rec = pk as Record<string, unknown>;
              const p = pkgPriceOf(rec);
              return p !== null && (pkgTitleOf(rec).length > 0 || p > 0);
            }
          );
          const foundPkg =
            (reqPkgId
              ? pkgList.find((pk) => String(pk.id ?? "").trim() === reqPkgId)
              : undefined) ||
            (reqPkgName
              ? pkgList.find((pk) => {
                  const pkTitle = pkgTitleOf(pk);
                  return pkTitle.length > 0 && pkTitle === reqPkgName;
                })
              : undefined) ||
            (pkgList.length === 1 &&
            (!reqPkgName ||
              pkgTitleOf(pkgList[0]).length === 0 ||
              reqPkgName === String(validLandingPage.headline ?? "").trim() ||
              reqPkgName === String(validLandingPage.title ?? "").trim() ||
              reqPkgName === String(validLandingPage.hero_title ?? "").trim() ||
              reqPkgName === prodTitle ||
              reqPkgName === "Package 1")
              ? pkgList[0]
              : undefined);
          if (foundPkg) {
            matchedPackageForItem = true;
            matchedLandingPkg = foundPkg;
            const pkgPrice = pkgPriceOf(foundPkg) ?? 0;
            const pkgQty = Math.max(1, Math.round(Number(foundPkg.qty ?? foundPkg.quantity ?? qty)));
            if (pkgPrice > 0) {
              unitPrice = pkgPrice / pkgQty;
            }
          }
        }
        if (
          !matchedPackageForItem &&
          Number.isFinite(clientUnitPrice) &&
          unitPrice > 0 &&
          Math.abs(clientUnitPrice - unitPrice) > 1
        ) {
          res.status(400).json({
            ok: false,
            error: `Price mismatch for "${prodTitle}". Please refresh and try again.`,
          });
          return;
        }

        serverSubtotal += unitPrice * qty;

        const cleanItem: Record<string, unknown> = {
          product_id: prodId,
          title: prodTitle,
          name: prodTitle,
          image: typeof item.image === "string" ? item.image : undefined,
          variant_id: variantRes.pathIds.length > 0 ? variantRes.pathIds.join("__") : undefined,
          variant_path: variantRes.pathIds.length > 0 ? variantRes.pathIds : undefined,
          variant_label: variantRes.label || rawVariantLabel || undefined,
          variants: variantRes.label || rawVariantLabel || null,
          variant: variantRes.label || rawVariantLabel || undefined,
          specs: item.specs,
          quantity: qty,
          unit_price: Math.round(unitPrice * 100) / 100,
          price: Math.round(unitPrice * 100) / 100,
          line_total: Math.round(unitPrice * qty * 100) / 100,
        };
        if (typeof item.package_name === "string" && item.package_name.trim()) {
          cleanItem.package_name = item.package_name.trim();
        }
        if (Number.isFinite(Number(item.package_price)) && Number(item.package_price) >= 0) {
          cleanItem.package_price = Math.round(Number(item.package_price) * 100) / 100;
        }
        if (validLandingPage && matchedLandingPkg) {
          const rawCost =
            matchedLandingPkg.buying_cost ??
            matchedProd.buying_cost ??
            matchedProd.buying_price ??
            matchedProd.cost_price ??
            matchedProd.purchase_price;
          const parsedCost = Number(rawCost);
          if (Number.isFinite(parsedCost) && parsedCost >= 0) {
            cleanItem.buying_cost = parsedCost;
          }
        }
        verifiedItems.push(cleanItem);
      }

      if (verifiedItems.length === 0) {
        res.status(400).json({ ok: false, error: "Order must include at least one valid item." });
        return;
      }

      serverSubtotal = Math.round(serverSubtotal);
      const deliveryCharge = Math.max(0, Math.round(Number(rawOrder.delivery_charge) || 0));

      // Validate delivery charge against store fees, custom zones, package fees, or free_delivery
      const allowedFees = getAllowedDeliveryCharges(
        storeRec,
        matchedLandingPkg,
        allItemsFreeDelivery
      );
      if (allowedFees.size > 0 && !Array.from(allowedFees).some((f) => Math.abs(f - deliveryCharge) <= 1)) {
        res.status(400).json({
          ok: false,
          error: "Invalid delivery charge for this order. Please refresh and try again.",
        });
        return;
      }

      // Compute advance discount & promo discount sequentially (advance first, then promo on afterAdvance)
      const paymentMethod =
        typeof rawOrder.payment_method === "string" ? rawOrder.payment_method.trim() : "COD";
      const isAdvance =
        paymentMethod.toLowerCase() !== "cod" &&
        !paymentMethod.toLowerCase().includes("cash on delivery");
      const advanceDiscount = computeStoreAdvanceDiscountServer(
        storeRec,
        serverSubtotal,
        isAdvance
      );
      const afterAdvance = Math.max(0, serverSubtotal - advanceDiscount);

      let promoDiscount = 0;
      let appliedPromoRow: Record<string, unknown> | null = null;
      const promoCode =
        typeof rawOrder.promo_code === "string" ? rawOrder.promo_code.trim().toUpperCase() : "";
      if (promoCode) {
        const promoCheck = await computePromoDiscountOnServer(
          supabase,
          storeId,
          promoCode,
          afterAdvance,
          deliveryCharge
        );
        if (promoCheck.valid && promoCheck.promoRow) {
          promoDiscount = promoCheck.discount;
          appliedPromoRow = promoCheck.promoRow;
        }
      }

      const totalDiscount = Math.min(serverSubtotal + deliveryCharge, advanceDiscount + promoDiscount);
      const serverGrandTotal = Math.max(0, Math.round(serverSubtotal + deliveryCharge - totalDiscount));

      const clientGrandTotal = Number(rawOrder.grand_total ?? rawOrder.total_amount ?? NaN);
      if (
        Number.isFinite(clientGrandTotal) &&
        clientGrandTotal > 0 &&
        Math.abs(clientGrandTotal - serverGrandTotal) > 2
      ) {
        res.status(400).json({
          ok: false,
          error: "Order total verification failed. Please refresh your cart and try again.",
        });
        return;
      }

      // Extract top-level metadata cleanly (fallback to nested delivery_address values)
      const orderCode = rawOrder.order_code.trim();
      const division =
        (typeof rawOrder.division === "string" && rawOrder.division.trim()) ||
        (typeof rawOrder.delivery_division === "string" && rawOrder.delivery_division.trim()) ||
        (typeof rawAddrObj.division === "string" && rawAddrObj.division.trim()) ||
        null;
      const district =
        (typeof rawOrder.district === "string" && rawOrder.district.trim()) ||
        (typeof rawOrder.delivery_district === "string" && rawOrder.delivery_district.trim()) ||
        (typeof rawAddrObj.district === "string" && rawAddrObj.district.trim()) ||
        (typeof rawAddrObj.city === "string" && rawAddrObj.city.trim()) ||
        null;
      const upazila =
        (typeof rawOrder.upazila === "string" && rawOrder.upazila.trim()) ||
        (typeof rawOrder.delivery_upazila === "string" && rawOrder.delivery_upazila.trim()) ||
        (typeof rawAddrObj.upazila === "string" && rawAddrObj.upazila.trim()) ||
        null;
      const addressDetail =
        (typeof rawOrder.address_detail === "string" && rawOrder.address_detail.trim()) ||
        (typeof rawAddrObj.exactAddress === "string" && rawAddrObj.exactAddress.trim()) ||
        (typeof rawAddrObj.address === "string" && rawAddrObj.address.trim()) ||
        null;
      const deliveryZoneLabel =
        (typeof rawOrder.delivery_zone_label === "string" && rawOrder.delivery_zone_label.trim()) ||
        (typeof rawAddrObj.delivery_area === "string" && rawAddrObj.delivery_area.trim()) ||
        null;
      const trxId =
        (typeof rawOrder.trx_id === "string" && rawOrder.trx_id.trim()) ||
        (typeof rawOrder.advance_trx_id === "string" && rawOrder.advance_trx_id.trim()) ||
        (typeof rawAddrObj.trx_id === "string" && rawAddrObj.trx_id.trim()) ||
        null;
      const paymentProvider =
        (typeof rawOrder.payment_provider === "string" && rawOrder.payment_provider.trim()) ||
        (typeof rawAddrObj.payment_provider === "string" && rawAddrObj.payment_provider.trim()) ||
        null;
      const senderBank =
        (typeof rawOrder.sender_bank === "string" && rawOrder.sender_bank.trim()) ||
        (typeof rawAddrObj.sender_bank === "string" && rawAddrObj.sender_bank.trim()) ||
        null;
      const senderAccountLast4 =
        (typeof rawOrder.sender_account_last4 === "string" && rawOrder.sender_account_last4.trim()) ||
        (typeof rawAddrObj.sender_account_last4 === "string" && rawAddrObj.sender_account_last4.trim()) ||
        null;

      const resolvedLandingPkgName =
        (typeof rawOrder.landing_package_name === "string" && rawOrder.landing_package_name.trim()) ||
        (matchedLandingPkg
          ? String(matchedLandingPkg.title ?? matchedLandingPkg.name ?? "").trim() || null
          : null);

      // Explicit field allowlist (no raw req.body spread / mass assignment)
      const payloadToInsert: Record<string, unknown> = {
        store_id: storeId,
        order_code: orderCode,
        order_number: orderCode,
        order_source: typeof rawOrder.order_source === "string" ? rawOrder.order_source.trim() : "online",
        customer_id: session ? session.sub : null,
        customer_name: typeof rawOrder.customer_name === "string" && rawOrder.customer_name.trim()
          ? rawOrder.customer_name.trim()
          : (typeof rawAddrObj.name === "string" && rawAddrObj.name.trim()) || "Customer",
        customer_phone: customerPhone || null,
        customer_email: typeof rawOrder.customer_email === "string" ? rawOrder.customer_email.trim() : null,
        division,
        district,
        upazila,
        delivery_division: division,
        delivery_district: district,
        delivery_upazila: upazila,
        delivery_zone_label: deliveryZoneLabel,
        address_detail: addressDetail,
        delivery_address: rawOrder.delivery_address ?? null,
        items: verifiedItems,
        subtotal: serverSubtotal,
        delivery_charge: deliveryCharge,
        discount_amount: totalDiscount,
        promo_code: appliedPromoRow ? promoCode : null,
        promo_discount: promoDiscount || 0,
        grand_total: serverGrandTotal,
        total_amount: serverGrandTotal,
        payment_method: paymentMethod,
        payment_provider: paymentProvider,
        trx_id: trxId,
        sender_phone: normalizeBDPhoneServer(rawOrder.sender_phone) || customerPhone || null,
        sender_bank: senderBank,
        sender_account_last4: senderAccountLast4,
        notes: typeof rawOrder.notes === "string" ? rawOrder.notes.trim() : null,
        status: "pending_12h",
        landing_page_id: validLandingPage ? String(validLandingPage.id) : null,
        landing_package_name: resolvedLandingPkgName,
        landing_package_qty:
          Number.isFinite(Number(rawOrder.landing_package_qty)) ? Math.max(1, Math.round(Number(rawOrder.landing_package_qty))) : null,
        landing_package_price:
          Number.isFinite(Number(rawOrder.landing_package_price)) ? Math.max(0, Number(rawOrder.landing_package_price)) : null,
        package_discount:
          Number.isFinite(Number(rawOrder.package_discount)) ? Math.max(0, Number(rawOrder.package_discount)) : null,
      };

      const optionalCols = [
        "promo_code",
        "promo_discount",
        "delivery_division",
        "delivery_district",
        "delivery_upazila",
        "landing_package_name",
        "landing_package_qty",
        "landing_package_price",
        "package_discount",
        "payment_provider",
        "sender_bank",
        "sender_account_last4",
      ];

      // Atomically reserve product/variant stock & increment sold_count BEFORE inserting order
      // so concurrent checkouts for the last unit serialize on Postgres FOR UPDATE locks.
      const stockReservation = await reserveOrderStockAtomic(supabase, storeId, verifiedItems);
      if (!stockReservation.ok) {
        res.status(stockReservation.status).json({
          ok: false,
          connected: true,
          error: stockReservation.error,
        });
        return;
      }

      let data: unknown[] | null = null;
      let error: { message?: string } | null = null;
      try {
        const firstTry = await supabase
          .from("orders")
          .insert([payloadToInsert])
          .select("*");
        data = firstTry.data;
        error = firstTry.error;

        let retryCount = 0;
        while (error && retryCount < optionalCols.length) {
          const msg = String(error.message || "");
          const missingCol = optionalCols.find(
            (col) => col in payloadToInsert && new RegExp(`\\b${col}\\b`, "i").test(msg)
          );
          if (!missingCol) break;
          delete payloadToInsert[missingCol];
          const retry = await supabase
            .from("orders")
            .insert([payloadToInsert])
            .select("*");
          data = retry.data;
          error = retry.error;
          retryCount += 1;
        }
      } catch (insertErr) {
        if (stockReservation.usedRpc) {
          const restoreRes = await applyProductStockDeltas(
            supabase,
            storeId,
            verifiedItems,
            "restore"
          );
          if (!restoreRes.ok) {
            console.error(
              `[MASTAR server] CRITICAL: Failed to restore reserved stock after order insert exception (store=${storeId}, order_code=${String(payloadToInsert.order_code || "")}):`,
              restoreRes.error || "Unknown error"
            );
          }
        }
        throw insertErr;
      }

      if (error) {
        // Compensate reserved stock if order insert failed
        let stockRestored = true;
        if (stockReservation.usedRpc) {
          const restoreRes = await applyProductStockDeltas(
            supabase,
            storeId,
            verifiedItems,
            "restore"
          );
          if (!restoreRes.ok) {
            stockRestored = false;
            console.error(
              `[MASTAR server] CRITICAL: Failed to restore reserved stock after order insert failure (store=${storeId}, order_code=${String(payloadToInsert.order_code || "")}):`,
              restoreRes.error || "Unknown error"
            );
          }
        }
        res.status(400).json({
          ok: false,
          connected: true,
          error: error.message,
          ...(stockRestored ? {} : { stock_restore_failed: true }),
        });
        return;
      }

      // Legacy fallback only when migration 0006 RPC is not yet deployed
      if (!stockReservation.usedRpc) {
        const decRes = await applyProductStockDeltas(
          supabase,
          storeId,
          verifiedItems,
          "decrement"
        );
        if (!decRes.ok) {
          console.error(
            `[MASTAR server] Fallback stock decrement failed after order insert (store=${storeId}, order_code=${String(payloadToInsert.order_code || "")}):`,
            decRes.error || "Unknown error"
          );
        }
      }

      // Server-side promo usage increment (best-effort atomic RPC, then read-increment fallback)
      if (appliedPromoRow && appliedPromoRow.id) {
        try {
          const rpcRes = await supabase.rpc("increment_promo_used_count", {
            promo_id: String(appliedPromoRow.id),
          });
          if (rpcRes.error) {
            const currentUsed = Math.max(
              Number(appliedPromoRow.used_count ?? 0) || 0,
              Number(appliedPromoRow.usage_count ?? 0) || 0,
              Number(appliedPromoRow.times_used ?? 0) || 0
            );
            const nextUsed = Math.max(0, Math.round(currentUsed)) + 1;
            await supabase
              .from("promo_codes")
              .update({ used_count: nextUsed, usage_count: nextUsed })
              .eq("store_id", storeId)
              .eq("id", String(appliedPromoRow.id));
          }
        } catch {
          // non-blocking
        }
      }

      // Persist seller & customer notifications so alerts survive page reloads
      const customerDisplay = String(payloadToInsert.customer_name || "Customer");
      await Promise.all([
        insertSellerNotificationServer(supabase, {
          store_id: storeId,
          title: `নতুন অর্ডার #${orderCode}`,
          message: `${customerDisplay} থেকে ৳${serverGrandTotal} টাকার নতুন অর্ডার (${paymentMethod})`,
          type: "new_orders",
        }),
        insertCustomerNotificationServer(supabase, {
          store_id: storeId,
          customer_phone: customerPhone || null,
          customer_name: customerDisplay,
          order_id: orderCode,
          title: `অর্ডার সম্পন্ন হয়েছে (#${orderCode})`,
          message: `আপনার ৳${serverGrandTotal} টাকার অর্ডার গ্রহণ করা হয়েছে।`,
          type: "order",
          source: "auto_order",
        }),
      ]);

      const insertedOrder = Array.isArray(data) && data.length > 0 ? (data[0] as Record<string, unknown>) : payloadToInsert;
      res.json({
        ok: true,
        connected: true,
        order: stripOrderForPublic(insertedOrder),
      });
    } catch {
      res.status(500).json({
        ok: false,
        connected: true,
        error: "Unexpected server error while creating order.",
      });
    }
  });

  app.patch("/api/orders/:orderCode", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const orderCode = (req.params.orderCode || "").trim();
    if (!supabase || !orderCode) {
      res.status(503).json({
        ok: false,
        connected: Boolean(supabase),
        error: "Supabase is not configured or missing order_code.",
      });
      return;
    }

    const status =
      typeof req.body?.status === "string" ? req.body.status.trim() : "";
    const ALLOWED_CUSTOMER_STATUSES = new Set(["Cancelled", "cancelled"]);
    if (!ALLOWED_CUSTOMER_STATUSES.has(status)) {
      res.status(400).json({
        ok: false,
        error: "Only customer order cancellation is permitted through this endpoint.",
      });
      return;
    }

    try {
      const { data: orderRows, error: fetchErr } = await supabase
        .from("orders")
        .select("*")
        .eq("store_id", session.store_id)
        .eq("order_code", orderCode);

      if (fetchErr || !Array.isArray(orderRows) || orderRows.length === 0) {
        res.status(404).json({ ok: false, error: "Order not found." });
        return;
      }
      const orderRow = orderRows[0] as Record<string, unknown>;
      if (!orderMatchesCustomer(orderRow, session.sub, session.phone)) {
        res.status(403).json({ ok: false, error: "You do not have permission to modify this order." });
        return;
      }

      const rawStatus = String(orderRow.status ?? "").trim().toLowerCase();
      if (!PENDING_ORDER_STATUSES.has(rawStatus)) {
        res.status(400).json({
          ok: false,
          error: "This order can no longer be cancelled because it is already being processed.",
        });
        return;
      }

      const { data: storeRow } = await supabase
        .from("stores")
        .select("*")
        .eq("id", session.store_id)
        .maybeSingle();
      const cancelCfg = getStoreCancelWindowMs((storeRow as Record<string, unknown>) || null);
      const createdAt = Date.parse(String(orderRow.created_at ?? ""));
      if (!cancelCfg.enabled || (!Number.isNaN(createdAt) && Date.now() - createdAt > cancelCfg.windowMs)) {
        res.status(400).json({
          ok: false,
          error: "The free cancellation window for this order has expired.",
        });
        return;
      }

      const cancelledAt =
        typeof req.body?.cancelled_at === "string" && req.body.cancelled_at.trim()
          ? req.body.cancelled_at.trim()
          : new Date().toISOString();

      // Atomically transition only if status is still pending/cancellable so concurrent
      // cancels, deletes, or auto-confirms cannot double-restore stock.
      const statusFilter = Array.from(
        new Set([...PENDING_ORDER_STATUS_VALUES, String(orderRow.status ?? "")])
      );

      let { data: updatedRows, error } = await supabase
        .from("orders")
        .update({ status: "cancelled", cancelled_at: cancelledAt })
        .eq("store_id", session.store_id)
        .eq("order_code", orderCode)
        .in("status", statusFilter)
        .select("id, items");

      // Optional-column fallback if `cancelled_at` doesn't exist in this schema
      if (error && /\bcancelled_at\b/i.test(String(error.message || ""))) {
        const retry = await supabase
          .from("orders")
          .update({ status: "cancelled" })
          .eq("store_id", session.store_id)
          .eq("order_code", orderCode)
          .in("status", statusFilter)
          .select("id, items");
        updatedRows = retry.data;
        error = retry.error;
      }

      if (error) {
        res.status(400).json({ ok: false, connected: true, error: error.message });
        return;
      }

      if (!Array.isArray(updatedRows) || updatedRows.length === 0) {
        res.status(409).json({
          ok: false,
          error: "This order has already been cancelled or is already being processed.",
        });
        return;
      }

      const updatedOrder = updatedRows[0] as Record<string, unknown>;

      // Restore product/variant stock & notify seller on cancellation
      const orderItems = parseJsonArraySafe(updatedOrder.items ?? orderRow.items);
      let stockRestored = true;
      if (orderItems.length > 0) {
        const restoreRes = await applyProductStockDeltas(
          supabase,
          session.store_id,
          orderItems,
          "restore"
        );
        if (!restoreRes.ok) {
          stockRestored = false;
          console.error(
            `[MASTAR server] CRITICAL: Failed to restore stock after cancelling order (store=${session.store_id}, order_code=${orderCode}):`,
            restoreRes.error || "Unknown error"
          );
        }
      }
      await insertSellerNotificationServer(supabase, {
        store_id: session.store_id,
        title: `অর্ডার বাতিল হয়েছে #${orderCode}`,
        message: `${String(orderRow.customer_name || "Customer")} অর্ডারটি বাতিল করেছেন।`,
        type: "cancellations_returns",
      });

      res.json({
        ok: true,
        connected: true,
        cancelled_at: cancelledAt,
        stock_restored: stockRestored,
      });
    } catch {
      res.status(500).json({
        ok: false,
        connected: true,
        error: "Failed to update order status.",
      });
    }
  });

  app.post("/api/orders/auto-confirm", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({
        ok: false,
        confirmed: false,
        error: "Supabase is not configured.",
      });
      return;
    }

    const dbId = typeof req.body?.dbId === "string" ? req.body.dbId.trim() : "";
    const orderCode =
      typeof req.body?.orderCode === "string" ? req.body.orderCode.trim() : "";

    if (!dbId && !orderCode) {
      res.status(400).json({
        ok: false,
        confirmed: false,
        error: "Missing order identifier.",
      });
      return;
    }

    try {
      let fetchQ = supabase
        .from("orders")
        .select("*")
        .eq("store_id", session.store_id);
      fetchQ = dbId ? fetchQ.eq("id", dbId) : fetchQ.eq("order_code", orderCode);
      const { data: rows } = await fetchQ;
      const target = Array.isArray(rows) && rows.length > 0 ? (rows[0] as Record<string, unknown>) : null;
      if (!target) {
        res.status(404).json({ ok: false, confirmed: false, error: "Order not found." });
        return;
      }
      if (!orderMatchesCustomer(target, session.sub, session.phone)) {
        res.status(403).json({ ok: false, confirmed: false, error: "Access denied." });
        return;
      }

      const { data: storeRow } = await supabase
        .from("stores")
        .select("*")
        .eq("id", session.store_id)
        .maybeSingle();
      const cancelCfg = getStoreCancelWindowMs((storeRow as Record<string, unknown>) || null);
      const createdAt = Date.parse(String(target.created_at ?? ""));
      if (cancelCfg.enabled && !Number.isNaN(createdAt) && Date.now() - createdAt < cancelCfg.windowMs) {
        res.json({
          ok: true,
          confirmed: false,
          reason: "Free cancellation window has not elapsed yet.",
        });
        return;
      }

      let updateQ = supabase
        .from("orders")
        .update({ status: "confirmed" })
        .eq("store_id", session.store_id)
        .in("status", PENDING_ORDER_STATUS_VALUES);
      updateQ = dbId ? updateQ.eq("id", dbId) : updateQ.eq("order_code", orderCode);

      const { data, error } = await updateQ.select("*");
      if (error) {
        res.status(400).json({ ok: false, confirmed: false, error: error.message });
        return;
      }

      const updatedRow =
        Array.isArray(data) && data.length > 0 ? (data[0] as Record<string, unknown>) : null;
      if (updatedRow) {
        const resolvedCode = String(updatedRow.order_code ?? target.order_code ?? orderCode);
        const cancelHours = Math.round(cancelCfg.windowMs / (60 * 60 * 1000));
        await Promise.all([
          insertSellerNotificationServer(supabase, {
            store_id: session.store_id,
            title: `অর্ডার অটো-কনফার্ম #${resolvedCode}`,
            message: `${cancelHours} ঘণ্টা পূর্ণ হওয়ায় অর্ডারটি স্বয়ংক্রিয়ভাবে কনফার্ম হয়েছে।`,
            type: "new_orders",
          }),
          insertCustomerNotificationServer(supabase, {
            store_id: session.store_id,
            customer_phone: session.phone,
            customer_name: String(updatedRow.customer_name || target.customer_name || "Customer"),
            order_id: resolvedCode,
            title: `অর্ডার কনফার্ম হয়েছে!`,
            message: `আপনার অর্ডার #${resolvedCode} ${cancelHours} ঘণ্টা পূর্ণ হওয়ায় স্বয়ংক্রিয়ভাবে কনফার্ম হয়েছে।`,
            type: "order",
            source: "auto_order",
          }),
          supabase.from("store_messages").insert([
            {
              store_id: session.store_id,
              customer_name: String(updatedRow.customer_name || target.customer_name || "Customer"),
              customer_phone: session.phone,
              sender_role: "seller",
              sender_type: "seller",
              is_from_seller: true,
              message: `আপনার অর্ডার #${resolvedCode} ${cancelHours} ঘণ্টা পেন্ডিং সময় শেষে স্বয়ংক্রিয়ভাবে কনফার্ম করা হয়েছে। শীঘ্রই ডেলিভারির জন্য পাঠানো হবে।`,
              is_read: false,
            },
          ]),
        ]).catch(() => {});
      }
      res.json({ ok: true, confirmed: Boolean(updatedRow), order: stripOrderForPublic(updatedRow) });
    } catch {
      res.status(500).json({
        ok: false,
        confirmed: false,
        error: "Failed to auto-confirm order.",
      });
    }
  });

  app.post("/api/storage/delete", async (req, res) => {
    const session = requireCustomerSession(req, res);
    if (!session) return;

    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({ ok: false, error: "Supabase is not configured." });
      return;
    }
    const rawTargets = Array.isArray(req.body?.targets) ? req.body.targets : [];
    const requested: Array<{ bucket: string; paths: string[] }> = [];

    for (const entry of rawTargets) {
      if (!entry || typeof entry !== "object") continue;
      const bucket = typeof entry.bucket === "string" ? entry.bucket.trim() : "";
      if (!ALLOWED_STORAGE_BUCKETS.has(bucket)) {
        res.status(403).json({
          ok: false,
          deletedCount: 0,
          error: `Deleting from bucket "${bucket || "unknown"}" is not permitted.`,
        });
        return;
      }
      const rawPaths = Array.isArray(entry.paths) ? entry.paths : [];
      const paths: string[] = [];
      for (const p of rawPaths) {
        if (typeof p !== "string") continue;
        const clean = normalizeSafeStoragePath(p);
        if (!clean || !isStoragePathScopedToStore(clean, session.store_id)) {
          res.status(403).json({
            ok: false,
            deletedCount: 0,
            error: "One or more storage paths are invalid or belong to another store.",
          });
          return;
        }
        paths.push(clean);
      }
      if (paths.length === 0) continue;
      requested.push({ bucket, paths });
    }

    if (requested.length === 0) {
      res.json({ ok: true, deletedCount: 0 });
      return;
    }

    // Build sets of storage object paths owned by this customer vs referenced by any other customer
    const ownedByBucket = new Map<string, Set<string>>();
    const otherByBucket = new Map<string, Set<string>>();

    try {
      const [reviewsRes, returnsRes] = await Promise.all([
        supabase
          .from("reviews")
          .select("customer_id, customer_phone, media_urls")
          .eq("store_id", session.store_id),
        supabase
          .from("return_requests")
          .select("customer_phone, proof_images, photos")
          .eq("store_id", session.store_id),
      ]);

      if (reviewsRes.error || returnsRes.error) {
        res.status(500).json({
          ok: false,
          deletedCount: 0,
          error: "Unable to verify storage object ownership.",
        });
        return;
      }

      const reviewRows = Array.isArray(reviewsRes.data)
        ? (reviewsRes.data as Record<string, unknown>[])
        : [];
      for (const row of reviewRows) {
        const ownsReview =
          (typeof row.customer_id === "string" && row.customer_id.trim() === session.sub) ||
          phonesMatchServer(row.customer_phone, session.phone);
        collectMediaRefs(
          row.media_urls,
          "review-media",
          ownsReview ? ownedByBucket : otherByBucket
        );
      }

      const returnRows = Array.isArray(returnsRes.data)
        ? (returnsRes.data as Record<string, unknown>[])
        : [];
      for (const row of returnRows) {
        const ownsReturn = phonesMatchServer(row.customer_phone, session.phone);
        const targetMap = ownsReturn ? ownedByBucket : otherByBucket;
        collectMediaRefs(row.proof_images, "return-proofs", targetMap);
        collectMediaRefs(row.photos, "return-proofs", targetMap);
      }
    } catch {
      res.status(500).json({
        ok: false,
        deletedCount: 0,
        error: "Unable to verify storage object ownership.",
      });
      return;
    }

    // Reject atomically before deleting if any requested path is unowned or shared with another customer
    const groupedToDelete = new Map<string, string[]>();
    for (const target of requested) {
      const ownedSet = ownedByBucket.get(target.bucket);
      const otherSet = otherByBucket.get(target.bucket);
      for (const objPath of target.paths) {
        if (!ownedSet || !ownedSet.has(objPath) || otherSet?.has(objPath)) {
          res.status(403).json({
            ok: false,
            deletedCount: 0,
            error: "One or more storage objects do not belong to your account.",
          });
          return;
        }
        const list = groupedToDelete.get(target.bucket) || [];
        if (!list.includes(objPath)) list.push(objPath);
        groupedToDelete.set(target.bucket, list);
      }
    }

    let deletedCount = 0;
    const errors: string[] = [];
    for (const [bucket, paths] of groupedToDelete.entries()) {
      try {
        const { error } = await supabase.storage.from(bucket).remove(paths);
        if (error) {
          errors.push(`${bucket}: ${error.message}`);
        } else {
          deletedCount += paths.length;
        }
      } catch (err) {
        errors.push(
          err instanceof Error ? `${bucket}: ${err.message}` : `${bucket}: failed`
        );
      }
    }

    if (errors.length > 0) {
      res.status(400).json({ ok: false, deletedCount, error: errors.join(" | ") });
      return;
    }
    res.json({ ok: true, deletedCount });
  });

  app.delete("/api/orders", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const orderCodes = Array.isArray(req.body?.orderIds)
      ? req.body.orderIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
      : [];

    if (!supabase || orderCodes.length === 0) {
      res.status(400).json({
        ok: false,
        connected: Boolean(supabase),
        error: "Missing Supabase connection or order codes.",
      });
      return;
    }

    try {
      const { data: candidateOrders, error: ordFetchErr } = await supabase
        .from("orders")
        .select("*")
        .eq("store_id", session.store_id)
        .in("order_code", orderCodes);

      if (ordFetchErr) {
        res.status(400).json({ ok: false, error: ordFetchErr.message });
        return;
      }

      const ownedOrders = (Array.isArray(candidateOrders) ? (candidateOrders as Record<string, unknown>[]) : [])
        .filter((o) => orderMatchesCustomer(o, session.sub, session.phone));

      if (ownedOrders.length === 0) {
        res.status(403).json({ ok: false, error: "No matching orders owned by your account." });
        return;
      }

      const NON_DELETABLE_STATUSES = new Set([
        "processing",
        "confirmed",
        "packed",
        "shipped",
        "in_transit",
        "out_for_delivery",
        "delivered",
        "completed",
        "return_requested",
        "returned",
        "refunded",
      ]);
      const blockedOrder = ownedOrders.find((o) =>
        NON_DELETABLE_STATUSES.has(String(o.status ?? "").trim().toLowerCase())
      );
      if (blockedOrder) {
        res.status(409).json({
          ok: false,
          error: `Order "${String(blockedOrder.order_code || "")}" cannot be deleted because its status is "${String(blockedOrder.status || "")}".`,
        });
        return;
      }

      const ownedCodes = ownedOrders
        .map((o) => (typeof o.order_code === "string" ? o.order_code.trim() : ""))
        .filter(Boolean);

      // Guard DELETE at the SQL layer so a concurrent auto-confirm / seller update
      // transitioning an order into a non-deletable status cannot be silently deleted.
      const deletableStatusFilter = Array.from(
        new Set([
          ...PENDING_ORDER_STATUS_VALUES,
          ...CANCELLED_ORDER_STATUS_VALUES,
          ...ownedOrders
            .map((o) => (typeof o.status === "string" ? o.status : ""))
            .filter((s) => s.length > 0),
        ])
      );

      // Delete orders FIRST (return_requests.order_id has no FK) so a blocked delete
      // never orphans/destroys return requests for a concurrently confirmed order.
      const { data: deletedOrders, error: ordDelErr } = await supabase
        .from("orders")
        .delete()
        .eq("store_id", session.store_id)
        .in("order_code", ownedCodes)
        .in("status", deletableStatusFilter)
        .select("id, order_code, status, items");

      if (ordDelErr) {
        res.status(400).json({ ok: false, connected: true, error: ordDelErr.message });
        return;
      }

      const deletedRows = Array.isArray(deletedOrders)
        ? (deletedOrders as Record<string, unknown>[])
        : [];
      if (deletedRows.length === 0) {
        res.status(409).json({
          ok: false,
          connected: true,
          error:
            "These orders could not be deleted because they were already deleted or are already being processed.",
        });
        return;
      }

      // Atomically restore product/variant stock strictly from the rows actually deleted
      // and whose status at deletion time was still pending (prevents cancel+delete double-restore).
      let stockRestored = true;
      for (const ord of deletedRows) {
        if (PENDING_ORDER_STATUSES.has(String(ord.status ?? "").trim().toLowerCase())) {
          const ordItems = parseJsonArraySafe(ord.items);
          if (ordItems.length > 0) {
            const restoreRes = await applyProductStockDeltas(
              supabase,
              session.store_id,
              ordItems,
              "restore"
            );
            if (!restoreRes.ok) {
              stockRestored = false;
              console.error(
                `[MASTAR server] CRITICAL: Failed to restore stock after deleting order (store=${session.store_id}, order_code=${String(ord.order_code ?? "")}, id=${String(ord.id ?? "")}):`,
                restoreRes.error || "Unknown error"
              );
            }
          }
        }
      }

      const deletedCodeSet = new Set(
        deletedRows
          .map((o) => (typeof o.order_code === "string" ? o.order_code.trim() : ""))
          .filter(Boolean)
      );
      const deletedIdSet = new Set(
        deletedRows.map((o) => String(o.id ?? "").trim()).filter(Boolean)
      );
      const skippedOrderCodes = ownedCodes.filter((c) => !deletedCodeSet.has(c));

      const { data: reqRows } = await supabase
        .from("return_requests")
        .select("*")
        .eq("store_id", session.store_id);

      const deletedReturnRequestIds: string[] = [];
      const proofUrls: string[] = [];

      if (Array.isArray(reqRows)) {
        for (const row of reqRows as Record<string, unknown>[]) {
          const rCode = typeof row.order_code === "string" ? row.order_code.trim() : "";
          const rOrderId = typeof row.order_id === "string" ? row.order_id.trim() : "";
          if (
            (rCode && deletedCodeSet.has(rCode)) ||
            (rOrderId && (deletedCodeSet.has(rOrderId) || deletedIdSet.has(rOrderId)))
          ) {
            if (typeof row.id === "string" && row.id.trim()) {
              deletedReturnRequestIds.push(row.id.trim());
            }
            if (Array.isArray(row.proof_images)) {
              for (const u of row.proof_images) {
                if (typeof u === "string" && u.trim()) proofUrls.push(u.trim());
              }
            }
          }
        }
      }

      if (deletedReturnRequestIds.length > 0) {
        const { error: rrDelErr } = await supabase
          .from("return_requests")
          .delete()
          .eq("store_id", session.store_id)
          .in("id", deletedReturnRequestIds);
        if (rrDelErr) {
          console.error(
            `[MASTAR server] Failed to clean up return_requests after deleting orders (store=${session.store_id}):`,
            rrDelErr.message
          );
          deletedReturnRequestIds.length = 0;
          proofUrls.length = 0;
        }
      }

      // Only remove unshared allowlisted storage files AFTER DB rows are confirmed deleted
      if (proofUrls.length > 0) {
        await removeUnsharedStoreStorageObjects(
          supabase,
          session.store_id,
          proofUrls,
          "return-proofs"
        );
      }

      res.json({
        ok: true,
        connected: true,
        deletedReturnRequestIds,
        stock_restored: stockRestored,
        ...(skippedOrderCodes.length > 0 ? { skippedOrderCodes } : {}),
      });
    } catch {
      res.status(500).json({
        ok: false,
        connected: true,
        error: "Failed to delete orders.",
      });
    }
  });

  // =========================================================================
  // Live Supabase Reviews Endpoints
  // =========================================================================
  app.get("/api/reviews", async (req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    const storeId =
      typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
    if (!supabase || !storeId) {
      res.json({ reviews: [], connected: Boolean(supabase), errorMessage: null });
      return;
    }
    const session = getRequestSession(req);
    try {
      const { data, error } = await supabase
        .from("reviews")
        .select("*")
        .eq("store_id", storeId);
      if (error) {
        res.json({ reviews: [], connected: true, errorMessage: error.message });
        return;
      }
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      const sanitized = sortServerRowsNewestFirst(rows).map((r) => {
        const isOwner = Boolean(
          session &&
            session.store_id === storeId &&
            phonesMatchServer(r.customer_phone, session.phone)
        );
        return {
          ...r,
          // Mask other shoppers' phone numbers
          customer_phone: isOwner ? r.customer_phone : "",
          is_owner: isOwner,
        };
      });
      res.json({ reviews: sanitized, connected: true, errorMessage: null });
    } catch {
      res.json({ reviews: [], connected: false, errorMessage: "Failed to fetch reviews." });
    }
  });

  app.post("/api/reviews", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({ ok: false, error: "Supabase credentials are not configured." });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body.product_id !== "string" || !body.product_id.trim()) {
      res.status(400).json({ ok: false, error: "Missing product_id in review payload." });
      return;
    }

    const mediaUrls = Array.isArray(body.media_urls)
      ? body.media_urls.filter(
          (u: unknown): u is string => typeof u === "string" && u.trim().length > 0
        )
      : [];

    if (mediaUrls.length > 0) {
      const mediaCheck = await verifyMediaUrlsNotHijacked(supabase, {
        storeId: session.store_id,
        sessionSub: session.sub,
        sessionPhone: session.phone,
        urls: mediaUrls,
        fallbackBucket: "review-media",
      });
      if (!mediaCheck.ok) {
        res.status(403).json({ ok: false, error: mediaCheck.error || "Invalid media URLs." });
        return;
      }
    }

    const insertRow = {
      store_id: session.store_id,
      product_id: body.product_id.trim(),
      product_name:
        typeof body.product_name === "string" ? body.product_name.trim() : "Product",
      product_image:
        typeof body.product_image === "string" ? body.product_image.trim() : "",
      order_id: typeof body.order_id === "string" ? body.order_id.trim() : "",
      customer_name:
        typeof body.customer_name === "string" && body.customer_name.trim()
          ? body.customer_name.trim()
          : "Customer",
      customer_phone: session.phone,
      rating: Math.min(5, Math.max(1, Number(body.rating) || 1)),
      comment: typeof body.comment === "string" ? body.comment.trim() : "",
      media_urls: mediaUrls,
    };

    try {
      const { data, error } = await supabase
        .from("reviews")
        .insert([insertRow])
        .select("*");
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({
        ok: true,
        review: Array.isArray(data) && data.length > 0 ? data[0] : insertRow,
      });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to submit review." });
    }
  });

  app.patch("/api/reviews/:id", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({ ok: false, error: "Supabase credentials are not configured." });
      return;
    }
    const reviewId = (req.params.id || "").trim();
    const body = req.body as Record<string, unknown> | undefined;
    if (!reviewId || !body) {
      res.status(400).json({ ok: false, error: "Missing review ID or payload." });
      return;
    }

    try {
      const { data: existing } = await supabase
        .from("reviews")
        .select("*")
        .eq("store_id", session.store_id)
        .eq("id", reviewId)
        .maybeSingle();

      if (!existing) {
        res.status(404).json({ ok: false, error: "Review not found." });
        return;
      }
      if (!phonesMatchServer((existing as Record<string, unknown>).customer_phone, session.phone)) {
        res.status(403).json({ ok: false, error: "Access denied." });
        return;
      }

      // Partial update: only modify fields explicitly present in body (never wipe media_urls)
      const updateRow: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (body.rating !== undefined) {
        updateRow.rating = Math.min(5, Math.max(1, Number(body.rating) || 1));
      }
      if (body.comment !== undefined) {
        updateRow.comment = typeof body.comment === "string" ? body.comment.trim() : "";
      }
      if (body.media_urls !== undefined) {
        const nextMediaUrls = Array.isArray(body.media_urls)
          ? body.media_urls.filter(
              (u: unknown): u is string => typeof u === "string" && u.trim().length > 0
            )
          : [];
        if (nextMediaUrls.length > 0) {
          const mediaCheck = await verifyMediaUrlsNotHijacked(supabase, {
            storeId: session.store_id,
            sessionSub: session.sub,
            sessionPhone: session.phone,
            urls: nextMediaUrls,
            fallbackBucket: "review-media",
          });
          if (!mediaCheck.ok) {
            res.status(403).json({ ok: false, error: mediaCheck.error || "Invalid media URLs." });
            return;
          }
        }
        updateRow.media_urls = nextMediaUrls;
      }

      const { data, error } = await supabase
        .from("reviews")
        .update(updateRow)
        .eq("store_id", session.store_id)
        .eq("id", reviewId)
        .select("*");
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({
        ok: true,
        review: Array.isArray(data) && data.length > 0 ? data[0] : null,
      });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to update review." });
    }
  });

  app.delete("/api/reviews/:id", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const reviewId = (req.params.id || "").trim();
    if (!supabase || !reviewId) {
      res.status(400).json({ ok: false, error: "Missing Supabase connection or review ID." });
      return;
    }
    try {
      const { data: existing } = await supabase
        .from("reviews")
        .select("*")
        .eq("store_id", session.store_id)
        .eq("id", reviewId)
        .maybeSingle();
      if (!existing) {
        res.status(404).json({ ok: false, error: "Review not found." });
        return;
      }
      if (!phonesMatchServer((existing as Record<string, unknown>).customer_phone, session.phone)) {
        res.status(403).json({ ok: false, error: "Access denied." });
        return;
      }

      const { error } = await supabase
        .from("reviews")
        .delete()
        .eq("store_id", session.store_id)
        .eq("id", reviewId);
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to delete review." });
    }
  });

  // =========================================================================
  // Live Supabase Store Notifications Endpoints
  // =========================================================================
  app.get("/api/notifications", async (req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    const storeId =
      typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
    const session = getRequestSession(req);

    if (!supabase || !storeId) {
      res.json({
        notifications: [],
        connected: Boolean(supabase),
        errorMessage: null,
      });
      return;
    }

    try {
      const { data, error } = await supabase
        .from("store_notifications")
        .select("*")
        .eq("store_id", storeId);

      if (error) {
        res.json({ notifications: [], connected: true, errorMessage: error.message });
        return;
      }

      const authedPhone = session && session.store_id === storeId ? session.phone : "";
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      const matched = rows.filter((row) => {
        const rawType = (
          (typeof row.type === "string" && row.type) ||
          (typeof row.category === "string" && row.category) ||
          (typeof row.notification_type === "string" && row.notification_type) ||
          ""
        )
          .trim()
          .toLowerCase();
        if (
          rawType === "chat" ||
          rawType === "message" ||
          rawType === "messages" ||
          rawType === "live_chat" ||
          rawType === "seller_reply" ||
          rawType === "chat_reply"
        ) {
          return false;
        }
        if (row.is_broadcast === true) return true;
        const rawPhone =
          (typeof row.customer_phone === "string" && row.customer_phone) ||
          (typeof row.phone === "string" && row.phone) ||
          (typeof row.target_phone === "string" && row.target_phone) ||
          "";
        // Never leak blank-phone non-broadcast rows to unrelated users
        if (!rawPhone.trim()) return false;
        if (!authedPhone) return false;
        return phonesMatchServer(rawPhone, authedPhone);
      });

      res.json({
        notifications: sortServerRowsNewestFirst(matched),
        connected: true,
        errorMessage: null,
      });
    } catch {
      res.json({
        notifications: [],
        connected: false,
        errorMessage: "Failed to fetch notifications.",
      });
    }
  });

  app.post("/api/notifications", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    if (!supabase) {
      res.status(503).json({ ok: false, error: "Supabase is not configured." });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const insertRow: Record<string, unknown> = {
      store_id: session.store_id,
      customer_phone: session.phone,
      title: typeof body.title === "string" ? body.title.trim().slice(0, 200) : "Notification",
      message: typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "",
      type: typeof body.type === "string" ? body.type.trim().slice(0, 40) : "order",
      is_read: false,
      is_broadcast: false,
    };

    try {
      const { data, error } = await supabase
        .from("store_notifications")
        .insert([insertRow])
        .select("*");
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({
        ok: true,
        notification: Array.isArray(data) && data.length > 0 ? data[0] : null,
      });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  app.patch("/api/notifications", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
    if (!supabase || ids.length === 0) {
      res.status(400).json({ ok: false });
      return;
    }
    try {
      const { data: rows } = await supabase
        .from("store_notifications")
        .select("*")
        .eq("store_id", session.store_id)
        .in("id", ids);
      const allowedIds = (Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [])
        .filter((r) =>
          phonesMatchServer(r.customer_phone ?? r.phone ?? r.target_phone, session.phone)
        )
        .map((r) => String(r.id));
      if (allowedIds.length === 0) {
        res.json({ ok: true });
        return;
      }
      const { error } = await supabase
        .from("store_notifications")
        .update({ is_read: true })
        .eq("store_id", session.store_id)
        .in("id", allowedIds);
      res.json({ ok: !error });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  app.delete("/api/notifications", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
    if (!supabase || ids.length === 0) {
      res.status(400).json({ ok: false, error: "Missing notification IDs." });
      return;
    }
    try {
      const { data: rows } = await supabase
        .from("store_notifications")
        .select("*")
        .eq("store_id", session.store_id)
        .in("id", ids);
      const allowedIds = (Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [])
        .filter(
          (r) =>
            r.is_broadcast !== true &&
            phonesMatchServer(r.customer_phone ?? r.phone ?? r.target_phone, session.phone)
        )
        .map((r) => String(r.id));
      if (allowedIds.length === 0) {
        res.status(403).json({ ok: false, error: "No deletable notifications owned by your account." });
        return;
      }
      const { error } = await supabase
        .from("store_notifications")
        .delete()
        .eq("store_id", session.store_id)
        .in("id", allowedIds);
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to delete notifications." });
    }
  });

  // =========================================================================
  // Live Supabase Store Messages Endpoints (NEVER leak blank-phone rows)
  // =========================================================================
  app.post("/api/messages/guest", async (req, res) => {
    setNoCacheHeaders(res);
    const body = (req.body || {}) as Record<string, unknown>;
    const storeId = typeof body.store_id === "string" ? body.store_id.trim() : "";
    const phone = normalizeBDPhoneServer(body.customer_phone);
    if (!storeId || !/^01[3-9]\d{8}$/.test(phone)) {
      res.status(400).json({ ok: false, error: "Valid store_id and 11-digit mobile number are required." });
      return;
    }
    try {
      // Bind guest chat strictly to an opaque random thread token (never grant access to existing phone history)
      const existingGuest = await getGuestChatSession(req);
      const reuseToken =
        existingGuest &&
        existingGuest.store_id === storeId &&
        phonesMatchServer(existingGuest.phone, phone)
          ? existingGuest.token
          : undefined;
      await setGuestChatCookie(req, res, storeId, phone, reuseToken);
      res.json({ ok: true, phone });
    } catch (err) {
      if (err instanceof AuthStoreError && err.code === "INVALID_INPUT") {
        res.status(400).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: "Failed to initialize guest chat session." });
    }
  });

  app.get("/api/messages", async (req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    const storeId =
      typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
    const queryPhone =
      typeof req.query.customer_phone === "string"
        ? normalizeBDPhoneServer(req.query.customer_phone)
        : "";
    const session = getRequestSession(req);
    const guestSession = await getGuestChatSession(req);

    if (!supabase || !storeId) {
      res.json({ messages: [], connected: Boolean(supabase), errorMessage: null });
      return;
    }

    if (session && session.store_id !== storeId) {
      res.status(403).json({ messages: [], connected: true, errorMessage: "Access denied for this store." });
      return;
    }

    let effectivePhone = "";
    if (session) {
      if (queryPhone && !phonesMatchServer(queryPhone, session.phone)) {
        res.status(403).json({ messages: [], connected: true, errorMessage: "Access denied." });
        return;
      }
      effectivePhone = session.phone;
    } else if (guestSession && guestSession.store_id === storeId) {
      if (queryPhone && !phonesMatchServer(queryPhone, guestSession.phone)) {
        res.status(403).json({ messages: [], connected: true, errorMessage: "Access denied." });
        return;
      }
      effectivePhone = guestSession.phone;
    } else if (!queryPhone) {
      res.json({ messages: [], connected: true, errorMessage: null });
      return;
    } else {
      res.status(401).json({
        messages: [],
        connected: true,
        errorMessage: "Authentication required to view messages.",
      });
      return;
    }

    try {
      const { data, error } = await supabase
        .from("store_messages")
        .select("*")
        .eq("store_id", storeId);

      if (error) {
        res.json({ messages: [], connected: true, errorMessage: error.message });
        return;
      }

      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      const guestAllowedIds =
        !session && guestSession && guestSession.store_id === storeId
          ? await getGuestThreadMessageIds(guestSession.token, storeId)
          : null;
      const matched = rows.filter((row) => {
        const rawPhone =
          typeof row.customer_phone === "string" ? row.customer_phone.trim() : "";
        // STRICT: never return blank-phone rows
        if (!rawPhone) return false;
        if (!phonesMatchServer(rawPhone, effectivePhone)) return false;
        if (guestAllowedIds !== null) {
          const rowId = typeof row.id === "string" ? row.id.trim() : String(row.id ?? "").trim();
          return Boolean(rowId) && guestAllowedIds.has(rowId);
        }
        return true;
      });

      res.json({
        messages: sortServerRowsNewestFirst(matched),
        connected: true,
        errorMessage: null,
      });
    } catch {
      res.json({
        messages: [],
        connected: false,
        errorMessage: "Failed to fetch store messages.",
      });
    }
  });

  app.post("/api/messages", async (req, res) => {
    const supabase = getServerSupabase();
    const body = (req.body || {}) as Record<string, unknown>;
    const storeId = typeof body.store_id === "string" ? body.store_id.trim() : "";
    const messageText = typeof body.message === "string" ? body.message.trim() : "";
    const session = getRequestSession(req);

    if (!supabase || !storeId || !messageText) {
      res.status(400).json({ ok: false, error: "store_id and message are required." });
      return;
    }
    if (session && session.store_id !== storeId) {
      res.status(403).json({ ok: false, error: "Access denied for this store." });
      return;
    }

    const customerPhone = session
      ? session.phone
      : normalizeBDPhoneServer(body.customer_phone);
    if (!/^01[3-9]\d{8}$/.test(customerPhone)) {
      res.status(400).json({ ok: false, error: "A valid 11-digit mobile number is required." });
      return;
    }

    let activeGuestSession = !session ? await getGuestChatSession(req) : null;
    // Only allow sender_role: "seller" for verified sellers (never allow customer spoofing)
    const requestedRole =
      typeof body.sender_role === "string" ? body.sender_role.trim().toLowerCase() : "customer";
    const isVerifiedSeller =
      requestedRole === "seller"
        ? await verifySellerBearerForStore(supabase, req, storeId)
        : false;
    const effectiveRole = isVerifiedSeller ? "seller" : "customer";

    if (!session && !isVerifiedSeller) {
      const reuseToken =
        activeGuestSession &&
        activeGuestSession.store_id === storeId &&
        phonesMatchServer(activeGuestSession.phone, customerPhone)
          ? activeGuestSession.token
          : undefined;
      if (!reuseToken) {
        try {
          activeGuestSession = await setGuestChatCookie(req, res, storeId, customerPhone);
        } catch {
          res.status(500).json({ ok: false, error: "Failed to initialize guest chat session." });
          return;
        }
      }
    }

    // Explicit allowlist
    const insertRow = {
      store_id: storeId,
      customer_phone: customerPhone,
      customer_name:
        typeof body.customer_name === "string" && body.customer_name.trim()
          ? body.customer_name.trim().slice(0, 120)
          : "Customer",
      message: messageText.slice(0, 2000),
      sender_role: effectiveRole,
      sender_type: effectiveRole,
      is_from_seller: effectiveRole === "seller",
      is_read: false,
    };

    try {
      const { data, error } = await supabase
        .from("store_messages")
        .insert([insertRow])
        .select("*");
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      const created = Array.isArray(data) && data.length > 0 ? data[0] : null;
      const createdId =
        created &&
        (created as Record<string, unknown>).id !== null &&
        (created as Record<string, unknown>).id !== undefined
          ? String((created as Record<string, unknown>).id).trim()
          : "";
      if (!session && activeGuestSession && createdId) {
        await recordGuestThreadMessageId(activeGuestSession.token, storeId, createdId);
      }
      res.json({
        ok: true,
        message: created,
      });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  app.patch("/api/messages", async (req, res) => {
    const supabase = getServerSupabase();
    const storeId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
    const session = getRequestSession(req);
    const guestSession = await getGuestChatSession(req);

    if (!supabase || !storeId || ids.length === 0) {
      res.status(400).json({ ok: false });
      return;
    }
    if (session && session.store_id !== storeId) {
      res.status(403).json({ ok: false });
      return;
    }

    const phone = session
      ? session.phone
      : guestSession && guestSession.store_id === storeId
      ? guestSession.phone
      : "";
    if (!phone || phone.length < 10) {
      res.status(401).json({ ok: false, error: "Authentication required." });
      return;
    }

    try {
      const { data: rows } = await supabase
        .from("store_messages")
        .select("*")
        .eq("store_id", storeId)
        .in("id", ids);
      const guestAllowedIds =
        !session && guestSession && guestSession.store_id === storeId
          ? await getGuestThreadMessageIds(guestSession.token, storeId)
          : null;
      const allowedIds = (Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [])
        .filter((r) => {
          if (!phonesMatchServer(r.customer_phone, phone)) return false;
          if (guestAllowedIds !== null) {
            return guestAllowedIds.has(String(r.id));
          }
          return true;
        })
        .map((r) => String(r.id));
      if (allowedIds.length === 0) {
        res.json({ ok: true });
        return;
      }
      const { error } = await supabase
        .from("store_messages")
        .update({ is_read: true })
        .eq("store_id", storeId)
        .in("id", allowedIds);
      res.json({ ok: !error });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  app.delete("/api/messages/:id", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const messageId = (req.params.id || "").trim();
    if (!supabase || !messageId) {
      res.status(400).json({ ok: false, error: "Missing message ID." });
      return;
    }
    try {
      const { data: existing } = await supabase
        .from("store_messages")
        .select("*")
        .eq("store_id", session.store_id)
        .eq("id", messageId)
        .maybeSingle();
      if (!existing) {
        res.status(404).json({ ok: false, error: "Message not found." });
        return;
      }
      const rec = existing as Record<string, unknown>;
      if (rec.sender_role !== "customer" || !phonesMatchServer(rec.customer_phone, session.phone)) {
        res.status(403).json({ ok: false, error: "Access denied." });
        return;
      }

      const { error } = await supabase
        .from("store_messages")
        .delete()
        .eq("store_id", session.store_id)
        .eq("id", messageId)
        .eq("sender_role", "customer");
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to delete message." });
    }
  });

  // =========================================================================
  // Live Supabase Return Requests Endpoints (Auth + Ownership + Allowlist)
  // =========================================================================
  const findMissingOptionalColumn = (
    err: { message?: string | null; code?: string | null },
    payload: Record<string, unknown>,
    optionalCols: string[]
  ): string | undefined => {
    const msg = String(err.message || "");
    const isMissingColError =
      /column|schema cache|Could not find/i.test(msg) ||
      err.code === "PGRST204" ||
      err.code === "42703";
    if (!isMissingColError) return undefined;
    return optionalCols.find(
      (col) => col in payload && new RegExp(`\\b${col}\\b`, "i").test(msg)
    );
  };

  app.get("/api/return-requests", async (req, res) => {
    setNoCacheHeaders(res);
    const requestedStoreId =
      typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    if (!supabase) {
      res.json({ requests: [], connected: false, errorMessage: null });
      return;
    }

    try {
      const { data, error } = await supabase
        .from("return_requests")
        .select("*")
        .eq("store_id", session.store_id);

      if (error) {
        res.json({ requests: [], connected: true, errorMessage: error.message });
        return;
      }

      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      const matched = rows.filter((row) => {
        const rawPhone =
          typeof row.customer_phone === "string" ? row.customer_phone.trim() : "";
        // STRICT: never return blank-phone rows
        if (!rawPhone) return false;
        return phonesMatchServer(rawPhone, session.phone);
      });

      res.json({
        requests: sortServerRowsNewestFirst(matched),
        connected: true,
        errorMessage: null,
      });
    } catch {
      res.json({
        requests: [],
        connected: false,
        errorMessage: "Failed to fetch return requests.",
      });
    }
  });

  app.post("/api/return-requests", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const body = req.body as Record<string, unknown> | undefined;
    if (
      !supabase ||
      !body ||
      typeof body.order_code !== "string" ||
      !body.order_code.trim() ||
      typeof body.reason !== "string" ||
      !body.reason.trim()
    ) {
      res.status(400).json({
        ok: false,
        error: "Missing order_code or reason in return request.",
      });
      return;
    }

    const proofImages = Array.isArray(body.proof_images)
      ? body.proof_images.filter(
          (u: unknown): u is string =>
            typeof u === "string" && u.trim().length > 0 && !u.startsWith("data:")
        )
      : [];
    if (proofImages.length > 0) {
      const mediaCheck = await verifyMediaUrlsNotHijacked(supabase, {
        storeId: session.store_id,
        sessionSub: session.sub,
        sessionPhone: session.phone,
        urls: proofImages,
        fallbackBucket: "return-proofs",
      });
      if (!mediaCheck.ok) {
        res.status(403).json({ ok: false, error: mediaCheck.error || "Invalid proof image URLs." });
        return;
      }
    }

    const rawOrderCode = body.order_code.trim();
    const productName =
      typeof body.product_name === "string" && body.product_name.trim()
        ? body.product_name.trim().slice(0, 240)
        : null;

    try {
      // Verify the referenced order exists in this store and belongs to the signed-in customer
      const { data: orderRowsByCode, error: orderFetchErr } = await supabase
        .from("orders")
        .select("*")
        .eq("store_id", session.store_id)
        .eq("order_code", rawOrderCode);

      if (orderFetchErr) {
        res.status(500).json({ ok: false, error: "Failed to verify order." });
        return;
      }

      let orderRow =
        Array.isArray(orderRowsByCode) && orderRowsByCode.length > 0
          ? (orderRowsByCode[0] as Record<string, unknown>)
          : null;

      if (!orderRow) {
        // Legacy fallback: orders that only populate order_number
        const { data: orderRowsByNum, error: orderNumErr } = await supabase
          .from("orders")
          .select("*")
          .eq("store_id", session.store_id)
          .eq("order_number", rawOrderCode);
        if (orderNumErr) {
          const msg = String(orderNumErr.message || "");
          const isMissingOrderNum =
            /column|schema cache|Could not find/i.test(msg) ||
            orderNumErr.code === "PGRST204" ||
            orderNumErr.code === "42703";
          if (!isMissingOrderNum) {
            res.status(500).json({ ok: false, error: "Failed to verify order." });
            return;
          }
        } else if (Array.isArray(orderRowsByNum) && orderRowsByNum.length > 0) {
          orderRow = orderRowsByNum[0] as Record<string, unknown>;
        }
      }

      if (!orderRow) {
        res.status(404).json({ ok: false, error: "Order not found." });
        return;
      }
      if (!orderMatchesCustomer(orderRow, session.sub, session.phone)) {
        res.status(403).json({
          ok: false,
          error: "You do not have permission to request a return for this order.",
        });
        return;
      }

      const verifiedOrderCode =
        typeof orderRow.order_code === "string" && orderRow.order_code.trim()
          ? orderRow.order_code.trim()
          : typeof orderRow.order_number === "string" && orderRow.order_number.trim()
          ? orderRow.order_number.trim()
          : rawOrderCode;
      const verifiedOrderId =
        orderRow.id !== undefined && orderRow.id !== null && String(orderRow.id).trim()
          ? String(orderRow.id).trim()
          : null;

      const insertRow: Record<string, unknown> = {
        store_id: session.store_id,
        order_code: verifiedOrderCode,
        order_number: verifiedOrderCode,
        order_id: verifiedOrderId,
        customer_name:
          typeof body.customer_name === "string" && body.customer_name.trim()
            ? body.customer_name.trim()
            : "Customer",
        customer_phone: session.phone,
        product_name: productName,
        reason: body.reason.trim().slice(0, 1500),
        request_type:
          typeof body.request_type === "string" && body.request_type.trim()
            ? body.request_type.trim()
            : "Return",
        refund_method:
          typeof body.refund_method === "string" && body.refund_method.trim()
            ? body.refund_method.trim()
            : null,
        refund_account:
          typeof body.refund_account === "string" && body.refund_account.trim()
            ? body.refund_account.trim()
            : null,
        proof_images: proofImages,
        photos: proofImages,
        status: "Pending",
      };

      const optionalReturnCols = [
        "order_number",
        "order_code",
        "product_name",
        "photos",
        "proof_images",
        "refund_method",
        "refund_account",
        "request_type",
      ];

      let { data, error } = await supabase
        .from("return_requests")
        .insert([insertRow])
        .select("*");

      let retryCount = 0;
      while (error && retryCount < optionalReturnCols.length) {
        const missingCol = findMissingOptionalColumn(error, insertRow, optionalReturnCols);
        if (!missingCol) break;
        delete insertRow[missingCol];
        const retry = await supabase
          .from("return_requests")
          .insert([insertRow])
          .select("*");
        data = retry.data;
        error = retry.error;
        retryCount += 1;
      }

      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }

      // Transition verified order status to 'return_requested' and notify seller
      const orderUpdateQ = verifiedOrderId
        ? supabase
            .from("orders")
            .update({ status: "return_requested" })
            .eq("store_id", session.store_id)
            .eq("id", verifiedOrderId)
        : supabase
            .from("orders")
            .update({ status: "return_requested" })
            .eq("store_id", session.store_id)
            .eq("order_code", verifiedOrderCode);

      await Promise.all([
        orderUpdateQ,
        insertSellerNotificationServer(supabase, {
          store_id: session.store_id,
          title: `রিটার্ন অনুরোধ #${verifiedOrderCode}`,
          message: `${String(insertRow.customer_name)} রিটার্ন/রিফান্ড অনুরোধ পাঠিয়েছেন${productName ? ` (${productName})` : ""}।`,
          type: "cancellations_returns",
        }),
      ]).catch(() => {});

      res.json({
        ok: true,
        request: Array.isArray(data) && data.length > 0 ? data[0] : insertRow,
      });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to create return request." });
    }
  });

  app.patch("/api/return-requests", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const body = req.body as Record<string, unknown> | undefined;
    if (
      !supabase ||
      !body ||
      typeof body.order_code !== "string" ||
      !body.order_code.trim() ||
      typeof body.reason !== "string" ||
      !body.reason.trim()
    ) {
      res.status(400).json({
        ok: false,
        error: "Missing order_code or reason in return request update.",
      });
      return;
    }

    try {
      let findQ = supabase
        .from("return_requests")
        .select("*")
        .eq("store_id", session.store_id);
      findQ =
        typeof body.id === "string" && body.id.trim()
          ? findQ.eq("id", body.id.trim())
          : findQ.eq("order_code", body.order_code.trim());
      const { data: existingRows } = await findQ;
      const existing =
        Array.isArray(existingRows) && existingRows.length > 0
          ? (existingRows[0] as Record<string, unknown>)
          : null;
      if (!existing) {
        res.status(404).json({ ok: false, error: "Return request not found." });
        return;
      }
      if (!phonesMatchServer(existing.customer_phone, session.phone)) {
        res.status(403).json({ ok: false, error: "Access denied." });
        return;
      }

      const currentStatus = String(existing.status ?? "").trim().toLowerCase();
      if (["approved", "rejected", "refunded", "completed"].includes(currentStatus)) {
        res.status(409).json({
          ok: false,
          error: "This return request has already been finalized and cannot be edited or reopened.",
        });
        return;
      }

      const hasProofImagesField = Array.isArray(body.proof_images);
      const existingProofImages = parseJsonArraySafe(existing.proof_images ?? existing.photos).filter(
        (u): u is string => typeof u === "string" && u.trim().length > 0
      );
      const proofImages = hasProofImagesField
        ? (body.proof_images as unknown[]).filter(
            (u): u is string =>
              typeof u === "string" && u.trim().length > 0 && !u.startsWith("data:")
          )
        : existingProofImages;
      if (hasProofImagesField && proofImages.length > 0) {
        const mediaCheck = await verifyMediaUrlsNotHijacked(supabase, {
          storeId: session.store_id,
          sessionSub: session.sub,
          sessionPhone: session.phone,
          urls: proofImages,
          fallbackBucket: "return-proofs",
        });
        if (!mediaCheck.ok) {
          res.status(403).json({ ok: false, error: mediaCheck.error || "Invalid proof image URLs." });
          return;
        }
      }

      const updates: Record<string, unknown> = {
        reason: body.reason.trim().slice(0, 1500),
        proof_images: proofImages,
        photos: proofImages,
      };
      if (typeof body.request_type === "string" && body.request_type.trim()) {
        updates.request_type = body.request_type.trim();
      }
      if (body.refund_method !== undefined) {
        updates.refund_method = body.refund_method || null;
      }
      if (body.refund_account !== undefined) {
        updates.refund_account = body.refund_account || null;
      }

      const optionalPatchCols = [
        "photos",
        "proof_images",
        "refund_method",
        "refund_account",
        "request_type",
      ];

      let { data, error } = await supabase
        .from("return_requests")
        .update(updates)
        .eq("store_id", session.store_id)
        .eq("id", String(existing.id))
        .select("*");

      let patchRetry = 0;
      while (error && patchRetry < optionalPatchCols.length) {
        const missingCol = findMissingOptionalColumn(error, updates, optionalPatchCols);
        if (!missingCol) break;
        delete updates[missingCol];
        const retry = await supabase
          .from("return_requests")
          .update(updates)
          .eq("store_id", session.store_id)
          .eq("id", String(existing.id))
          .select("*");
        data = retry.data;
        error = retry.error;
        patchRetry += 1;
      }

      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }
      res.json({
        ok: true,
        request: Array.isArray(data) && data.length > 0 ? data[0] : body,
      });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to update return request." });
    }
  });

  app.delete("/api/return-requests", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const requestId = typeof req.body?.id === "string" ? req.body.id.trim() : "";
    const orderCode =
      typeof req.body?.order_code === "string" ? req.body.order_code.trim() : "";
    if (!supabase || (!requestId && !orderCode)) {
      res.status(400).json({ ok: false, error: "Missing return request identifier." });
      return;
    }
    try {
      let findQ = supabase
        .from("return_requests")
        .select("*")
        .eq("store_id", session.store_id);
      findQ = requestId ? findQ.eq("id", requestId) : findQ.eq("order_code", orderCode);
      const { data: existingRows } = await findQ;
      const existing =
        Array.isArray(existingRows) && existingRows.length > 0
          ? (existingRows[0] as Record<string, unknown>)
          : null;
      if (!existing) {
        res.status(404).json({ ok: false, error: "Return request not found." });
        return;
      }
      if (!phonesMatchServer(existing.customer_phone, session.phone)) {
        res.status(403).json({ ok: false, error: "Access denied." });
        return;
      }

      const currentStatus = String(existing.status ?? "").trim().toLowerCase();
      if (["approved", "rejected", "refunded", "completed"].includes(currentStatus)) {
        res.status(409).json({
          ok: false,
          error: "This return request has already been finalized and cannot be cancelled.",
        });
        return;
      }

      const proofImages = parseJsonArraySafe(existing.proof_images ?? existing.photos).filter(
        (u: unknown): u is string => typeof u === "string" && u.trim().length > 0
      );

      const { error } = await supabase
        .from("return_requests")
        .delete()
        .eq("store_id", session.store_id)
        .eq("id", String(existing.id));
      if (error) {
        res.status(400).json({ ok: false, error: error.message });
        return;
      }

      if (proofImages.length > 0) {
        await removeUnsharedStoreStorageObjects(
          supabase,
          session.store_id,
          proofImages,
          "return-proofs"
        );
      }

      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to cancel return request." });
    }
  });

  // =========================================================================
  // Live Supabase Landing Pages Endpoints
  // =========================================================================
  app.get("/api/landing-page", async (req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    const storeId =
      typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
    const slug =
      typeof req.query.slug === "string" ? req.query.slug.trim() : "";

    if (!supabase || !storeId || !slug) {
      res.json({ landingPage: null, connected: Boolean(supabase), errorMessage: null });
      return;
    }

    try {
      const { data, error } = await supabase
        .from("landing_pages")
        .select("*")
        .eq("store_id", storeId)
        .eq("is_active", true);

      if (error) {
        res.json({ landingPage: null, connected: true, errorMessage: error.message });
        return;
      }

      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      const lowerSlug = slug.toLowerCase();
      const matched =
        rows.find((row) => typeof row.slug === "string" && row.slug.trim() === slug) ||
        rows.find((row) => typeof row.slug === "string" && row.slug.trim().toLowerCase() === lowerSlug) ||
        null;

      res.json({
        landingPage: stripLandingPageForPublic(matched),
        connected: true,
        errorMessage: null,
      });
    } catch {
      res.json({ landingPage: null, connected: false, errorMessage: "Failed to fetch landing page." });
    }
  });

  app.post("/api/landing-page/view", async (req, res) => {
    const supabase = getServerSupabase();
    const id = typeof req.body?.id === "string" ? req.body.id.trim() : "";
    if (!supabase || !id) {
      res.status(400).json({ ok: false });
      return;
    }
    try {
      const rpcRes = await supabase.rpc("increment_landing_page_views", {
        page_id: id,
      });
      if (!rpcRes.error) {
        res.json({ ok: true });
        return;
      }
      // Fallback: read current authoritative count from DB instead of trusting client count
      const { data: row } = await supabase
        .from("landing_pages")
        .select("views_count")
        .eq("id", id)
        .maybeSingle();
      if (!row) {
        res.status(404).json({ ok: false });
        return;
      }
      const current = Number((row as Record<string, unknown>).views_count ?? 0);
      const { error } = await supabase
        .from("landing_pages")
        .update({ views_count: Math.max(0, Math.round(current)) + 1 })
        .eq("id", id);
      res.json({ ok: !error });
    } catch {
      res.json({ ok: false });
    }
  });

  // =========================================================================
  // Live Supabase Store Customers Endpoints
  // =========================================================================
  app.post("/api/store-customers", async (req, res) => {
    const supabase = getServerSupabase();
    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : undefined;
    const storeId = typeof body?.store_id === "string" ? body.store_id.trim() : "";
    const session = getRequestSession(req);
    if (session && storeId && session.store_id !== storeId) {
      res.status(403).json({ ok: false, error: "Access denied for this store." });
      return;
    }
    const phone = normalizeBDPhoneServer(body?.phone ?? session?.phone ?? "");
    const rawName = typeof body?.name === "string" ? body.name.trim() : "";
    const rawAddress = typeof body?.address === "string" ? body.address.trim() : undefined;

    if (!supabase || !storeId || phone.length < 10) {
      res.status(400).json({
        ok: false,
        error: "Missing Supabase connection, store_id, or valid customer phone.",
      });
      return;
    }

    try {
      const canUpdateExisting = Boolean(
        session &&
          session.store_id === storeId &&
          phonesMatchServer(session.phone, phone)
      );
      const result = await upsertStoreCustomerInSupabase(supabase, {
        store_id: storeId,
        name: rawName || undefined,
        phone,
        email: typeof body?.email === "string" ? body.email.trim() : undefined,
        district: typeof body?.district === "string" ? body.district.trim() : undefined,
        address: rawAddress,
        allowUpdate: canUpdateExisting,
      });
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to save store customer." });
    }
  });

  app.delete("/api/store-customers", async (req, res) => {
    const requestedStoreId =
      typeof req.body?.store_id === "string" ? req.body.store_id.trim() : "";
    const session = requireCustomerSession(req, res, requestedStoreId || undefined);
    if (!session) return;

    const supabase = getServerSupabase();
    const requestedPhone = normalizeBDPhoneServer(req.body?.phone ?? session.phone);
    if (!supabase || !requestedPhone || !phonesMatchServer(requestedPhone, session.phone)) {
      res.status(403).json({ ok: false, error: "Access denied." });
      return;
    }

    const matchesTarget = (raw: unknown): boolean => phonesMatchServer(raw, session.phone);

    try {
      const { data: custRows } = await supabase
        .from("store_customers")
        .select("*")
        .eq("store_id", session.store_id);
      const matchedCustRows = (Array.isArray(custRows) ? (custRows as Record<string, unknown>[]) : [])
        .filter((r) => matchesTarget(r.phone ?? r.mobile ?? r.customer_phone));
      const custIds = matchedCustRows
        .map((r) => (typeof r.id === "string" ? r.id : ""))
        .filter(Boolean);
      const avatarUrls = new Set<string>();
      const authRecord = await findCustomerAuthById(session.store_id, session.sub);
      if (authRecord?.avatarUrl?.trim()) {
        avatarUrls.add(authRecord.avatarUrl.trim());
      }
      for (const row of matchedCustRows) {
        if (typeof row.avatar_url === "string" && row.avatar_url.trim()) {
          avatarUrls.add(row.avatar_url.trim());
        } else if (typeof row.avatar === "string" && row.avatar.trim()) {
          avatarUrls.add(row.avatar.trim());
        }
      }
      if (custIds.length > 0) {
        const { error } = await supabase
          .from("store_customers")
          .delete()
          .eq("store_id", session.store_id)
          .in("id", custIds);
        if (error) {
          res.status(400).json({ ok: false, error: error.message });
          return;
        }
      }

      const { data: msgRows } = await supabase
        .from("store_messages")
        .select("*")
        .eq("store_id", session.store_id);
      const msgIds = (Array.isArray(msgRows) ? (msgRows as Record<string, unknown>[]) : [])
        .filter((r) => matchesTarget(r.customer_phone ?? r.phone))
        .map((r) => (typeof r.id === "string" ? r.id : ""))
        .filter(Boolean);
      if (msgIds.length > 0) {
        const { error } = await supabase
          .from("store_messages")
          .delete()
          .eq("store_id", session.store_id)
          .in("id", msgIds);
        if (error) {
          res.status(400).json({ ok: false, error: error.message });
          return;
        }
      }

      const { data: notifRows } = await supabase
        .from("store_notifications")
        .select("*")
        .eq("store_id", session.store_id);
      const notifIds = (Array.isArray(notifRows) ? (notifRows as Record<string, unknown>[]) : [])
        .filter(
          (r) =>
            r.is_broadcast !== true &&
            matchesTarget(r.customer_phone ?? r.phone ?? r.target_phone)
        )
        .map((r) => (typeof r.id === "string" ? r.id : ""))
        .filter(Boolean);
      if (notifIds.length > 0) {
        const { error } = await supabase
          .from("store_notifications")
          .delete()
          .eq("store_id", session.store_id)
          .in("id", notifIds);
        if (error) {
          res.status(400).json({ ok: false, error: error.message });
          return;
        }
      }

      if (avatarUrls.size > 0) {
        const byBucket = new Map<string, string[]>();
        for (const url of avatarUrls) {
          const parsed = parseStorageObjectPath(url);
          if (!parsed) continue;
          const list = byBucket.get(parsed.bucket) || [];
          list.push(parsed.path);
          byBucket.set(parsed.bucket, list);
        }
        for (const [bucket, paths] of byBucket.entries()) {
          await supabase.storage.from(bucket).remove(paths).catch(() => {});
        }
      }

      await deleteCustomerAuthByPhone(session.store_id, session.phone);
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to delete customer data." });
    }
  });

  // =========================================================================
  // Server-side Honest Visual Image Search endpoint using Gemini Vision
  // =========================================================================
  app.post("/api/image-search", async (req, res) => {
    try {
      const apiKey = (process.env.GEMINI_API_KEY || "").trim();
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        res.status(503).json({
          error: "Visual search AI key not configured.",
        });
        return;
      }

      const { imageBase64, mimeType, catalog } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        catalog?: CatalogItemPayload[];
      };

      if (!imageBase64 || !Array.isArray(catalog) || catalog.length === 0) {
        res.status(400).json({ error: "Invalid image or catalog payload." });
        return;
      }

      const safeMime =
        typeof mimeType === "string" && mimeType.startsWith("image/")
          ? mimeType
          : "image/jpeg";

      const modelId = (process.env.GEMINI_IMAGE_SEARCH_MODEL || "gemini-4-hydrogen").trim();
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const catalogSummary = catalog
        .map(
          (item) =>
            `- ID: ${item.id} | Name: ${item.name} | Category: ${item.category}`
        )
        .join("\n");

      const prompt = `You are a forgiving, honest visual product-matching engine for an e-commerce storefront.
The uploaded image may be cropped, slightly blurry, taken in dim lighting, a partial product view, or a mobile screenshot.

Examine the uploaded image carefully and compare what you see against the store's actual catalog below:

${catalogSummary}

RULES:
1. "detectedItem": Short, clear name of the main object visible in the photo.
2. "hasExactMatch": Set to TRUE if the store sells that exact type of product—even if the photo is cropped, blurry, or a different angle/color. Set to FALSE if the object is NOT sold in this catalog. Never fabricate an exact match.
3. "exactMatchIds": Array of catalog IDs that genuinely match the product type shown. MUST be [] when hasExactMatch is false.
4. "relatedProductIds": Provide up to 6 catalog IDs ranked by visual, color, material, or category similarity (do not repeat IDs already in exactMatchIds).`;

      const response = await ai.models.generateContent({
        model: modelId,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: imageBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedItem: {
                type: Type.STRING,
                description: "Short name of the main item detected in the image.",
              },
              hasExactMatch: {
                type: Type.BOOLEAN,
                description:
                  "True if the store catalog carries this product type (forgiving of crops/blur).",
              },
              exactMatchIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Matching catalog product IDs (empty if no exact match).",
              },
              relatedProductIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  "Up to 6 visually similar or related catalog product IDs ranked by similarity.",
              },
            },
            required: [
              "detectedItem",
              "hasExactMatch",
              "exactMatchIds",
              "relatedProductIds",
            ],
          },
        },
      });

      const rawText = (response.text ?? "{}")
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();

      const parsed = JSON.parse(rawText) as {
        detectedItem?: string;
        hasExactMatch?: boolean;
        exactMatchIds?: string[];
        relatedProductIds?: string[];
      };

      const validIds = new Set(catalog.map((c) => c.id));
      const exactMatchIds = (parsed.exactMatchIds || []).filter((id) =>
        validIds.has(id)
      );
      const exactSet = new Set(exactMatchIds);
      const relatedProductIds = (parsed.relatedProductIds || [])
        .filter((id) => validIds.has(id) && !exactSet.has(id))
        .slice(0, 6);

      const hasExactMatch =
        Boolean(parsed.hasExactMatch) && exactMatchIds.length > 0;

      res.json({
        detectedItem: parsed.detectedItem || "Uploaded Photo",
        hasExactMatch,
        exactMatchIds: hasExactMatch ? exactMatchIds : [],
        relatedProductIds,
      });
    } catch (err) {
      console.error("Image search API error:", err);
      res.status(502).json({
        error: "Visual search service unavailable.",
      });
    }
  });

  // =========================================================================
  // Platform Settings Endpoint
  // =========================================================================
  app.get("/api/platform-settings", async (_req, res) => {
    setNoCacheHeaders(res);
    const supabase = getServerSupabase();
    if (!supabase) {
      res.json({ ai_logo_url: null, connected: false });
      return;
    }
    try {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("ai_logo_url")
        .limit(1)
        .maybeSingle();
      if (error || !data) {
        res.json({ ai_logo_url: null, connected: true });
        return;
      }
      const aiLogoUrl =
        typeof (data as Record<string, unknown>).ai_logo_url === "string"
          ? ((data as Record<string, unknown>).ai_logo_url as string).trim()
          : null;
      res.json({ ai_logo_url: aiLogoUrl || null, connected: true });
    } catch {
      res.json({ ai_logo_url: null, connected: true });
    }
  });

  // =========================================================================
  // AI Assistant Gateway Proxy (verified seller auth + customer-friendly 503)
  // =========================================================================
  app.post("/api/ai-assistant", async (req, res) => {
    setNoCacheHeaders(res);
    const body = (
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {}
    ) as {
      role?: unknown;
      store_id?: unknown;
      message?: unknown;
      history?: unknown;
      language?: unknown;
      lang?: unknown;
      action?: unknown;
      action_id?: unknown;
    };

    const rawLang =
      typeof body.lang === "string"
        ? body.lang
        : typeof body.language === "string"
        ? body.language
        : "";
    const lang: "bn" | "en" =
      rawLang.trim().toLowerCase() === "bn" ? "bn" : "en";
    const requestedRole =
      typeof body.role === "string" ? body.role.trim().toLowerCase() : "customer";
    const isSeller = requestedRole === "seller";
    const storeId = typeof body.store_id === "string" ? body.store_id.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const action =
      body.action === "confirm" || body.action === "cancel"
        ? body.action
        : undefined;
    const actionId =
      typeof body.action_id === "string" ? body.action_id.trim() : "";

    if (!storeId) {
      res.status(400).json({ ok: false, error: "Missing active store_id." });
      return;
    }

    let sellerUserId = "";
    let sellerStoreName = "";

    if (isSeller) {
      const authHeader =
        typeof req.headers.authorization === "string"
          ? req.headers.authorization.trim()
          : "";
      const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
      const accessToken = bearerMatch ? bearerMatch[1].trim() : "";
      if (!accessToken) {
        res.status(401).json({
          ok: false,
          error:
            lang === "bn"
              ? "সেলার এআই অ্যাসিস্ট্যান্ট ব্যবহার করতে অনুগ্রহ করে লগইন করুন।"
              : "Seller authentication required.",
        });
        return;
      }

      const supabase = getServerSupabase();
      if (!supabase) {
        res.status(503).json({
          ok: false,
          notDeployed: true,
          error:
            lang === "bn"
              ? "সার্ভার কনফিগারেশন অনুপস্থিত থাকায় সেলার এআই অ্যাসিস্ট্যান্ট সাময়িকভাবে অনুপলব্ধ।"
              : "Seller AI assistant is temporarily unavailable because the server backend is not configured.",
        });
        return;
      }

      const { data: userData, error: authErr } =
        await supabase.auth.getUser(accessToken);
      const user = userData?.user;
      if (authErr || !user?.id) {
        res.status(401).json({
          ok: false,
          error:
            lang === "bn"
              ? "অবৈধ বা মেয়াদোত্তীর্ণ সেলার সেশন। অনুগ্রহ করে আবার লগইন করুন।"
              : "Invalid or expired seller session. Please sign in again.",
        });
        return;
      }

      const { data: storeRow, error: storeErr } = await supabase
        .from("stores")
        .select("id, owner_id, user_id, name")
        .eq("id", storeId)
        .maybeSingle();

      if (storeErr) {
        const isInvalidUuid = storeErr.code === "22P02";
        res.status(isInvalidUuid ? 400 : 500).json({
          ok: false,
          error: isInvalidUuid
            ? lang === "bn"
              ? "অবৈধ স্টোর আইডি।"
              : "Invalid store_id."
            : lang === "bn"
            ? "স্টোরের মালিকানা যাচাই করা যায়নি।"
            : "Unable to verify store ownership.",
        });
        return;
      }

      if (!storeRow) {
        res.status(404).json({
          ok: false,
          error: lang === "bn" ? "স্টোর পাওয়া যায়নি।" : "Store not found.",
        });
        return;
      }

      const rec = storeRow as Record<string, unknown>;
      const ownerId =
        typeof rec.owner_id === "string" && rec.owner_id.trim()
          ? rec.owner_id.trim()
          : typeof rec.user_id === "string" && rec.user_id.trim()
          ? rec.user_id.trim()
          : "";
      if (!ownerId || ownerId !== user.id) {
        res.status(403).json({
          ok: false,
          error:
            lang === "bn"
              ? "এই স্টোরের জন্য আপনার অনুমতি নেই।"
              : "Access denied for this store.",
        });
        return;
      }

      sellerUserId = user.id;
      sellerStoreName = typeof rec.name === "string" ? rec.name.trim() : "";

      if (action) {
        if (!actionId) {
          res.status(400).json({
            ok: false,
            error: "action_id is required when confirming or cancelling an action.",
          });
          return;
        }
      } else if (!message) {
        res.status(400).json({ ok: false, error: "Message is required." });
        return;
      }
    } else if (!message) {
      res.status(400).json({ ok: false, error: "Message is required." });
      return;
    }

    const gatewayUrl = (
      process.env.MASTAR_AI_GATEWAY_URL ||
      process.env.VEXISO_AI_GATEWAY_URL ||
      process.env.AI_ASSISTANT_EDGE_FUNCTION_URL ||
      ""
    ).trim();
    const gatewayKey = (
      process.env.MASTAR_AI_GATEWAY_KEY ||
      process.env.VEXISO_AI_GATEWAY_KEY ||
      ""
    ).trim();

    if (!gatewayUrl || (isSeller && !gatewayKey)) {
      res.status(503).json({
        ok: false,
        notDeployed: true,
        error: isSeller
          ? lang === "bn"
            ? "সেলার এআই অ্যাসিস্ট্যান্ট গেটওয়ে এখনো যুক্ত করা হয়নি। সার্ভারে গেটওয়ে URL এবং API কী কনফিগার করুন।"
            : "Seller AI assistant gateway is not connected yet. Please configure the AI gateway URL and API key on the server."
          : lang === "bn"
          ? "এআই অ্যাসিস্ট্যান্ট সাময়িকভাবে অনুপলব্ধ। যেকোনো সহায়তার জন্য আমাদের লাইভ চ্যাটে যোগাযোগ করুন।"
          : "AI assistant is temporarily unavailable. You can reach us anytime via Live Chat.",
      });
      return;
    }

    const safeHistory = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is { role: string; content: string } =>
              Boolean(item) &&
              typeof item === "object" &&
              ((item as Record<string, unknown>).role === "user" ||
                (item as Record<string, unknown>).role === "assistant") &&
              typeof (item as Record<string, unknown>).content === "string"
          )
          .slice(-12)
          .map((item) => ({
            role: item.role,
            content: item.content.slice(0, 4000),
          }))
      : [];

    const upstreamPayload: Record<string, unknown> = {
      // Never blindly trust req.body.role: only verified sellers get role "seller"
      role: isSeller ? "seller" : "customer",
      store_id: storeId,
      history: safeHistory,
      language: lang,
      lang,
    };

    if (isSeller) {
      upstreamPayload.seller_user_id = sellerUserId;
      upstreamPayload.store_name = sellerStoreName;
      if (action) {
        upstreamPayload.action = action;
        upstreamPayload.action_id = actionId;
      }
      if (message) {
        upstreamPayload.message = message;
      }
    } else {
      upstreamPayload.message = message;
    }

    try {
      const upstream = await fetch(gatewayUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(gatewayKey ? { Authorization: `Bearer ${gatewayKey}` } : {}),
        },
        body: JSON.stringify(upstreamPayload),
      });
      const rawData = await upstream.json().catch(() => ({}));
      const dataObj =
        rawData && typeof rawData === "object" && !Array.isArray(rawData)
          ? (rawData as Record<string, unknown>)
          : {};
      if (!upstream.ok || dataObj.ok === false) {
        res.status(!upstream.ok ? upstream.status : 502).json({
          ok: false,
          error:
            (typeof dataObj.error === "string" && dataObj.error) ||
            (isSeller
              ? "Seller AI assistant is temporarily unavailable. Please try again shortly."
              : "AI assistant is temporarily unavailable. Please try again later."),
        });
        return;
      }
      res.json({ ...dataObj, ok: true });
    } catch {
      res.status(502).json({
        ok: false,
        error: isSeller
          ? "Could not reach the seller AI assistant gateway right now. Please try again shortly."
          : "Could not reach AI assistant right now. Please try Live Chat.",
      });
    }
  });

  // Expose lightweight AI availability flag so clients never show a dead/unconfigured drawer
  app.get("/api/ai/status", (_req, res) => {
    const gatewayUrl = (
      process.env.MASTAR_AI_GATEWAY_URL ||
      process.env.VEXISO_AI_GATEWAY_URL ||
      process.env.AI_ASSISTANT_EDGE_FUNCTION_URL ||
      ""
    ).trim();
    const gatewayKey = (
      process.env.MASTAR_AI_GATEWAY_KEY ||
      process.env.VEXISO_AI_GATEWAY_KEY ||
      ""
    ).trim();
    res.json({
      ok: true,
      customerEnabled: Boolean(gatewayUrl),
      sellerEnabled: Boolean(gatewayUrl && gatewayKey),
    });
  });

  // Robots policy for customer storefronts
  app.get("/robots.txt", (_req, res) => {
    res
      .type("text/plain")
      .send("User-agent: *\nAllow: /\nDisallow: /api/\n");
  });

  // Return JSON 404 for any unmatched /api/* route (never fall through to SPA index.html)
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ ok: false, error: "API endpoint not found." });
  });

  const escapeHtmlAttr = (val: string) =>
    val
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const STORE_META_CACHE_MAX = 200;
  const storeMetaCache = new Map<string, { title: string; description: string; image: string; expiresAt: number }>();

  const injectTenantMetadata = async (html: string, req: express.Request): Promise<string> => {
    try {
      const storeId = typeof req.query.store_id === "string" ? req.query.store_id.trim() : "";
      const storeSlug = typeof req.query.store === "string" ? req.query.store.trim() : "";
      const hostname = (req.hostname || req.headers.host || "").toString();
      const cacheKey = `${hostname}|${storeId}|${storeSlug}`;
      const now = Date.now();
      let meta = storeMetaCache.get(cacheKey);
      if (!meta || meta.expiresAt < now) {
        const sb = getServerSupabase();
        if (!sb) return html;
        const { data: rows, error } = await sb
          .from("stores")
          .select("id, name, slug, subdomain, tagline, custom_domain, status, is_active, logo_url, created_at")
          .limit(200);
        if (error || !Array.isArray(rows)) return html;
        const resolved = resolveStoreRowOnServer(rows as Record<string, unknown>[], {
          storeId,
          storeSlug,
          hostname,
        });
        if (!resolved.store) return html;
        const rawName = String(resolved.store.name ?? "").trim();
        if (!rawName) return html;
        const rawDesc = String(resolved.store.tagline ?? "").trim();
        const rawLogo = String(resolved.store.logo_url ?? "").trim();
        meta = {
          title: `${rawName} — Online Store`,
          description: rawDesc || `Shop quality products online from ${rawName} with fast delivery across Bangladesh.`,
          image: /^https?:\/\//i.test(rawLogo) ? rawLogo : "",
          expiresAt: now + 5 * 60 * 1000,
        };
        if (storeMetaCache.size >= STORE_META_CACHE_MAX) {
          const oldestKey = storeMetaCache.keys().next().value;
          if (oldestKey !== undefined) storeMetaCache.delete(oldestKey);
        }
        storeMetaCache.set(cacheKey, meta);
      }
      const safeTitle = escapeHtmlAttr(meta.title);
      const safeDesc = escapeHtmlAttr(meta.description);
      let out = html
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
        .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
        .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
        .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`);
      if (meta.image) {
        out = out.replace(
          /<\/head>/i,
          `  <meta property="og:image" content="${escapeHtmlAttr(meta.image)}" />\n  </head>`
        );
      }
      return out;
    } catch {
      return html;
    }
  };

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.join(__dirname, "index.html"))
      ? __dirname
      : path.resolve(__dirname, "dist");
    const indexHtmlPath = path.join(distPath, "index.html");
    const cachedIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, "utf8")
      : "";
    app.use(express.static(distPath, { index: false }));
    app.get("*", async (req, res) => {
      if (!cachedIndexHtml) {
        res.sendFile(indexHtmlPath);
        return;
      }
      const injected = await injectTenantMetadata(cachedIndexHtml, req);
      res.type("html").send(injected);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
