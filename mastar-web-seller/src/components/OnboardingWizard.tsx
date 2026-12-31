import React, { useState } from 'react';
import { AlertCircle, CheckSquare, Globe, LogOut, Moon, ShieldCheck, Store, Sun } from 'lucide-react';
import { COPY, serializeStoreCategories } from '../lib/i18n';
import { STOREFRONT_BASE_URL, formatStoreSubdomain, sanitizeStoreSlug } from '../lib/storeUrl';
import { createSellerStore, formatSupabaseError } from '../lib/supabase';
import { Language, StoreRecord } from '../types/mastar';
import { CategoryMultiSelect } from './CategoryMultiSelect';
import { MastarTermsModal } from './MastarTermsModal';

type OnboardingError =
  | 'storeNameRequired'
  | 'subdomainTooShort'
  | 'categoryRequired'
  | 'termsRequired'
  | { raw: string };

interface OnboardingWizardProps {
  userId: string;
  userEmail?: string;
  lang: Language;
  onToggleLang: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  onSignOut: () => void;
  onStoreCreated: (store: StoreRecord) => void;
}

export function OnboardingWizard({
  userId,
  userEmail,
  lang,
  onToggleLang,
  isDark = false,
  onToggleTheme,
  onSignOut,
  onStoreCreated,
}: OnboardingWizardProps) {
  const t = COPY[lang];
  const [storeName, setStoreName] = useState('');
  const [subdomainSlug, setSubdomainSlug] = useState('');
  const [subdomainManuallyEdited, setSubdomainManuallyEdited] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'Electronics & Gadgets',
  ]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<OnboardingError | null>(null);

  const errorMsg = (() => {
    if (!errorKey) return null;
    if (errorKey === 'storeNameRequired') {
      return lang === 'bn' ? 'দোকানের নাম লিখুন।' : 'Please enter your store name.';
    }
    if (errorKey === 'subdomainTooShort') {
      return lang === 'bn'
        ? 'সাবডোমেইন কমপক্ষে ৩ অক্ষরের হতে হবে।'
        : 'Subdomain must be at least 3 characters (letters, numbers, or hyphens).';
    }
    if (errorKey === 'categoryRequired') {
      return lang === 'bn'
        ? 'কমপক্ষে ১টি ব্যবসার ক্যাটাগরি নির্বাচন করুন।'
        : 'Please select at least 1 business category.';
    }
    if (errorKey === 'termsRequired') return t.onboarding.termsRequired;
    return errorKey.raw;
  })();

  const sanitizeSubdomain = (val: string) => sanitizeStoreSlug(val).slice(0, 32);

  const handleStoreNameChange = (val: string) => {
    setStoreName(val);
    if (!subdomainManuallyEdited) {
      const autoSlug = sanitizeSubdomain(val);
      if (autoSlug) {
        setSubdomainSlug(autoSlug);
      } else if (val.trim().length > 0) {
        setSubdomainSlug(`shop-${userId.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase() || 'bd'}`);
      } else {
        setSubdomainSlug('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorKey(null);

    const cleanSub = sanitizeSubdomain(subdomainSlug);
    if (!storeName.trim()) {
      setErrorKey('storeNameRequired');
      return;
    }
    if (cleanSub.length < 3) {
      setErrorKey('subdomainTooShort');
      return;
    }
    if (selectedCategories.length === 0) {
      setErrorKey('categoryRequired');
      return;
    }
    if (!termsAccepted) {
      setErrorKey('termsRequired');
      return;
    }

    setSubmitting(true);
    try {
      const fullSubdomain = formatStoreSubdomain(cleanSub);
      const created = await createSellerStore({
        userId,
        name: storeName.trim(),
        subdomain: fullSubdomain,
        category: serializeStoreCategories(selectedCategories),
        customCategories: selectedCategories,
        termsAccepted: true,
      });
      onStoreCreated(created);
    } catch (err) {
      setErrorKey({ raw: formatSupabaseError(err, lang) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="h-[52px] bg-surface border-b border-border px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-cta-bg text-cta-fg flex items-center justify-center">
            <Store className="w-3.5 h-3.5" />
          </div>
          <span className="font-display text-base font-semibold text-ink tracking-[-0.02em]">MASTAR</span>
        </div>
        <div className="flex items-center gap-2">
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
              className="inline-flex items-center justify-center w-8 h-8 text-ink-secondary hover:text-ink bg-surface-subtle hover:bg-surface-hover border border-border rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-ink-secondary hover:text-ink bg-surface-subtle hover:bg-surface-hover border border-border rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-ink-muted" />
            <span>{lang === 'en' ? 'বাংলা' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-hover rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.nav.signOut}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-xl bg-surface border border-border rounded-2xl shadow-[var(--shadow-card)] p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <div className="text-[12px] text-ink-muted">
              {userEmail ? `${userEmail} · ` : ''}
              {lang === 'bn' ? 'স্টার্টার প্ল্যান · ৭ দিন ফ্রি ট্রায়াল' : 'Starter Plan · 7-Day Free Trial'}
            </div>
            <h1 className="font-display text-2xl font-semibold text-ink tracking-[-0.025em]">
              {t.onboarding.title}
            </h1>
            <p className="text-[13px] text-ink-secondary">{t.onboarding.subtitle}</p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-[13px] flex items-start gap-2.5 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="store-name" className="block text-[13px] font-medium text-ink">
                {t.onboarding.storeName}
              </label>
              <input
                id="store-name"
                type="text"
                required
                value={storeName}
                onChange={(e) => handleStoreNameChange(e.target.value)}
                placeholder={t.onboarding.storeNamePlaceholder}
                className="w-full h-10 px-3.5 text-[13px] bg-surface-subtle text-ink placeholder:text-ink-muted border border-border rounded-lg transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="store-subdomain" className="block text-[13px] font-medium text-ink">
                {t.onboarding.subdomain}
              </label>
              <div className="flex items-stretch border border-border rounded-lg overflow-hidden bg-surface-subtle">
                <input
                  id="store-subdomain"
                  type="text"
                  required
                  value={subdomainSlug}
                  onChange={(e) => {
                    const nextVal = sanitizeSubdomain(e.target.value);
                    setSubdomainManuallyEdited(nextVal.length > 0);
                    setSubdomainSlug(nextVal);
                  }}
                  placeholder={t.onboarding.subdomainPlaceholder}
                  className="flex-1 min-w-0 h-10 px-3.5 text-[13px] font-mono bg-transparent text-ink focus:outline-none focus-visible:outline-none focus-visible:shadow-none"
                />
                <span className="px-3 bg-surface-hover border-l border-border flex items-center text-xs font-mono text-ink-muted whitespace-nowrap">
                  {t.onboarding.subdomainSuffix}
                </span>
              </div>
              {subdomainSlug && (
                <div className="text-xs text-ink-muted font-mono space-y-0.5">
                  <p>{formatStoreSubdomain(subdomainSlug)}</p>
                  <p className="text-accent-fg">
                    {STOREFRONT_BASE_URL}/?store={subdomainSlug}
                  </p>
                </div>
              )}
            </div>

            <CategoryMultiSelect
              id="onboarding-store-category"
              selected={selectedCategories}
              onChange={setSelectedCategories}
              lang={lang}
              label={t.onboarding.category}
              hint={
                lang === 'bn'
                  ? 'আপনার দোকানে যেসব ধরনের পণ্য বিক্রি করবেন তার সবগুলোই বাছাই করতে পারেন (কোনো সীমা নেই)।'
                  : 'Select as many categories as you plan to sell — no limit, and you can edit anytime.'
              }
            />

            {/* Mandatory Seller Responsibility Agreement */}
            <div className="p-4 rounded-xl border border-border bg-surface-subtle space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <ShieldCheck className="w-4 h-4 text-accent" />
                <span>
                  {lang === 'bn'
                    ? 'সেলার দায়বদ্ধতা চুক্তি (বাধ্যতামূলক)'
                    : 'Seller Quality & Delivery Responsibility (Mandatory)'}
                </span>
              </div>
              <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-border-strong accent-[var(--accent)] shrink-0 cursor-pointer"
                />
                <span className="text-xs sm:text-[13px] text-ink-secondary leading-relaxed">
                  {t.onboarding.termsLabel}{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setTermsModalOpen(true);
                    }}
                    className="font-medium text-accent-fg hover:underline cursor-pointer"
                  >
                    {lang === 'bn'
                      ? '(শর্তাবলী ও নীতিমালা পড়ুন)'
                      : '(Read MASTAR Platform Terms)'}
                  </button>
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || !termsAccepted || selectedCategories.length === 0}
              className="w-full h-10 px-4 text-[13px] font-medium text-cta-fg bg-cta-bg hover:bg-cta-hover disabled:opacity-50 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-[var(--shadow-card)]"
            >
              <CheckSquare className="w-4 h-4" />
              <span>{submitting ? t.onboarding.creating : t.onboarding.createBtn}</span>
            </button>
          </form>
        </div>
      </main>

      <MastarTermsModal
        open={termsModalOpen}
        lang={lang}
        onClose={() => setTermsModalOpen(false)}
        onAccept={() => {
          setTermsAccepted(true);
          setTermsModalOpen(false);
        }}
      />
    </div>
  );
}
