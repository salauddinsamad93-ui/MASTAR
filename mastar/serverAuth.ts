import crypto from "crypto";
import fs from "fs";
import path from "path";
import type express from "express";

export const SESSION_COOKIE_NAME = "mastar_session";
export const GUEST_CHAT_COOKIE_NAME = "mastar_guest_chat";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SCRYPT_KEYLEN = 64;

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

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), ".data");
const AUTH_STORE_FILE = path.join(DATA_DIR, "customer_auth.json");
const SECRET_FILE = path.join(DATA_DIR, "session_secret");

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

export function findCustomerAuthById(storeId: string, id: string): StoredCustomerAuth | null {
  const records = loadAuthRecords();
  return (
    records.find((r) => r.store_id === storeId && r.id === id) || null
  );
}

export function findCustomerAuthByIdentifier(
  storeId: string,
  identifier: string
): StoredCustomerAuth | null {
  const records = loadAuthRecords();
  const cleanId = identifier.trim().toLowerCase();
  const cleanPhone = normalizeBDPhoneServer(identifier);
  return (
    records.find((r) => {
      if (r.store_id !== storeId) return false;
      if (r.email.toLowerCase() === cleanId) return true;
      if (cleanPhone.length >= 10 && phonesMatchServer(r.mobile, cleanPhone)) return true;
      return false;
    }) || null
  );
}

export function hasDuplicateCustomerAuth(
  storeId: string,
  mobile: string,
  email: string,
  excludeUserId?: string
): boolean {
  const records = loadAuthRecords();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = normalizeBDPhoneServer(mobile);
  return records.some((r) => {
    if (r.store_id !== storeId) return false;
    if (excludeUserId && r.id === excludeUserId) return false;
    // Ignore any placeholder guest records without a real password digest
    if (!r.passwordDigest || !r.passwordSalt || r.id.startsWith("lp-")) return false;
    if (cleanEmail && r.email.toLowerCase() === cleanEmail) return true;
    if (cleanPhone.length >= 10 && phonesMatchServer(r.mobile, cleanPhone)) return true;
    return false;
  });
}

export function createCustomerAuth(input: {
  store_id: string;
  fullName: string;
  mobile: string;
  email: string;
  password: string;
  address: CustomerAddressRecord;
}): StoredCustomerAuth {
  const records = loadAuthRecords();
  const { salt, digest } = hashPassword(input.password);
  const now = new Date().toISOString();
  const record: StoredCustomerAuth = {
    id: `cust_${crypto.randomBytes(8).toString("hex")}`,
    store_id: input.store_id.trim(),
    fullName: input.fullName.trim(),
    mobile: normalizeBDPhoneServer(input.mobile),
    email: input.email.trim().toLowerCase(),
    passwordSalt: salt,
    passwordDigest: digest,
    address: {
      division: input.address.division.trim(),
      district: input.address.district.trim(),
      upazila: input.address.upazila.trim(),
      exactAddress: input.address.exactAddress.trim(),
    },
    created_at: now,
    updated_at: now,
  };
  records.push(record);
  saveAuthRecords(records);
  return record;
}

export function updateCustomerAuth(
  storeId: string,
  id: string,
  patch: Partial<Pick<StoredCustomerAuth, "fullName" | "mobile" | "email" | "address" | "avatarUrl">>
): StoredCustomerAuth | null {
  const records = loadAuthRecords();
  const idx = records.findIndex((r) => r.store_id === storeId && r.id === id);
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

export function updateCustomerPassword(
  storeId: string,
  id: string,
  currentPassword: string,
  newPassword: string
): { ok: boolean; error?: string } {
  const records = loadAuthRecords();
  const idx = records.findIndex((r) => r.store_id === storeId && r.id === id);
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

export function deleteCustomerAuthByPhone(storeId: string, phone: string): boolean {
  const records = loadAuthRecords();
  const next = records.filter(
    (r) => !(r.store_id === storeId && phonesMatchServer(r.mobile, phone))
  );
  if (next.length === records.length) return false;
  saveAuthRecords(next);
  return true;
}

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

export interface GuestChatSessionPayload {
  token: string;
  store_id: string;
  phone: string;
  exp: number;
}

interface GuestChatThreadRecord {
  token: string;
  store_id: string;
  phone: string;
  messageIds: string[];
  created_at: string;
  exp: number;
}

const GUEST_THREADS_FILE = path.join(DATA_DIR, "guest_chat_threads.json");
const MAX_GUEST_THREADS = 2000;
const MAX_MESSAGES_PER_GUEST_THREAD = 500;
let inMemoryGuestThreads: GuestChatThreadRecord[] | null = null;

function loadGuestThreads(): GuestChatThreadRecord[] {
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

function saveGuestThreads(threads: GuestChatThreadRecord[]): void {
  const now = Date.now();
  let active = threads.filter((t) => typeof t.exp === "number" && t.exp > now);
  if (active.length > MAX_GUEST_THREADS) {
    // Keep the most recently created/expiring threads within cap
    active = active.slice(active.length - MAX_GUEST_THREADS);
  }
  inMemoryGuestThreads = active;
  try {
    atomicWriteJson(GUEST_THREADS_FILE, active);
  } catch (err) {
    console.error("Failed to persist guest chat threads:", err);
  }
}

function findGuestThread(token: string, storeId: string): GuestChatThreadRecord | null {
  if (!token || token.length < 32 || !storeId) return null;
  const threads = loadGuestThreads();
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

export function createGuestChatThread(
  storeId: string,
  phone: string
): GuestChatSessionPayload {
  const threads = loadGuestThreads();
  const cleanStoreId = storeId.trim();
  const cleanPhone = normalizeBDPhoneServer(phone);
  const exp = Date.now() + SESSION_TTL_MS;
  const token = crypto.randomBytes(24).toString("hex");
  const record: GuestChatThreadRecord = {
    token,
    store_id: cleanStoreId,
    phone: cleanPhone,
    messageIds: [],
    created_at: new Date().toISOString(),
    exp,
  };
  threads.push(record);
  saveGuestThreads(threads);
  return { token, store_id: cleanStoreId, phone: cleanPhone, exp };
}

export function recordGuestThreadMessageId(
  token: string,
  storeId: string,
  messageId: string
): void {
  const cleanId = messageId.trim();
  if (!cleanId) return;
  const target = findGuestThread(token, storeId);
  if (!target) return;
  if (!target.messageIds.includes(cleanId)) {
    target.messageIds.push(cleanId);
    if (target.messageIds.length > MAX_MESSAGES_PER_GUEST_THREAD) {
      target.messageIds = target.messageIds.slice(
        target.messageIds.length - MAX_MESSAGES_PER_GUEST_THREAD
      );
    }
    saveGuestThreads(loadGuestThreads());
  }
}

export function getGuestThreadMessageIds(token: string, storeId: string): Set<string> {
  const thread = findGuestThread(token, storeId);
  return new Set(thread ? thread.messageIds : []);
}

export function setGuestChatCookie(
  req: express.Request,
  res: express.Response,
  storeId: string,
  phone: string,
  existingToken?: string
): GuestChatSessionPayload {
  const cleanStoreId = storeId.trim();
  const cleanPhone = normalizeBDPhoneServer(phone);
  const existing = existingToken ? findGuestThread(existingToken, cleanStoreId) : null;
  const payload: GuestChatSessionPayload =
    existing && phonesMatchServer(existing.phone, cleanPhone)
      ? {
          token: existing.token,
          store_id: existing.store_id,
          phone: existing.phone,
          exp: existing.exp,
        }
      : createGuestChatThread(cleanStoreId, cleanPhone);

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

export function getGuestChatSession(
  req: express.Request
): GuestChatSessionPayload | null {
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
    // Verify opaque thread token exists and is still valid on the server
    const thread = findGuestThread(payload.token, payload.store_id);
    if (!thread) return null;
    return {
      token: thread.token,
      store_id: thread.store_id,
      phone: thread.phone,
      exp: thread.exp,
    };
  } catch {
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
