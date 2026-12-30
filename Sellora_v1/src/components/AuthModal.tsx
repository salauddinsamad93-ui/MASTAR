import React, { useState, useEffect } from "react";
import { X, AlertCircle, Lock, Loader2 } from "lucide-react";
import { BD_DIVISIONS, BD_LOCATIONS } from "../data/bdLocations";
import { CustomerUser, StoreInfo } from "../types/store";
import type { AppLanguage } from "../utils/i18n";
import {
  normalizeBDPhone,
  validateBDPhone,
  validateEmail,
} from "../utils/formatters";
import SearchableSelect from "./SearchableSelect";

interface AuthModalProps {
  store: StoreInfo;
  isOpen: boolean;
  initialTab: "login" | "register";
  language?: AppLanguage;
  checkoutRequiredNotice?: boolean;
  existingUsers?: CustomerUser[];
  onClose: () => void;
  onLoginSuccess: (user: CustomerUser) => void;
  onRegisterSuccess: (newUser: CustomerUser) => void;
}

const COPY = {
  en: {
    signInTitle: "Sign In to Your Account",
    registerTitle: "Create Customer Account",
    signInSub: "Use your saved Bangladesh address for 1-click checkout",
    registerSub: "Register once with your address for faster future orders",
    checkoutNotice:
      "Please sign in or register to complete your order. Your cart items are saved.",
    signInTab: "Sign In",
    registerTab: "Register",
    loginIdLabel: "Mobile Number or Email Address",
    loginIdPlaceholder: "017XXXXXXXX or name@example.com",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter your password",
    signInBtn: "Sign In & Continue",
    signingInBtn: "Signing in...",
    newTo: "New to",
    createAccountLink: "Create an account",
    fullNameLabel: "Full Name *",
    fullNamePlaceholder: "e.g. Tanvir Ahmed",
    mobileLabel: "Mobile Number (11-Digit BD) *",
    emailLabel: "Email Address *",
    regPasswordLabel: "Password *",
    regPasswordPlaceholder: "Minimum 6 characters",
    locationHeading: "Delivery Location (All 8 Divisions · 64 Districts · 495 Upazilas)",
    divisionLabel: "Division (বিভাগ) *",
    districtLabel: "District (জেলা) *",
    upazilaLabel: "Upazila (উপজেলা) *",
    searchDivision: "Search division...",
    searchDistrict: "Search district...",
    searchUpazila: "Search upazila...",
    exactAddrLabel: "Exact Delivery Address (House, Road, Area / Landmark) *",
    exactAddrPlaceholder: "House 14, Road 7, Block C, Near Central Mosque",
    registerBtn: "Create Account & Save Address",
    registeringBtn: "Creating account...",
    errLoginMissing: "Please enter your mobile number or email and password.",
    errName: "Please enter your full name.",
    errPhone:
      "Enter a valid 11-digit Bangladesh mobile number starting with 01 (e.g. 01712345678).",
    errEmail: "Please enter a valid email address.",
    errPassword: "Password must be at least 6 characters long.",
    errLocation: "Please select your Division, District, and Upazila.",
    errAddress:
      "Please enter your exact delivery address (House, Road, Area / Landmark).",
    errNetwork: "Network error. Please try again.",
    closeLabel: "Close modal",
  },
  bn: {
    signInTitle: "আপনার অ্যাকাউন্টে সাইন ইন করুন",
    registerTitle: "কাস্টমার অ্যাকাউন্ট তৈরি করুন",
    signInSub: "দ্রুত চেকআউটের জন্য আপনার সংরক্ষিত ঠিকানা ব্যবহার করুন",
    registerSub: "ভবিষ্যতের অর্ডারের জন্য একবার ঠিকানা সংরক্ষণ করুন",
    checkoutNotice:
      "অর্ডার সম্পন্ন করতে অনুগ্রহ করে সাইন ইন বা রেজিস্টার করুন। আপনার কার্টের পণ্যগুলো সংরক্ষিত আছে।",
    signInTab: "সাইন ইন",
    registerTab: "রেজিস্টার",
    loginIdLabel: "মোবাইল নম্বর বা ইমেইল",
    loginIdPlaceholder: "017XXXXXXXX অথবা name@example.com",
    passwordLabel: "পাসওয়ার্ড",
    passwordPlaceholder: "আপনার পাসওয়ার্ড লিখুন",
    signInBtn: "সাইন ইন করে এগিয়ে যান",
    signingInBtn: "সাইন ইন হচ্ছে...",
    newTo: "নতুন ব্যবহারকারী?",
    createAccountLink: "অ্যাকাউন্ট তৈরি করুন",
    fullNameLabel: "পূর্ণ নাম *",
    fullNamePlaceholder: "যেমন: তানভীর আহমেদ",
    mobileLabel: "মোবাইল নম্বর (১১ ডিজিট) *",
    emailLabel: "ইমেইল ঠিকানা *",
    regPasswordLabel: "পাসওয়ার্ড *",
    regPasswordPlaceholder: "কমপক্ষে ৬ অক্ষর",
    locationHeading: "ডেলিভারি ঠিকানা (৮ বিভাগ · ৬৪ জেলা · ৪৯৫ উপজেলা)",
    divisionLabel: "বিভাগ *",
    districtLabel: "জেলা *",
    upazilaLabel: "উপজেলা *",
    searchDivision: "বিভাগ খুঁজুন...",
    searchDistrict: "জেলা খুঁজুন...",
    searchUpazila: "উপজেলা খুঁজুন...",
    exactAddrLabel: "বিস্তারিত ডেলিভারি ঠিকানা (বাসা, রোড, এলাকা) *",
    exactAddrPlaceholder: "বাসা ১৪, রোড ৭, ব্লক সি, মসজিদের পাশে",
    registerBtn: "অ্যাকাউন্ট তৈরি ও ঠিকানা সংরক্ষণ করুন",
    registeringBtn: "অ্যাকাউন্ট তৈরি হচ্ছে...",
    errLoginMissing: "অনুগ্রহ করে মোবাইল নম্বর বা ইমেইল এবং পাসওয়ার্ড দিন।",
    errName: "অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।",
    errPhone: "০১ দিয়ে শুরু হওয়া সঠিক ১১-ডিজিট বাংলাদেশি মোবাইল নম্বর দিন (যেমন 01712345678)।",
    errEmail: "অনুগ্রহ করে সঠিক ইমেইল ঠিকানা দিন।",
    errPassword: "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।",
    errLocation: "অনুগ্রহ করে বিভাগ, জেলা এবং উপজেলা নির্বাচন করুন।",
    errAddress: "অনুগ্রহ করে বিস্তারিত ডেলিভারি ঠিকানা লিখুন।",
    errNetwork: "নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।",
    closeLabel: "বন্ধ করুন",
  },
} as const;

export default function AuthModal({
  store,
  isOpen,
  initialTab,
  language = "en",
  checkoutRequiredNotice,
  onClose,
  onLoginSuccess,
  onRegisterSuccess,
}: AuthModalProps) {
  const t = COPY[language === "bn" ? "bn" : "en"];
  const [tab, setTab] = useState<"login" | "register">(initialTab);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Login form state
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Registration form state
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [division, setDivision] = useState("");
  const [district, setDistrict] = useState("");
  const [upazila, setUpazila] = useState("");
  const [exactAddress, setExactAddress] = useState("");

  // Reset form state whenever modal opens or closes
  useEffect(() => {
    setTab(initialTab);
    setError("");
    setSubmitting(false);
    if (!isOpen) {
      setLoginIdentifier("");
      setLoginPassword("");
      setFullName("");
      setMobile("");
      setEmail("");
      setPassword("");
      setDivision("");
      setDistrict("");
      setUpazila("");
      setExactAddress("");
    }
  }, [initialTab, isOpen]);

  // Body scroll lock + Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const districtsForDivision = Object.keys(BD_LOCATIONS[division] || {});
  const upazilasForDistrict =
    (BD_LOCATIONS[division] && BD_LOCATIONS[division][district]) || [];

  const handleDivisionChange = (nextDiv: string) => {
    setDivision(nextDiv);
    const nextDistricts = Object.keys(BD_LOCATIONS[nextDiv] || {});
    const firstDist = nextDistricts[0] || "";
    setDistrict(firstDist);
    const nextUpazilas =
      (BD_LOCATIONS[nextDiv] && BD_LOCATIONS[nextDiv][firstDist]) || [];
    setUpazila(nextUpazilas[0] || "");
  };

  const handleDistrictChange = (nextDist: string) => {
    setDistrict(nextDist);
    const nextUpazilas =
      (BD_LOCATIONS[division] && BD_LOCATIONS[division][nextDist]) || [];
    setUpazila(nextUpazilas[0] || "");
  };

  const handleMobileInput = (raw: string) => {
    const normalized = normalizeBDPhone(raw);
    setMobile(normalized.slice(0, 11));
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const idClean = loginIdentifier.trim();

    if (!idClean || !loginPassword) {
      setError(t.errLoginMissing);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: store.id,
          identifier: idClean,
          password: loginPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        user?: CustomerUser;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.user) {
        setError(data.error || t.errNetwork);
        return;
      }
      onLoginSuccess({
        ...data.user,
        passwordHash: "",
      });
    } catch {
      setError(t.errNetwork);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (fullName.trim().length < 2) {
      setError(t.errName);
      return;
    }

    const cleanPhone = normalizeBDPhone(mobile);
    if (!validateBDPhone(cleanPhone)) {
      setError(t.errPhone);
      return;
    }

    if (!validateEmail(email)) {
      setError(t.errEmail);
      return;
    }

    if (password.length < 6) {
      setError(t.errPassword);
      return;
    }

    if (!division || !district || !upazila) {
      setError(t.errLocation);
      return;
    }

    if (exactAddress.trim().length < 5) {
      setError(t.errAddress);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: store.id,
          fullName: fullName.trim(),
          mobile: cleanPhone,
          email: email.trim().toLowerCase(),
          password,
          address: {
            division,
            district,
            upazila,
            exactAddress: exactAddress.trim(),
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        user?: CustomerUser;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.user) {
        setError(data.error || t.errNetwork);
        return;
      }
      onRegisterSuccess({
        ...data.user,
        passwordHash: "",
      });
    } catch {
      setError(t.errNetwork);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tab === "login" ? t.signInTitle : t.registerTitle}
    >
      <div
        className="fixed inset-0 bg-zinc-950/60 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg bg-white dark:bg-[#171b22] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 max-h-[92vh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 sticky top-0 bg-white dark:bg-[#171b22] z-20">
          <div>
            <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-100">
              {tab === "login" ? t.signInTitle : t.registerTitle}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {tab === "login" ? t.signInSub : t.registerSub}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="w-9 h-9 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 pb-8 space-y-5">
          {checkoutRequiredNotice && (
            <div className="p-3 rounded-lg bg-brand/10 border border-brand/25 flex items-start gap-2.5 text-xs sm:text-sm text-zinc-800 dark:text-zinc-200">
              <Lock className="w-4 h-4 text-brand shrink-0 mt-0.5" />
              <span>{t.checkoutNotice}</span>
            </div>
          )}

          {/* Segmented Tab Switcher */}
          <div className="grid grid-cols-2 p-1 bg-[#f5f5f5] dark:bg-zinc-900 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setError("");
              }}
              className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                tab === "login"
                  ? "bg-white dark:bg-zinc-800 text-brand shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              {t.signInTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setError("");
              }}
              className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                tab === "register"
                  ? "bg-white dark:bg-zinc-800 text-brand shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              {t.registerTab}
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs font-medium text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {tab === "login" ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-id"
                  className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
                >
                  {t.loginIdLabel}
                </label>
                <input
                  id="login-id"
                  type="text"
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder={t.loginIdPlaceholder}
                  className="w-full h-11 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-pw"
                  className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
                >
                  {t.passwordLabel}
                </label>
                <input
                  id="login-pw"
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={t.passwordPlaceholder}
                  className="w-full h-11 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-brand-fg font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? t.signingInBtn : t.signInBtn}
              </button>

              <p className="text-center text-xs text-zinc-500 dark:text-zinc-400 pt-1">
                {language === "bn" ? t.newTo : `${t.newTo} ${store.name}?`}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("register");
                    setError("");
                  }}
                  className="font-semibold text-brand hover:underline"
                >
                  {t.createAccountLink}
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="reg-name"
                    className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
                  >
                    {t.fullNameLabel}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.fullNamePlaceholder}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:border-brand outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reg-mobile"
                    className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
                  >
                    {t.mobileLabel}
                  </label>
                  <input
                    id="reg-mobile"
                    type="tel"
                    inputMode="tel"
                    maxLength={14}
                    value={mobile}
                    onChange={(e) => handleMobileInput(e.target.value)}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData("text");
                      if (pasted) {
                        e.preventDefault();
                        handleMobileInput(pasted);
                      }
                    }}
                    placeholder="01712345678"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 font-mono focus:border-brand outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="reg-email"
                    className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
                  >
                    {t.emailLabel}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:border-brand outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reg-password"
                    className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
                  >
                    {t.regPasswordLabel}
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.regPasswordPlaceholder}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:border-brand outline-none"
                    required
                  />
                </div>
              </div>

              {/* Searchable Cascading Bangladesh Location Dropdowns */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-3 min-w-0">
                <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                  {t.locationHeading}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <SearchableSelect
                    id="reg-division"
                    label={t.divisionLabel}
                    value={division}
                    options={BD_DIVISIONS}
                    searchPlaceholder={t.searchDivision}
                    onChange={handleDivisionChange}
                  />

                  <SearchableSelect
                    id="reg-district"
                    label={t.districtLabel}
                    value={district}
                    options={districtsForDivision}
                    searchPlaceholder={t.searchDistrict}
                    onChange={handleDistrictChange}
                  />

                  <SearchableSelect
                    id="reg-upazila"
                    label={t.upazilaLabel}
                    value={upazila}
                    options={upazilasForDistrict}
                    searchPlaceholder={t.searchUpazila}
                    onChange={setUpazila}
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reg-address"
                    className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
                  >
                    {t.exactAddrLabel}
                  </label>
                  <textarea
                    id="reg-address"
                    rows={2}
                    value={exactAddress}
                    onChange={(e) => setExactAddress(e.target.value)}
                    placeholder={t.exactAddrPlaceholder}
                    className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:border-brand outline-none resize-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-brand-fg font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? t.registeringBtn : t.registerBtn}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
