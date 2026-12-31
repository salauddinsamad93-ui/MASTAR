import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Store,
  Sun,
  Truck,
  Zap,
} from 'lucide-react';
import { COPY } from '../lib/i18n';
import { navigate } from '../lib/router';
import { formatSupabaseError, supabase } from '../lib/supabase';
import { Language } from '../types/mastar';
import { MastarTermsModal } from './MastarTermsModal';

export type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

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
  initialMode?: AuthMode;
  onResetComplete?: () => void;
}

export function AuthScreen({
  lang,
  onToggleLang,
  isDark = false,
  onToggleTheme,
  initialMode = 'login',
  onResetComplete,
}: AuthScreenProps) {
  const isBn = lang === 'bn';
  const t = COPY[lang];
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<AuthError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorKey(null);
    setSuccessMsg(null);
  }, [initialMode]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorKey(null);
    setSuccessMsg(null);
    const routeMap: Record<AuthMode, string> = {
      login: '/login',
      signup: '/signup',
      forgot: '/forgot-password',
      reset: '/reset-password',
    };
    navigate(routeMap[next], { replace: true });
  };

  const errorMsg = (() => {
    if (!errorKey) return null;
    if (errorKey === 'emailRequired') {
      return isBn ? 'অনুগ্রহ করে আপনার ইমেইল অ্যাড্রেস লিখুন।' : 'Please enter your email address.';
    }
    if (errorKey === 'emailInvalid') {
      return isBn
        ? 'অনুগ্রহ করে একটি সঠিক ইমেইল অ্যাড্রেস লিখুন (যেমন: seller@yourshop.com)।'
        : 'Please enter a valid email address (e.g., seller@yourshop.com).';
    }
    if (errorKey === 'passwordTooShort') return t.auth.passwordTooShort;
    if (errorKey === 'passwordMismatch') return t.auth.passwordMismatch;
    if (errorKey === 'termsRequired') {
      return isBn
        ? 'অ্যাকাউন্ট তৈরি করতে অবশ্যই MASTAR WEB SELLER শর্তাবলী ও নীতিমালায় সম্মত হতে হবে।'
        : 'Please agree to the MASTAR Terms of Service, Prohibited Items Policy & Privacy Policy to create an account.';
    }
    return errorKey.raw;
  })();

  const handleGoogleSignIn = async () => {
    setErrorKey(null);
    setSuccessMsg(null);
    setOauthBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) throw error;
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      const isDisabled = /provider is not enabled|unsupported provider/i.test(msg);
      setErrorKey({
        raw: isDisabled
          ? isBn
            ? 'Google লগইন এই মুহূর্তে সক্রিয় নেই। অনুগ্রহ করে ইমেইল ও পাসওয়ার্ড দিয়ে সাইন ইন করুন।'
            : 'Google sign-in is not enabled yet on this workspace. Please sign in with your email and password.'
          : msg,
      });
      setOauthBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
    setSuccessMsg(null);

    if (mode === 'forgot') {
      const cleanEmail = email.trim();
      if (!cleanEmail) {
        setErrorKey('emailRequired');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setErrorKey('emailInvalid');
        return;
      }
      setSubmitting(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSuccessMsg(
          isBn
            ? 'পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স ও স্প্যাম ফোল্ডার চেক করুন।'
            : 'Password reset link sent! Please check your email inbox (and spam folder) to set a new password.'
        );
      } catch (err) {
        setErrorKey({ raw: formatSupabaseError(err, lang) });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (password.length < 8) {
        setErrorKey('passwordTooShort');
        return;
      }
      if (password !== confirmPassword) {
        setErrorKey('passwordMismatch');
        return;
      }
      setSubmitting(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setSuccessMsg(
          isBn
            ? 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!'
            : 'Your password has been updated successfully!'
        );
        setPassword('');
        setConfirmPassword('');
        if (onResetComplete) {
          setTimeout(() => onResetComplete(), 900);
        }
      } catch (err) {
        setErrorKey({ raw: formatSupabaseError(err, lang) });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorKey('emailRequired');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorKey('emailInvalid');
      return;
    }

    if (password.length < 8) {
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
          setSuccessMsg(t.auth.signupSuccess);
        }
      }
    } catch (err) {
      setErrorKey({ raw: formatSupabaseError(err, lang) });
    } finally {
      setSubmitting(false);
    }
  };

  const benefits = [
    {
      icon: Zap,
      title: isBn ? '৫ মিনিটে লাইভ স্টোরফ্রন্ট' : 'Launch in under 5 minutes',
      desc: isBn
        ? 'দ্রুত মোবাইল-ফার্স্ট স্টোর, কাস্টম লোগো ও ব্র্যান্ড কালার।'
        : 'Fast mobile-first storefronts styled to match your brand.',
    },
    {
      icon: ShieldCheck,
      title: isBn ? 'COD, বিকাশ ও নগদ প্রস্তুত' : 'Verified bKash, Nagad & COD checkout',
      desc: isBn
        ? 'অগ্রিম পেমেন্ট TrxID যাচাই এবং ভুয়া অর্ডার ব্লকলিস্ট।'
        : 'Built-in TrxID verification and fraud-number protection.',
    },
    {
      icon: Truck,
      title: isBn ? 'অর্ডার ও কুরিয়ার অটোমেশন' : 'Streamlined order & courier ops',
      desc: isBn
        ? 'প্রিন্টেবল ইনভয়েস, ৮০মিমি POS রসিদ ও বাল্ক স্ট্যাটাস আপডেট।'
        : 'Printable invoices, 80mm POS receipts, and bulk actions.',
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left: Clean Architectural SaaS Brand Panel (no generic stock photo) */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-zinc-950 text-white p-12 flex-col justify-between">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(99,102,241,0.45), transparent 45%), radial-gradient(circle at 80% 80%, rgba(16,185,129,0.28), transparent 45%)',
          }}
        />
        <div className="relative z-10 flex items-center justify-between">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="inline-flex items-center gap-2.5 hover:opacity-90 transition-opacity"
          >
            <div className="w-8 h-8 rounded-lg bg-white text-zinc-950 flex items-center justify-center shadow-sm">
              <Store className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-semibold tracking-[-0.02em]">MASTAR</span>
          </a>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="text-xs text-zinc-300 hover:text-white inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isBn ? 'হোমপেজে ফিরুন' : 'Back to homepage'}</span>
          </a>
        </div>

        <div className="relative z-10 max-w-lg space-y-8">
          <div className="space-y-3">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold leading-tight tracking-[-0.03em]">
              {isBn
                ? 'বাংলাদেশের আধুনিক অনলাইন ব্র্যান্ডের জন্য একটি কমার্স প্ল্যাটফর্ম'
                : 'Built to turn your online shop into a reliable brand'}
            </h1>
            <p className="text-zinc-300 text-[15px] leading-relaxed">
              {isBn
                ? '৭ দিনের ফ্রি ট্রায়ালে আপনার স্টোর চালু করুন — কোনো কার্ডের প্রয়োজন নেই।'
                : 'Start your 7-day free trial and manage products, orders, and local payments in one calm workspace.'}
            </p>
          </div>

          <div className="space-y-3.5 pt-2">
            {benefits.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-4 rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-xs flex items-start gap-3.5"
                >
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[14px] font-semibold text-white">{item.title}</p>
                    <p className="text-[12.5px] text-zinc-400 mt-0.5">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-zinc-400 flex items-center gap-3">
          <span>mastarstore.com</span>
          <span>·</span>
          <span>{isBn ? 'এনক্রিপ্টেড ও নিরাপদ' : 'Encrypted & tenant-isolated'}</span>
        </div>
      </div>

      {/* Right: Clean Seller Authentication Form */}
      <div
        className={`lg:col-span-6 flex flex-col justify-between bg-surface ${
          mode === 'signup' ? 'p-5 sm:p-8 lg:px-14 lg:py-8' : 'p-6 sm:p-10 lg:p-14'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 lg:hidden">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="flex items-center gap-2"
            >
              <div className="w-7 h-7 rounded-lg bg-cta-bg text-cta-fg flex items-center justify-center">
                <Store className="w-3.5 h-3.5" />
              </div>
              <span className="font-display text-base font-semibold text-ink tracking-[-0.02em]">MASTAR</span>
            </a>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="text-xs text-ink-muted hover:text-ink inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isBn ? 'হোম' : 'Home'}</span>
            </a>
          </div>
          <div className="hidden lg:block text-[13px] text-ink-muted">{t.sellerPanel}</div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex items-center justify-center w-9 h-9 text-ink-secondary hover:text-ink bg-surface-subtle hover:bg-surface-hover border border-border rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-ink-secondary hover:text-ink bg-surface-subtle hover:bg-surface-hover border border-border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-ink-muted" />
              <span>{lang === 'en' ? 'বাংলা' : 'English'}</span>
            </button>
          </div>
        </div>

        <div
          className={`w-full max-w-[400px] mx-auto ${
            mode === 'signup' ? 'my-4 sm:my-5 space-y-4' : 'my-8 space-y-5'
          }`}
        >
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-ink tracking-[-0.025em]">
              {mode === 'forgot'
                ? isBn
                  ? 'পাসওয়ার্ড রিসেট করুন'
                  : 'Reset your password'
                : mode === 'reset'
                  ? isBn
                    ? 'নতুন পাসওয়ার্ড সেট করুন'
                    : 'Choose a new password'
                  : mode === 'login'
                    ? t.auth.loginTab
                    : t.auth.signupTab}
            </h2>
            <p className="text-[13px] text-ink-muted">
              {mode === 'forgot'
                ? isBn
                  ? 'আপনার নিবন্ধিত ইমেইলে একটি রিসেট লিংক পাঠানো হবে।'
                  : 'Enter your account email and we will send you a reset link.'
                : mode === 'reset'
                  ? isBn
                    ? 'ন্যূনতম ৮ অক্ষরের একটি শক্তিশালী পাসওয়ার্ড লিখুন।'
                    : 'Enter a new password (at least 8 characters).'
                  : isBn
                    ? 'MASTAR মার্চেন্ট ওয়ার্কস্পেসে প্রবেশ করুন'
                    : 'Access your MASTAR merchant workspace'}
            </p>
          </div>

          {/* Mode Segmented Control (Login / Signup) */}
          {(mode === 'login' || mode === 'signup') && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-surface-hover border border-border rounded-lg">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`h-9 text-[13px] font-medium rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  mode === 'login'
                    ? 'bg-surface text-ink shadow-[var(--shadow-card)] ring-1 ring-border'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.auth.loginTab}
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`h-9 text-[13px] font-medium rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-surface text-ink shadow-[var(--shadow-card)] ring-1 ring-border'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.auth.signupTab}
              </button>
            </div>
          )}

          {/* Google SSO */}
          {(mode === 'login' || mode === 'signup') && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={oauthBusy}
                onClick={handleGoogleSignIn}
                className="w-full h-10 px-4 rounded-lg border border-border bg-surface hover:bg-surface-hover text-[13px] font-medium text-ink inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>
                  {oauthBusy
                    ? isBn
                      ? 'সংযোগ হচ্ছে...'
                      : 'Connecting...'
                    : isBn
                      ? 'Google দিয়ে চালিয়ে যান'
                      : 'Continue with Google'}
                </span>
              </button>

              <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-ink-muted">
                <div className="flex-1 h-px bg-border" />
                <span>{isBn ? 'অথবা ইমেইল দিয়ে' : 'or with email'}</span>
                <div className="flex-1 h-px bg-border" />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-[13px] flex items-start gap-2.5 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-[13px] flex items-start gap-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className={mode === 'signup' ? 'space-y-3' : 'space-y-4'}>
            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-[13px] font-medium text-ink">
                  {t.auth.email}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seller@yourshop.com"
                    className="w-full h-10 pl-9.5 pr-3.5 text-[13px] bg-surface-subtle text-ink placeholder:text-ink-muted border border-border rounded-lg transition-colors"
                  />
                </div>
              </div>
            )}

            {mode !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-password" className="block text-[13px] font-medium text-ink">
                    {mode === 'reset'
                      ? isBn
                        ? 'নতুন পাসওয়ার্ড'
                        : 'New Password'
                      : t.auth.password}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[12px] font-medium text-accent hover:underline cursor-pointer"
                    >
                      {isBn ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'login' ? 1 : 8}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 pl-9.5 pr-10 text-[13px] bg-surface-subtle text-ink placeholder:text-ink-muted border border-border rounded-lg transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'signup' || mode === 'reset') && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-[13px] font-medium text-ink"
                >
                  {t.auth.confirmPassword}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 pl-9.5 pr-10 text-[13px] bg-surface-subtle text-ink placeholder:text-ink-muted border border-border rounded-lg transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div className="p-3 rounded-lg border border-border bg-surface-subtle flex items-start gap-2.5">
                <input
                  id="auth-agree-terms"
                  type="checkbox"
                  checked={agreedToTerms}
                  onChange={(e) => {
                    setAgreedToTerms(e.target.checked);
                    if (e.target.checked && errorKey === 'termsRequired') setErrorKey(null);
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-border-strong accent-[var(--accent)] shrink-0 cursor-pointer"
                />
                <div className="text-xs text-ink-secondary leading-relaxed">
                  <label htmlFor="auth-agree-terms" className="cursor-pointer select-none">
                    {isBn
                      ? 'আমি MASTAR WEB SELLER শর্তাবলী ও নীতিমালায় সম্মত হচ্ছি।'
                      : 'I agree to the MASTAR Terms of Service, Prohibited Items & Privacy Policy.'}
                  </label>{' '}
                  <button
                    type="button"
                    onClick={() => setTermsOpen(true)}
                    className="font-medium text-accent-fg hover:underline cursor-pointer"
                  >
                    {isBn ? 'শর্তাবলী পড়ুন' : 'Read terms'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (mode === 'signup' && !agreedToTerms)}
              className="w-full h-10 px-4 text-[13px] font-medium text-cta-fg bg-cta-bg hover:bg-cta-hover disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-[var(--shadow-card)]"
            >
              {submitting
                ? isBn
                  ? 'অপেক্ষা করুন...'
                  : 'Please wait...'
                : mode === 'forgot'
                  ? isBn
                    ? 'রিসেট লিংক পাঠান'
                    : 'Send Reset Link'
                  : mode === 'reset'
                    ? isBn
                      ? 'পাসওয়ার্ড আপডেট করুন'
                      : 'Update Password'
                    : mode === 'login'
                      ? t.auth.loginBtn
                      : t.auth.signupBtn}
            </button>
          </form>

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-[13px] font-medium text-ink-secondary hover:text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isBn ? 'লগইনে ফিরে যান' : 'Back to log in'}</span>
            </button>
          )}
        </div>

        <div className="text-center text-xs text-ink-muted flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
          <span>© {new Date().getFullYear()} MASTAR (mastarstore.com)</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              navigate('/terms');
            }}
            className="text-ink-secondary hover:text-ink underline"
          >
            {isBn ? 'শর্তাবলী' : 'Terms'}
          </a>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigate('/privacy');
            }}
            className="text-ink-secondary hover:text-ink underline"
          >
            {isBn ? 'প্রাইভেসি' : 'Privacy'}
          </a>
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
