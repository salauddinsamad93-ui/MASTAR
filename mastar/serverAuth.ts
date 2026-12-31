import crypto from "crypto";
import fs from "fs";
import path from "path";
import type express from "express";
import type { SupabaseClient } from "@supabase/supabase-js";

export const SESSION_COOKIE_NAME = "mastar_session";
export const GUEST_CHAT_COOKIE_NAME = "mastar_guest_chat";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SCRYPT_KEYLEN = 64;
const MAX_GUEST_THREADS = 2000;
const MAX_MESSAGES_PER_GUEST_THREAD = 500;

export interface CustomerAddressRecord {
  division: string;
  district: string;
  upazila: string;
  exactAddress: string;
}

export interface StoredCustomerAuth {
  id: string;
  store_id: string;
  fullName: string;
  mobile: string;
  email: string;
  passwordSalt: string;
  passwordDigest: string;
  address: CustomerAddressRecord;
  avatarUrl?: string;
  created_at: string;
  updated_at: string;
}

export interface PublicCustomerUser {
  id: string;
  store_id: string;
  fullName: string;
  mobile: string;
  email: string;
  address: CustomerAddressRecord;
  avatarUrl?: string;
  created_at: string;
}

export interface SessionPayload {
  sub: string;
  store_id: string;
  phone: string;
  email: string;
  iat: number;
  exp: number;
}

export interface GuestChatSessionPayload {
  token: string;
  store_id: string;
  phone: string;
  exp: number;
}

export class AuthStoreError extends Error {
  code: "DUPLICATE_ACCOUNT" | "INVALID_INPUT" | "DB_ERROR";
  constructor(
    code: "DUPLICATE_ACCOUNT" | "INVALID_INPUT" | "DB_ERROR",
    message: string
  ) {
    super(message);
    this.name = "AuthStoreError";
    this.code = code;
  }
}

type SupabaseGetter = () => SupabaseClient | null;
type ServiceRoleCheck = () => boolean;

let authSupabaseGetter: SupabaseGetter | null = null;
let authServiceRoleCheck: ServiceRoleCheck | null = null;
let warnedFileFallback = false;
let warnedMissingProdSecret = false;

export function configureServerAuthSupabase(
  getter: SupabaseGetter,
  isServiceRoleConfigured?: ServiceRoleCheck
): void {
  authSupabaseGetter = getter;
  authServiceRoleCheck = isServiceRoleConfigured || null;
}

function getAuthSupabase(): SupabaseClient | null {
  if (!authSupabaseGetter) return null;
  if (authServiceRoleCheck && !authServiceRoleCheck()) {
    if (!warnedFileFallback) {
      warnedFileFallback = true;
      console.warn(
        "[MASTAR serverAuth] SUPABASE_SERVICE_ROLE_KEY is not configured; falling back to local .data/ file storage for customer auth & guest chat threads. Do NOT run this way on Render free plan (ephemeral disk)."
      );
    }
    return null;
  }
  return authSupabaseGetter();
}

function isInvalidUuidError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "22P02" || /invalid input syntax for type uuid/i.test(String(err.message || ""));
}

function isUniqueViolationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "23505" || /duplicate key value violates unique constraint/i.test(String(err.message || ""));
}

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), ".data");
const AUTH_STORE_FILE = path.join(DATA_DIR, "customer_auth.json");
const SECRET_FILE = path.join(DATA_DIR, "session_secret");
const GUEST_THREADS_FILE = path.join(DATA_DIR, "guest_chat_threads.json");

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

let cachedSecret: string | null = null;

function getSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || "").trim();
  if (envSecret.length >= 16) {
    return envSecret;
  }
  if (cachedSecret) return cachedSecret;
  if (process.env.NODE_ENV === "production") {
    if (!warnedMissingProdSecret) {
      warnedMissingProdSecret = true;
      console.error(
        "[MASTAR serverAuth] SESSION_SECRET is missing or shorter than 16 chars in production! Using an ephemeral process-local secret; sessions will reset on restart until SESSION_SECRET is set."
      );
    }
    cachedSecret = crypto.randomBytes(32).toString("hex");
    return cachedSecret;
  }
  try {
    ensureDataDir();
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, "utf8").trim();
      if (existing.length >= 32) {
        cachedSecret = existing;
        return cachedSecret;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    cachedSecret = generated;
    return generated;
  } catch {
    // Fallback to process-local ephemeral secret if disk is read-only
    cachedSecret = crypto.randomBytes(32).toString("hex");
    return cachedSecret;
  }
}

export function normalizeBDPhoneServer(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const digits = String(raw).replace(/[^\d]/g, "");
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

export function phonesMatchServer(a: unknown, b: unknown): boolean {
  const na = normalizeBDPhoneServer(a);
  const nb = normalizeBDPhoneServer(b);
  if (!na || !nb || na.length < 10 || nb.length < 10) return false;
  return na === nb || na.slice(-10) === nb.slice(-10);
}

export function hashPassword(password: string): { salt: string; digest: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const digest = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return { salt, digest };
}

export function verifyPassword(password: string, salt: string, expectedDigest: string): boolean {
  if (!password || !salt || !expectedDigest) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(expectedDigest, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function toPublicUser(rec: StoredCustomerAuth): PublicCustomerUser {
  return {
    id: rec.id,
    store_id: rec.store_id,
    fullName: rec.fullName,
    mobile: rec.mobile,
    email: rec.email,
    address: rec.address,
    avatarUrl: rec.avatarUrl,
    created_at: rec.created_at,
  };
}

function normalizeAddress(raw: unknown): CustomerAddressRecord {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  return {
    division: typeof obj.division === "string" ? obj.division.trim() : "",
    district: typeof obj.district === "string" ? obj.district.trim() : "",
    upazila: typeof obj.upazila === "string" ? obj.upazila.trim() : "",
    exactAddress: typeof obj.exactAddress === "string" ? obj.exactAddress.trim() : "",
  };
}

function mapDbRowToCustomerAuth(row: Record<string, unknown>): StoredCustomerAuth {
  return {
    id: String(row.id ?? ""),
    store_id: String(row.store_id ?? ""),
    fullName: String(row.full_name ?? ""),
    mobile: String(row.mobile ?? ""),
    email: String(row.email ?? ""),
    passwordSalt: String(row.password_salt ?? ""),
    passwordDigest: String(row.password_digest ?? ""),
    address: normalizeAddress(row.address),
    avatarUrl: typeof row.avatar_url === "string" ? row.avatar_url : undefined,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

// =============================================================================
// Local .data/ fallback (used ONLY when SUPABASE_SERVICE_ROLE_KEY is unset)
// =============================================================================

let inMemoryUsers: StoredCustomerAuth[] | null = null;

function loadAuthRecords(): StoredCustomerAuth[] {
  if (inMemoryUsers) return inMemoryUsers;
  try {
    ensureDataDir();
    if (!fs.existsSync(AUTH_STORE_FILE)) {
      inMemoryUsers = [];
      return inMemoryUsers;
    }
    const raw = fs.readFileSync(AUTH_STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    inMemoryUsers = Array.isArray(parsed) ? (parsed as StoredCustomerAuth[]) : [];
    return inMemoryUsers;
  } catch {
    inMemoryUsers = [];
    return inMemoryUsers;
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDataDir();
  const tmpFile = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmpFile, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function saveAuthRecords(records: StoredCustomerAuth[]): void {
  inMemoryUsers = records;
  try {
    atomicWriteJson(AUTH_STORE_FILE, records);
  } catch (err) {
    console.error("Failed to persist customer auth store:", err);
  }
}

// =============================================================================
// Customer Auth CRUD (Postgres-backed when service_role Supabase is configured)
// =============================================================================

export async function findCustomerAuthById(
  storeId: string,
  id: string
): Promise<StoredCustomerAuth | null> {
  const cleanStoreId = storeId.trim();
  const cleanId = id.trim();
  if (!cleanStoreId || !cleanId) return null;

  const supabase = getAuthSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("customer_auth")
      .select("*")
      .eq("store_id", cleanStoreId)
      .eq("id", cleanId)
      .maybeSingle();
    if (error) {
      if (isInvalidUuidError(error)) return null;
      throw new AuthStoreError("DB_ERROR", error.message || "Failed to load customer account.");
    }
    return data ? mapDbRowToCustomerAuth(data as Record<string, unknown>) : null;
  }

  const records = loadAuthRecords();
  return records.find((r) => r.store_id === cleanStoreId && r.id === cleanId) || null;
}

export async function findCustomerAuthByIdentifier(
  storeId: string,
  identifier: string
): Promise<StoredCustomerAuth | null> {
  const cleanStoreId = storeId.trim();
  const cleanId = identifier.trim().toLowerCase();
  const cleanPhone = normalizeBDPhoneServer(identifier);
  if (!cleanStoreId || (!cleanId && cleanPhone.length < 10)) return null;

  const supabase = getAuthSupabase();
  if (supabase) {
    if (cleanId) {
      const byEmail = await supabase
        .from("customer_auth")
        .select("*")
        .eq("store_id", cleanStoreId)
        .eq("email", cleanId)
        .maybeSingle();
      if (byEmail.error) {
        if (isInvalidUuidError(byEmail.error)) return null;
        throw new AuthStoreError("DB_ERROR", byEmail.error.message || "Failed to look up customer account.");
      }
      if (byEmail.data) {
        return mapDbRowToCustomerAuth(byEmail.data as Record<string, unknown>);
      }
    }

    if (cleanPhone.length >= 10) {
      // Fast path: exact normalized phone match
      const byExactPhone = await supabase
        .from("customer_auth")
        .select("*")
        .eq("store_id", cleanStoreId)
        .eq("mobile", cleanPhone)
        .maybeSingle();
      if (byExactPhone.error) {
        if (isInvalidUuidError(byExactPhone.error)) return null;
        throw new AuthStoreError("DB_ERROR", byExactPhone.error.message || "Failed to look up customer account.");
      }
      if (byExactPhone.data) {
        return mapDbRowToCustomerAuth(byExactPhone.data as Record<string, unknown>);
      }
    }

    return null;
  }

  const records = loadAuthRecords();
  return (
    records.find((r) => {
      if (r.store_id !== cleanStoreId) return false;
      if (r.email.toLowerCase() === cleanId) return true;
      if (cleanPhone.length >= 10 && phonesMatchServer(r.mobile, cleanPhone)) return true;
      return false;
    }) || null
  );
}

export async function hasDuplicateCustomerAuth(
  storeId: string,
  mobile: string,
  email: string,
  excludeUserId?: string
): Promise<boolean> {
  const cleanStoreId = storeId.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = normalizeBDPhoneServer(mobile);
  if (!cleanStoreId || (!cleanEmail && cleanPhone.length < 10)) return false;

  const supabase = getAuthSupabase();
  if (supabase) {
    if (cleanEmail) {
      let query = supabase
        .from("customer_auth")
        .select("id")
        .eq("store_id", cleanStoreId)
        .eq("email", cleanEmail);
      if (excludeUserId) query = query.neq("id", excludeUserId);
      const { data, error } = await query.limit(1);
      if (error) {
        if (isInvalidUuidError(error)) return false;
        throw new AuthStoreError("DB_ERROR", error.message || "Failed to check existing email.");
      }
      if (Array.isArray(data) && data.length > 0) return true;
    }

    if (cleanPhone.length >= 10) {
      let query = supabase
        .from("customer_auth")
        .select("id")
        .eq("store_id", cleanStoreId)
        .eq("mobile", cleanPhone);
      if (excludeUserId) query = query.neq("id", excludeUserId);
      const { data, error } = await query.limit(1);
      if (error) {
        if (isInvalidUuidError(error)) return false;
        throw new AuthStoreError("DB_ERROR", error.message || "Failed to check existing mobile number.");
      }
      if (Array.isArray(data) && data.length > 0) return true;
    }

    return false;
  }

  const records = loadAuthRecords();
  return records.some((r) => {
    if (r.store_id !== cleanStoreId) return false;
    if (excludeUserId && r.id === excludeUserId) return false;
    // Ignore any placeholder guest records without a real password digest
    if (!r.passwordDigest || !r.passwordSalt || r.id.startsWith("lp-")) return false;
    if (cleanEmail && r.email.toLowerCase() === cleanEmail) return true;
    if (cleanPhone.length >= 10 && phonesMatchServer(r.mobile, cleanPhone)) return true;
    return false;
  });
}

export async function createCustomerAuth(input: {
  store_id: string;
  fullName: string;
  mobile: string;
  email: string;
  password: string;
  address: CustomerAddressRecord;
}): Promise<StoredCustomerAuth> {
  const { salt, digest } = hashPassword(input.password);
  const now = new Date().toISOString();
  const id = `cust_${crypto.randomBytes(8).toString("hex")}`;
  const cleanStoreId = input.store_id.trim();
  const cleanFullName = input.fullName.trim();
  const cleanMobile = normalizeBDPhoneServer(input.mobile);
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanAddress: CustomerAddressRecord = {
    division: input.address.division.trim(),
    district: input.address.district.trim(),
    upazila: input.address.upazila.trim(),
    exactAddress: input.address.exactAddress.trim(),
  };

  const supabase = getAuthSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("customer_auth")
      .insert([
        {
          id,
          store_id: cleanStoreId,
          full_name: cleanFullName,
          mobile: cleanMobile,
          email: cleanEmail,
          password_salt: salt,
          password_digest: digest,
          address: cleanAddress,
          created_at: now,
          updated_at: now,
        },
      ])
      .select("*")
      .single();

    if (error) {
      if (isUniqueViolationError(error)) {
        throw new AuthStoreError(
          "DUPLICATE_ACCOUNT",
          "An account with this mobile number or email already exists. Please Sign In."
        );
      }
      if (isInvalidUuidError(error)) {
        throw new AuthStoreError("INVALID_INPUT", "Invalid store identifier.");
      }
      throw new AuthStoreError("DB_ERROR", error.message || "Failed to create customer account.");
    }

    return mapDbRowToCustomerAuth(data as Record<string, unknown>);
  }

  const records = loadAuthRecords();
  const record: StoredCustomerAuth = {
    id,
    store_id: cleanStoreId,
    fullName: cleanFullName,
    mobile: cleanMobile,
    email: cleanEmail,
    passwordSalt: salt,
    passwordDigest: digest,
    address: cleanAddress,
    created_at: now,
    updated_at: now,
  };
  records.push(record);
  saveAuthRecords(records);
  return record;
}

export async function updateCustomerAuth(
  storeId: string,
  id: string,
  patch: Partial<Pick<StoredCustomerAuth, "fullName" | "mobile" | "email" | "address" | "avatarUrl">>
): Promise<StoredCustomerAuth | null> {
  const cleanStoreId = storeId.trim();
  const cleanId = id.trim();
  if (!cleanStoreId || !cleanId) return null;

  const supabase = getAuthSupabase();
  if (supabase) {
    const dbPatch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.fullName !== undefined) dbPatch.full_name = patch.fullName.trim();
    if (patch.mobile !== undefined) dbPatch.mobile = normalizeBDPhoneServer(patch.mobile);
    if (patch.email !== undefined) dbPatch.email = patch.email.trim().toLowerCase();
    if (patch.address !== undefined) dbPatch.address = normalizeAddress(patch.address);
    if (patch.avatarUrl !== undefined) dbPatch.avatar_url = patch.avatarUrl;

    const { data, error } = await supabase
      .from("customer_auth")
      .update(dbPatch)
      .eq("store_id", cleanStoreId)
      .eq("id", cleanId)
      .select("*")
      .maybeSingle();

    if (error) {
      if (isUniqueViolationError(error)) {
        throw new AuthStoreError(
          "DUPLICATE_ACCOUNT",
          "Another account already uses this mobile number or email address."
        );
      }
      if (isInvalidUuidError(error)) return null;
      throw new AuthStoreError("DB_ERROR", error.message || "Failed to update customer profile.");
    }
    return data ? mapDbRowToCustomerAuth(data as Record<string, unknown>) : null;
  }

  const records = loadAuthRecords();
  const idx = records.findIndex((r) => r.store_id === cleanStoreId && r.id === cleanId);
  if (idx === -1) return null;
  const current = records[idx];
  const updated: StoredCustomerAuth = {
    ...current,
    ...(patch.fullName !== undefined ? { fullName: patch.fullName.trim() } : {}),
    ...(patch.mobile !== undefined ? { mobile: normalizeBDPhoneServer(patch.mobile) } : {}),
    ...(patch.email !== undefined ? { email: patch.email.trim().toLowerCase() } : {}),
    ...(patch.address !== undefined ? { address: patch.address } : {}),
    ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
    updated_at: new Date().toISOString(),
  };
  records[idx] = updated;
  saveAuthRecords(records);
  return updated;
}

export async function updateCustomerPassword(
  storeId: string,
  id: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanStoreId = storeId.trim();
  const cleanId = id.trim();

  const supabase = getAuthSupabase();
  if (supabase) {
    const current = await findCustomerAuthById(cleanStoreId, cleanId);
    if (!current) return { ok: false, error: "Customer account not found." };
    if (!verifyPassword(currentPassword, current.passwordSalt, current.passwordDigest)) {
      return { ok: false, error: "Current password is incorrect." };
    }
    const { salt, digest } = hashPassword(newPassword);
    const { error } = await supabase
      .from("customer_auth")
      .update({
        password_salt: salt,
        password_digest: digest,
        updated_at: new Date().toISOString(),
      })
      .eq("store_id", cleanStoreId)
      .eq("id", cleanId);
    if (error) {
      throw new AuthStoreError("DB_ERROR", error.message || "Unable to update password.");
    }
    return { ok: true };
  }

  const records = loadAuthRecords();
  const idx = records.findIndex((r) => r.store_id === cleanStoreId && r.id === cleanId);
  if (idx === -1) return { ok: false, error: "Customer account not found." };
  const current = records[idx];
  if (!verifyPassword(currentPassword, current.passwordSalt, current.passwordDigest)) {
    return { ok: false, error: "Current password is incorrect." };
  }
  const { salt, digest } = hashPassword(newPassword);
  records[idx] = {
    ...current,
    passwordSalt: salt,
    passwordDigest: digest,
    updated_at: new Date().toISOString(),
  };
  saveAuthRecords(records);
  return { ok: true };
}

export async function deleteCustomerAuthByPhone(
  storeId: string,
  phone: string
): Promise<boolean> {
  const cleanStoreId = storeId.trim();
  const cleanPhone = normalizeBDPhoneServer(phone);
  if (!cleanStoreId || cleanPhone.length < 10) return false;

  const supabase = getAuthSupabase();
  if (supabase) {
    const { data: deletedRows, error: delErr } = await supabase
      .from("customer_auth")
      .delete()
      .eq("store_id", cleanStoreId)
      .eq("mobile", cleanPhone)
      .select("id");
    if (delErr) {
      if (isInvalidUuidError(delErr)) return false;
      throw new AuthStoreError("DB_ERROR", delErr.message || "Failed to delete customer account.");
    }
    return Array.isArray(deletedRows) && deletedRows.length > 0;
  }

  const records = loadAuthRecords();
  const next = records.filter(
    (r) => !(r.store_id === cleanStoreId && phonesMatchServer(r.mobile, phone))
  );
  if (next.length === records.length) return false;
  saveAuthRecords(next);
  return true;
}

// =============================================================================
// Signed Session Cookies (HMAC-SHA256)
// =============================================================================

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

function signToken(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function createSessionToken(user: StoredCustomerAuth): string {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: user.id,
    store_id: user.store_id,
    phone: normalizeBDPhoneServer(user.mobile),
    email: user.email,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = signToken(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;
  const expectedSig = signToken(payloadB64);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(base64UrlDecode(payloadB64)) as SessionPayload;
    if (!payload || typeof payload.sub !== "string" || typeof payload.store_id !== "string") {
      return null;
    }
    if (typeof payload.exp !== "number" || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    const v = part.slice(eqIdx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function getRequestSession(req: express.Request): SessionPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  return verifySessionToken(rawToken);
}

function isSecureRequest(req: express.Request): boolean {
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string" && proto.split(",")[0].trim() === "https") return true;
  return Boolean(req.secure);
}

export function setSessionCookie(
  req: express.Request,
  res: express.Response,
  user: StoredCustomerAuth
): void {
  const token = createSessionToken(user);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(req: express.Request, res: express.Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function requireCustomerSession(
  req: express.Request,
  res: express.Response,
  expectedStoreId?: string
): SessionPayload | null {
  const session = getRequestSession(req);
  if (!session) {
    res.status(401).json({
      ok: false,
      error: "Authentication required. Please sign in to continue.",
    });
    return null;
  }
  if (expectedStoreId && expectedStoreId.trim() && session.store_id !== expectedStoreId.trim()) {
    res.status(403).json({
      ok: false,
      error: "Access denied for this store.",
    });
    return null;
  }
  return session;
}

// =============================================================================
// Guest Chat Threads (Postgres-backed when service_role Supabase is configured)
// =============================================================================

interface GuestChatThreadRecord {
  token: string;
  store_id: string;
  phone: string;
  messageIds: string[];
  created_at: string;
  exp: number;
}

let inMemoryGuestThreads: GuestChatThreadRecord[] | null = null;

function loadGuestThreadsFile(): GuestChatThreadRecord[] {
  if (inMemoryGuestThreads) return inMemoryGuestThreads;
  try {
    ensureDataDir();
    if (!fs.existsSync(GUEST_THREADS_FILE)) {
      inMemoryGuestThreads = [];
      return inMemoryGuestThreads;
    }
    const raw = fs.readFileSync(GUEST_THREADS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    const now = Date.now();
    inMemoryGuestThreads = Array.isArray(parsed)
      ? (parsed as GuestChatThreadRecord[]).filter(
          (t) =>
            t &&
            typeof t.token === "string" &&
            t.token.length >= 32 &&
            typeof t.store_id === "string" &&
            typeof t.phone === "string" &&
            Array.isArray(t.messageIds) &&
            typeof t.exp === "number" &&
            t.exp > now
        )
      : [];
    return inMemoryGuestThreads;
  } catch {
    inMemoryGuestThreads = [];
    return inMemoryGuestThreads;
  }
}

function saveGuestThreadsFile(threads: GuestChatThreadRecord[]): void {
  const now = Date.now();
  let active = threads.filter((t) => typeof t.exp === "number" && t.exp > now);
  if (active.length > MAX_GUEST_THREADS) {
    active = active.slice(active.length - MAX_GUEST_THREADS);
  }
  inMemoryGuestThreads = active;
  try {
    atomicWriteJson(GUEST_THREADS_FILE, active);
  } catch (err) {
    console.error("Failed to persist guest chat threads:", err);
  }
}

function mapDbRowToGuestThread(row: Record<string, unknown>): GuestChatThreadRecord | null {
  const token = typeof row.token === "string" ? row.token : "";
  const storeId = typeof row.store_id === "string" ? row.store_id : "";
  const phone = typeof row.phone === "string" ? row.phone : "";
  const exp =
    typeof row.expires_at === "string" ? Date.parse(row.expires_at) : NaN;
  const messageIds = Array.isArray(row.message_ids)
    ? (row.message_ids as unknown[]).filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0
      )
    : [];
  if (token.length < 32 || !storeId || !phone || Number.isNaN(exp) || exp <= Date.now()) {
    return null;
  }
  return {
    token,
    store_id: storeId,
    phone,
    messageIds,
    created_at: String(row.created_at ?? ""),
    exp,
  };
}

async function findGuestThread(
  token: string,
  storeId: string
): Promise<GuestChatThreadRecord | null> {
  if (!token || token.length < 32 || !storeId) return null;

  const supabase = getAuthSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("guest_chat_threads")
      .select("*")
      .eq("token", token)
      .eq("store_id", storeId)
      .maybeSingle();
    if (error) {
      if (isInvalidUuidError(error)) return null;
      throw new AuthStoreError("DB_ERROR", error.message || "Failed to look up guest chat thread.");
    }
    if (!data) return null;
    const mapped = mapDbRowToGuestThread(data as Record<string, unknown>);
    if (!mapped) return null;
    try {
      const a = Buffer.from(mapped.token);
      const b = Buffer.from(token);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    } catch {
      return null;
    }
    return mapped;
  }

  const threads = loadGuestThreadsFile();
  return (
    threads.find((t) => {
      if (t.store_id !== storeId || t.exp <= Date.now()) return false;
      try {
        const a = Buffer.from(t.token);
        const b = Buffer.from(token);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
      } catch {
        return false;
      }
    }) || null
  );
}

export async function createGuestChatThread(
  storeId: string,
  phone: string
): Promise<GuestChatSessionPayload> {
  const cleanStoreId = storeId.trim();
  const cleanPhone = normalizeBDPhoneServer(phone);
  const exp = Date.now() + SESSION_TTL_MS;
  const token = crypto.randomBytes(24).toString("hex");
  const nowIso = new Date().toISOString();
  const expIso = new Date(exp).toISOString();

  const supabase = getAuthSupabase();
  if (supabase) {
    const { error } = await supabase.from("guest_chat_threads").insert([
      {
        token,
        store_id: cleanStoreId,
        phone: cleanPhone,
        message_ids: [],
        created_at: nowIso,
        expires_at: expIso,
      },
    ]);
    if (error) {
      if (isInvalidUuidError(error)) {
        throw new AuthStoreError("INVALID_INPUT", "Invalid store identifier.");
      }
      throw new AuthStoreError("DB_ERROR", error.message || "Failed to create guest chat thread.");
    }
    // Opportunistic non-blocking cleanup of expired threads
    void Promise.resolve(
      supabase.from("guest_chat_threads").delete().lte("expires_at", nowIso)
    ).catch(() => {});

    return { token, store_id: cleanStoreId, phone: cleanPhone, exp };
  }

  const threads = loadGuestThreadsFile();
  const record: GuestChatThreadRecord = {
    token,
    store_id: cleanStoreId,
    phone: cleanPhone,
    messageIds: [],
    created_at: nowIso,
    exp,
  };
  threads.push(record);
  saveGuestThreadsFile(threads);
  return { token, store_id: cleanStoreId, phone: cleanPhone, exp };
}

export async function recordGuestThreadMessageId(
  token: string,
  storeId: string,
  messageId: string
): Promise<void> {
  const cleanId = messageId.trim();
  const cleanStoreId = storeId.trim();
  if (!token || token.length < 32 || !cleanStoreId || !cleanId) return;

  const supabase = getAuthSupabase();
  if (supabase) {
    const { error } = await supabase.rpc("append_guest_chat_message_id", {
      p_token: token,
      p_store_id: cleanStoreId,
      p_message_id: cleanId,
      p_max_ids: MAX_MESSAGES_PER_GUEST_THREAD,
    });
    if (error) {
      console.error("Failed to append guest chat message ID:", error.message);
    }
    return;
  }

  const target = await findGuestThread(token, cleanStoreId);
  if (!target) return;
  if (!target.messageIds.includes(cleanId)) {
    target.messageIds.push(cleanId);
    if (target.messageIds.length > MAX_MESSAGES_PER_GUEST_THREAD) {
      target.messageIds = target.messageIds.slice(
        target.messageIds.length - MAX_MESSAGES_PER_GUEST_THREAD
      );
    }
    saveGuestThreadsFile(loadGuestThreadsFile());
  }
}

export async function getGuestThreadMessageIds(
  token: string,
  storeId: string
): Promise<Set<string>> {
  const thread = await findGuestThread(token, storeId);
  return new Set(thread ? thread.messageIds : []);
}

export function getGuestCustomerId(token: string): string {
  const hash = crypto
    .createHash("sha256")
    .update(`mastar-guest-chat:${token}`)
    .digest("hex")
    .slice(0, 24);
  return `guest:${hash}`;
}

export async function setGuestChatCookie(
  req: express.Request,
  res: express.Response,
  storeId: string,
  phone: string,
  existingToken?: string
): Promise<GuestChatSessionPayload> {
  const cleanStoreId = storeId.trim();
  const cleanPhone = normalizeBDPhoneServer(phone);
  const existing = existingToken ? await findGuestThread(existingToken, cleanStoreId) : null;
  const payload: GuestChatSessionPayload =
    existing && phonesMatchServer(existing.phone, cleanPhone)
      ? {
          token: existing.token,
          store_id: existing.store_id,
          phone: existing.phone,
          exp: existing.exp,
        }
      : await createGuestChatThread(cleanStoreId, cleanPhone);

  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = signToken(payloadB64);
  const signedToken = `${payloadB64}.${sig}`;
  const parts = [
    `${GUEST_CHAT_COOKIE_NAME}=${encodeURIComponent(signedToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
  return payload;
}

export async function getGuestChatSession(
  req: express.Request
): Promise<GuestChatSessionPayload | null> {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[GUEST_CHAT_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== "string") return null;
  const parts = rawToken.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;
  const expectedSig = signToken(payloadB64);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(base64UrlDecode(payloadB64)) as GuestChatSessionPayload;
    if (
      !payload ||
      typeof payload.token !== "string" ||
      payload.token.length < 32 ||
      typeof payload.store_id !== "string" ||
      typeof payload.phone !== "string" ||
      payload.phone.length < 10
    ) {
      return null;
    }
    if (typeof payload.exp !== "number" || Date.now() > payload.exp) return null;
    // Verify opaque thread token exists and is still valid in backing store
    const thread = await findGuestThread(payload.token, payload.store_id);
    if (!thread) return null;
    return {
      token: thread.token,
      store_id: thread.store_id,
      phone: thread.phone,
      exp: thread.exp,
    };
  } catch (err) {
    if (err instanceof AuthStoreError) {
      console.error("[MASTAR serverAuth] Failed to verify guest chat session:", err.message);
    }
    return null;
  }
}

export function clearGuestChatCookie(
  req: express.Request,
  res: express.Response
): void {
  const parts = [
    `${GUEST_CHAT_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  const existing = res.getHeader("Set-Cookie");
  const nextVal = parts.join("; ");
  if (Array.isArray(existing)) {
    res.setHeader("Set-Cookie", [...existing, nextVal]);
  } else if (typeof existing === "string" && existing) {
    res.setHeader("Set-Cookie", [existing, nextVal]);
  } else {
    res.setHeader("Set-Cookie", nextVal);
  }
}
