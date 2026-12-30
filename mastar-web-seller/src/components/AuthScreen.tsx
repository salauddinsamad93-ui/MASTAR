import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Globe, Lock, Mail, Moon, Store, Sun } from 'lucide-react';
import { COPY } from '../lib/i18n';
import { formatSupabaseError, supabase } from '../lib/supabase';
import { Language } from '../types/mastar';
import mastarSellerStudioImg from '../assets/images/mastar_seller_studio_1796274737846.jpg';
import { MastarTermsModal } from './MastarTermsModal';

type AuthError =
  | 'emailRequired'
  | 'emailInvalid'
  | 'passwordMismatch'
  | 'passwordTooShort'
  | 'termsRequired'
  | { raw: string };

interface AuthScreenProps {
  lang: Language;
  onToggleLang: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

export function AuthScreen({ lang, onToggleLang, isDark = false, onToggleTheme }: AuthScreenProps) {
  const t = COPY[lang];
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<AuthError | null>(null);
  const [successKey, setSuccessKey] = useState<'signupSuccess' | null>(null);

  const errorMsg = (() => {
    if (!errorKey) return null;
    if (errorKey === 'emailRequired') {
      return lang === 'bn'
        ? 'অনুগ্রহ করে আপনার ইমেইল অ্যাড্রেস লিখুন।'
        : 'Please enter your email address.';
    }
    if (errorKey === 'emailInvalid') {
      return lang === 'bn'
        ? 'অনুগ্রহ করে একটি সঠিক ইমেইল অ্যাড্রেস লিখুন (যেমন: seller@yourshop.com)।'
        : 'Please enter a valid email address (e.g., seller@yourshop.com).';
    }
    if (errorKey === 'passwordTooShort') return t.auth.passwordTooShort;
    if (errorKey === 'passwordMismatch') return t.auth.passwordMismatch;
    if (errorKey === 'termsRequired') {
      return lang === 'bn'
        ? 'অ্যাকাউন্ট তৈরি করতে অবশ্যই MASTAR WEB SELLER শর্তাবলী ও নীতিমালায় সম্মত হতে হবে।'
        : 'Please agree to the MASTAR WEB SELLER Terms & Conditions, Prohibited Items Policy & Privacy Policy to create an account.';
    }
    return errorKey.raw;
  })();

  const successMsg = successKey === 'signupSuccess' ? t.auth.signupSuccess : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
    setSuccessKey(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorKey('emailRequired');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorKey('emailInvalid');
      return;
    }

    if (password.length < 6) {
      setErrorKey('passwordTooShort');
      return;
    }

    if (mode === 'signup' && password !== confirmPassword) {
      setErrorKey('passwordMismatch');
      return;
    }

    if (mode === 'signup' && !agreedToTerms) {
      setErrorKey('termsRequired');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        if (!data.session) {
          setSuccessKey('signupSuccess');
        }
      }
    } catch (err) {
      setErrorKey({ raw: formatSupabaseError(err, lang) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 grid grid-cols-1 lg:grid-cols-12 items-stretch dark:bg-slate-950">
      {/* Left: Editorial Commerce Studio Panel (Desktop) */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-slate-900">
        <img
          src={mastarSellerStudioImg}
          alt={
            lang === 'bn'
              ? 'MASTAR আধুনিক বাংলাদেশি ই-কমার্স মার্চেন্ট ওয়ার্কস্পেস'
              : 'MASTAR modern Bangladeshi e-commerce merchant workspace'
          }
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/25" />

        <div className="relative z-10 flex flex-col justify-between p-12 w-full text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center">
              <Store className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">MASTAR</span>
          </div>

          <div className="max-w-lg space-y-4">
            <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight tracking-tight">
              {t.auth.heading}
            </h1>
            <p className="text-slate-200 text-base leading-relaxed">
              {t.auth.subheading}
            </p>
            <div className="pt-4 border-t border-white/15 flex items-center gap-3 text-xs text-slate-300">
              <span>{lang === 'bn' ? 'অটো WebP ইমেজ অপ্টিমাইজেশন' : 'Auto WebP Compression'}</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'bn' ? 'বিকাশ ও নগদ লক ভ্যালিডেশন' : 'bKash & Nagad Validation'}</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'bn' ? '৭ দিন ফ্রি স্টার্টার ট্রায়াল' : '7-Day Free Trial'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Clean Seller Authentication Form */}
      <div
        className={`lg:col-span-6 flex flex-col justify-between bg-white dark:bg-slate-900 ${
          mode === 'signup' ? 'p-5 sm:p-8 lg:px-14 lg:py-8' : 'p-6 sm:p-10 lg:p-14'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-teal-700 flex items-center justify-center">
              <Store className="w-4 h-4 text-white" />
            </div>
            <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">MASTAR</span>
          </div>
          <div className="hidden lg:block text-sm text-slate-500 dark:text-slate-400">
            {t.sellerPanel}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  lang === 'bn'
                    ? isDark
                      ? 'লাইট মোড চালু করুন'
                      : 'ডার্ক মোড চালু করুন'
                    : isDark
                      ? 'Switch to light mode'
                      : 'Switch to dark mode'
                }
                title={
                  lang === 'bn'
                    ? isDark
                      ? 'লাইট মোড'
                      : 'ডার্ক মোড'
                    : isDark
                      ? 'Light mode'
                      : 'Dark mode'
                }
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors shrink-0 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 stroke-[2.2]" />}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'বাংলা' : 'English'}</span>
            </button>
          </div>
        </div>

        <div
          className={`w-full max-w-md mx-auto ${
            mode === 'signup' ? 'my-4 sm:my-5 space-y-4' : 'my-8 space-y-6'
          }`}
        >
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight dark:text-slate-100">
              {mode === 'login' ? t.auth.loginTab : t.auth.signupTab}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'MASTAR WEB SELLER প্যানেলে প্রবেশ করুন'
                : 'Access your white-label MASTAR WEB SELLER workspace'}
            </p>
          </div>

          {/* Mode Segmented Control */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorKey(null);
                setSuccessKey(null);
              }}
              className={`min-h-[40px] text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {t.auth.loginTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorKey(null);
                setSuccessKey(null);
              }}
              className={`min-h-[40px] text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {t.auth.signupTab}
            </button>
          </div>


          {errorMsg && (
            <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2.5 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-start gap-2.5 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className={mode === 'signup' ? 'space-y-3' : 'space-y-4'}>
            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.auth.email}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seller@yourshop.com"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.auth.password}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    lang === 'bn'
                      ? showPassword
                        ? 'পাসওয়ার্ড লুকান'
                        : 'পাসওয়ার্ড দেখুন'
                      : showPassword
                        ? 'Hide password'
                        : 'Show password'
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.auth.confirmPassword}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={
                      lang === 'bn'
                        ? showConfirmPassword
                          ? 'নিশ্চিত পাসওয়ার্ড লুকান'
                          : 'নিশ্চিত পাসওয়ার্ড দেখুন'
                        : showConfirmPassword
                          ? 'Hide confirm password'
                          : 'Show confirm password'
                    }
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950 flex items-start gap-2.5">
                <input
                  id="auth-agree-terms"
                  type="checkbox"
                  checked={agreedToTerms}
                  onChange={(e) => {
                    setAgreedToTerms(e.target.checked);
                    if (e.target.checked && errorKey === 'termsRequired') setErrorKey(null);
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0 cursor-pointer dark:border-slate-600 dark:text-teal-400"
                />
                <div className="text-xs text-slate-700 leading-relaxed dark:text-slate-300">
                  <label htmlFor="auth-agree-terms" className="cursor-pointer select-none">
                    {lang === 'bn'
                      ? 'আমি MASTAR WEB SELLER শর্তাবলী ও নীতিমালায় সম্মত হচ্ছি।'
                      : 'I agree to the MASTAR WEB SELLER Terms, Prohibited Items & Privacy Policy.'}
                  </label>{' '}
                  <button
                    type="button"
                    onClick={() => setTermsOpen(true)}
                    className="font-semibold text-teal-700 hover:text-teal-900 underline cursor-pointer dark:text-teal-400 dark:hover:text-teal-300"
                  >
                    {lang === 'bn' ? 'শর্তাবলী পড়ুন' : 'Read terms'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (mode === 'signup' && !agreedToTerms)}
              className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? lang === 'bn'
                  ? 'অপেক্ষা করুন...'
                  : 'Please wait...'
                : mode === 'login'
                  ? t.auth.loginBtn
                  : t.auth.signupBtn}
            </button>
          </form>
        </div>

        <div className="text-center text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
          <span>
            {lang === 'bn'
              ? `© ${new Intl.NumberFormat('bn-BD', { useGrouping: false }).format(new Date().getFullYear())} MASTAR কমার্স বাংলাদেশ`
              : `© ${new Date().getFullYear()} MASTAR Commerce Bangladesh`}
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <button
            type="button"
            onClick={() => setTermsOpen(true)}
            className="text-slate-500 hover:text-teal-700 underline cursor-pointer dark:text-slate-400 dark:hover:text-teal-300"
          >
            {lang === 'bn' ? 'MASTAR WEB SELLER শর্তাবলী ও নীতিমালা' : 'MASTAR Platform Terms'}
          </button>
        </div>
      </div>

      <MastarTermsModal
        open={termsOpen}
        lang={lang}
        onClose={() => setTermsOpen(false)}
        onAccept={
          mode === 'signup'
            ? () => {
                setAgreedToTerms(true);
                if (errorKey === 'termsRequired') setErrorKey(null);
                setTermsOpen(false);
              }
            : undefined
        }
      />
    </div>
  );
}
