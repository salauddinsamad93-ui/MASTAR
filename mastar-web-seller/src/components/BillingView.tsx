import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Headphones,
  Loader2,
  Printer,
  ReceiptText,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useBackLayer, useBodyScrollLock } from '../lib/backNavigation';
import { formatDateTime, formatNumber, formatTaka, isValidBDPhone, normalizeBDPhone } from '../lib/i18n';
import { formatSupabaseError, submitSubscriptionRequest } from '../lib/supabase';
import {
  AdminSection,
  isVipStore,
  LandingPageRecord,
  Language,
  PlatformSettingsRecord,
  ProductRecord,
  StoreRecord,
  SubscriptionPlanRecord,
  SubscriptionRequestRecord,
} from '../types/mastar';
import {
  getStoreSubscriptionSummary,
  localizePlanBadge,
  localizePlanDescription,
  localizePlanFeature,
  localizePlanName,
} from './SubscriptionModal';

/**
 * Clean gateway abstraction so an automated payment provider
 * (e.g. SSLCommerz, bKash Tokenized Checkout, or Stripe) can be plugged in
 * later without rewriting BillingView.
 */
export type BillingPaymentProvider = 'manual_mfs' | 'sslcommerz' | 'bkash_api' | 'stripe';

interface BillingViewProps {
  store: StoreRecord;
  lang: Language;
  platformSettings: PlatformSettingsRecord | null;
  plans: SubscriptionPlanRecord[];
  requests: SubscriptionRequestRecord[];
  products: ProductRecord[];
  landingPages: LandingPageRecord[];
  onRequestSubmitted: (created: SubscriptionRequestRecord) => void;
  onNavigate: (section: AdminSection) => void;
}

const ACTIVE_BILLING_PROVIDER: BillingPaymentProvider = 'manual_mfs';

function resolveStatusBadge(status: string, lang: Language) {
  const s = (status || 'pending').toLowerCase();
  if (s === 'approved' || s === 'paid' || s === 'verified') {
    return {
      label: lang === 'bn' ? 'অনুমোদিত' : 'Approved',
      cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/70',
    };
  }
  if (s === 'rejected' || s === 'failed' || s === 'cancelled') {
    return {
      label: lang === 'bn' ? 'প্রত্যাখ্যাত' : 'Rejected',
      cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/70',
    };
  }
  return {
    label: lang === 'bn' ? 'যাচাইাধীন' : 'Pending',
    cls: 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/70',
  };
}

export function BillingView({
  store,
  lang,
  platformSettings,
  plans,
  requests,
  products,
  landingPages,
  onRequestSubmitted,
  onNavigate,
}: BillingViewProps) {
  const isBn = lang === 'bn';
  const isVip = isVipStore(store);
  const summary = useMemo(() => getStoreSubscriptionSummary(store, lang), [store, lang]);

  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanRecord | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>('bKash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [receiptReq, setReceiptReq] = useState<SubscriptionRequestRecord | null>(null);

  useBodyScrollLock(Boolean(receiptReq));
  useBackLayer(Boolean(receiptReq), () => setReceiptReq(null), {
    modalKey: 'billing-receipt-modal',
  });

  useEffect(() => {
    if (!receiptReq) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        setReceiptReq(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receiptReq]);

  const sortedPlans = useMemo(
    () => [...plans].filter((p) => p.is_active !== false).sort((a, b) => a.price - b.price),
    [plans]
  );

  // Determine plan usage limits transparently (Starter: 100 products per seeded plans; Business/Pro/VIP: unlimited)
  const planKey = (store.plan || 'starter').toLowerCase();
  const productLimit = planKey === 'starter' && !isVip ? 100 : null;
  const productPct = productLimit ? Math.min(100, Math.round((products.length / productLimit) * 100)) : 100;

  const founderAccounts = useMemo(() => {
    const list: Array<{ key: string; label: string; number: string }> = [];
    if (platformSettings?.bkash_number) {
      list.push({ key: 'bKash', label: 'bKash', number: platformSettings.bkash_number });
    }
    if (platformSettings?.nagad_number) {
      list.push({ key: 'Nagad', label: 'Nagad', number: platformSettings.nagad_number });
    }
    if (platformSettings?.rocket_number) {
      list.push({ key: 'Rocket', label: 'Rocket', number: platformSettings.rocket_number });
    }
    return list;
  }, [platformSettings]);

  const copyText = (key: string, value: string) => {
    try {
      void navigator.clipboard?.writeText(value);
    } catch {
      // ignore
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (ACTIVE_BILLING_PROVIDER !== 'manual_mfs') {
      setErrorMsg(
        isBn
          ? 'অটোমেটেড পেমেন্ট গেটওয়ে এখনো চালু হয়নি।'
          : 'Automated payment gateway is not enabled yet.'
      );
      return;
    }

    const cleanSender = normalizeBDPhone(senderNumber);
    const cleanTrx = trxId.trim().toUpperCase();
    if (!isValidBDPhone(cleanSender)) {
      setErrorMsg(
        isBn
          ? 'অনুগ্রহ করে সঠিক ১১-সংখ্যার মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।'
          : 'Please enter a valid 11-digit BD mobile number (e.g., 017XXXXXXXX).'
      );
      return;
    }
    if (!cleanTrx || cleanTrx.length < 4) {
      setErrorMsg(
        isBn
          ? 'অনুগ্রহ করে সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।'
          : 'Please enter a valid transaction ID (TrxID).'
      );
      return;
    }

    const amount = cycle === 'yearly' ? selectedPlan.price * 10 : selectedPlan.price;
    const planLabel =
      cycle === 'yearly'
        ? `${selectedPlan.name} (Yearly)`
        : selectedPlan.name;

    setSubmitting(true);
    try {
      const created = await submitSubscriptionRequest({
        storeId: store.id,
        storeName: store.name,
        ownerId: store.owner_id,
        planId: selectedPlan.id,
        planName: planLabel,
        amount,
        paymentMethod,
        senderNumber: cleanSender,
        trxId: cleanTrx,
      });
      onRequestSubmitted(created);
      setSenderNumber('');
      setTrxId('');
      setSelectedPlan(null);
      setSuccessMsg(
        isBn
          ? 'আপনার পেমেন্ট রিকোয়েস্ট জমা হয়েছে! যাচাই শেষে প্ল্যান সক্রিয় হবে।'
          : 'Your payment request has been submitted! We will activate your plan once verified.'
      );
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            {isBn ? 'প্ল্যান ও বিলিং' : 'Plan & Billing'}
          </h1>
          <p className="text-[13.5px] text-ink-secondary mt-0.5">
            {isBn
              ? 'বর্তমান প্ল্যান, ইউসেজ মিটার, পেমেন্ট ইতিহাস ও প্রিন্টেবল রসিদ পরিচালনা করুন।'
              : 'Manage your subscription, monitor plan usage, and download payment receipts.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('support')}
          className="h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-[13px] font-medium text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Headphones className="w-3.5 h-3.5" />
          <span>{isBn ? 'ডাউনগ্রেড / বাতিলের অনুরোধ' : 'Downgrade / Cancel request'}</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/30 text-[13px] text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Current Plan & Usage Meters */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
                {isBn ? 'বর্তমান প্ল্যান' : 'Current Plan'}
              </p>
              <h2 className="font-display text-2xl font-bold text-ink flex items-center gap-2">
                <Crown className="w-5 h-5 text-accent" />
                <span>{isVip ? (isBn ? 'VIP ফ্রি প্ল্যান' : 'VIP Lifetime Access') : summary.planName}</span>
              </h2>
            </div>
            {!isVip && summary.daysLeft !== null && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-bold border ${
                  summary.isExpired
                    ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/70'
                    : summary.isExpiringSoon
                      ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/70'
                      : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/70'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  {summary.isExpired
                    ? isBn
                      ? 'মেয়াদ শেষ'
                      : 'Expired'
                    : isBn
                      ? `${formatNumber(summary.daysLeft, lang)} দিন বাকি`
                      : `${summary.daysLeft}d left`}
                </span>
              </span>
            )}
          </div>

          <div className="text-[12.5px] text-ink-secondary space-y-1 pt-3 border-t border-border-subtle">
            {summary.expiresAtIso && !isVip ? (
              <p className="tabular-nums">
                {isBn ? 'মেয়াদ উত্তীর্ণ হবে:' : 'Renews / expires on:'}{' '}
                <strong className="text-ink">{formatDateTime(summary.expiresAtIso, lang)}</strong>
              </p>
            ) : (
              <p>
                {isBn
                  ? 'আপনার অ্যাকাউন্টটি সম্পূর্ণ সক্রিয় অবস্থায় রয়েছে।'
                  : 'Your workspace is active with no upcoming renewal charge.'}
              </p>
            )}
            <p className="flex items-center gap-1.5 text-ink-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isBn
                  ? 'ম্যানুয়াল বিকাশ/নগদ/রকেট TrxID যাচাই সক্রিয়'
                  : 'Manual bKash / Nagad / Rocket TrxID verification active'}
              </span>
            </p>
          </div>
        </div>

        {/* Usage Meters */}
        <div className="lg:col-span-7 rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-[15.5px] font-bold text-ink">
              {isBn ? 'প্ল্যান ইউসেজ মিটার' : 'Usage Overview'}
            </h2>
            <p className="text-[12px] text-ink-muted">
              {isBn ? 'আপনার স্টোরের বর্তমান রিসোর্স ব্যবহার' : 'Current resource usage across your store'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-4 space-y-2">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-medium text-ink-secondary">
                  {isBn ? 'পণ্য তালিকা' : 'Products'}
                </span>
                <span className="font-bold text-ink tabular-nums">
                  {formatNumber(products.length, lang)} / {productLimit ? formatNumber(productLimit, lang) : '∞'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
                {productLimit ? (
                  <div
                    className={`h-full rounded-full ${
                      productPct >= 90 ? 'bg-amber-500' : 'bg-accent'
                    }`}
                    style={{ width: `${productPct}%` }}
                  />
                ) : (
                  <div className="h-full w-full rounded-full bg-emerald-500/20" />
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-4 space-y-2">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-medium text-ink-secondary">
                  {isBn ? 'ল্যান্ডিং পেজ' : 'Landing Pages'}
                </span>
                <span className="font-bold text-ink tabular-nums">
                  {formatNumber(landingPages.length, lang)} {isBn ? 'টি সক্রিয়' : 'active'}
                </span>
              </div>
              <p className="text-[11.5px] text-ink-muted">
                {isBn
                  ? 'টেস্টিং চলাকালে সব প্ল্যানে ল্যান্ডিং পেজ বিল্ডার খোলা রাখা হয়েছে।'
                  : 'All landing page builder features are currently open during testing.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Upgrade / Renew Plans with Monthly/Yearly Toggle */}
      {!isVip && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">
                {isBn ? 'প্ল্যান আপগ্রেড বা রিনিউ করুন' : 'Upgrade or renew your plan'}
              </h2>
              <p className="text-[12.5px] text-ink-secondary">
                {isBn
                  ? 'সকল মূল্য BDT (৳)। বার্ষিক বিলিংয়ে ২ মাস ফ্রি (১৭% সাশ্রয়)।'
                  : 'All prices in BDT (৳). Yearly billing gives 12 months for the price of 10.'}
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl border border-border bg-surface self-start">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`h-8 px-3 rounded-lg text-[12.5px] font-semibold cursor-pointer ${
                  cycle === 'monthly' ? 'bg-cta-bg text-cta-fg' : 'text-ink-secondary'
                }`}
              >
                {isBn ? 'মাসিক' : 'Monthly'}
              </button>
              <button
                type="button"
                onClick={() => setCycle('yearly')}
                className={`h-8 px-3 rounded-lg text-[12.5px] font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                  cycle === 'yearly' ? 'bg-cta-bg text-cta-fg' : 'text-ink-secondary'
                }`}
              >
                <span>{isBn ? 'বার্ষিক' : 'Yearly'}</span>
                <span className="text-[10.5px] text-emerald-500 font-bold">-17%</span>
              </button>
            </div>
          </div>

          {sortedPlans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-6 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-ink-muted mx-auto" />
              <p className="text-[13.5px] font-semibold text-ink">
                {isBn
                  ? 'এই মুহূর্তে কোনো সাবস্ক্রিপশন প্ল্যান লোড করা যায়নি'
                  : 'Subscription plans could not be loaded right now'}
              </p>
              <p className="text-[12.5px] text-ink-secondary">
                {isBn
                  ? 'অনুগ্রহ করে পেজটি রিফ্রেশ করুন অথবা সাপোর্টে যোগাযোগ করুন।'
                  : 'Please refresh or reach out to support for plan pricing.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {sortedPlans.map((plan) => {
                const displayPrice =
                  cycle === 'yearly' ? Math.round((plan.price * 10) / 12) : plan.price;
                const billedTotal = cycle === 'yearly' ? plan.price * 10 : plan.price;
                const isSelected = selectedPlan?.id === plan.id;
                const isCurrent =
                  (plan.code || '').toLowerCase() === (store.plan || '').toLowerCase();

                return (
                  <div
                    key={plan.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 bg-surface ${
                      isSelected
                        ? 'border-accent ring-1 ring-accent/30'
                        : 'border-border'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-[16px] font-bold text-ink">
                          {localizePlanName(plan.name, lang)}
                        </h3>
                        {plan.badge && (
                          <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent-fg text-[10.5px] font-semibold">
                            {localizePlanBadge(plan.badge, lang)}
                          </span>
                        )}
                      </div>
                      {plan.description && (
                        <p className="text-[12.5px] text-ink-secondary">
                          {localizePlanDescription(plan.description, lang)}
                        </p>
                      )}
                      <div>
                        <p className="font-display text-2xl font-extrabold text-ink tabular-nums">
                          {formatTaka(displayPrice, lang)}
                          <span className="text-[12px] font-medium text-ink-muted ml-1">
                            {isBn ? '/ মাস' : '/ mo'}
                          </span>
                        </p>
                        <p className="text-[11.5px] text-ink-muted tabular-nums">
                          {cycle === 'yearly'
                            ? isBn
                              ? `${formatTaka(billedTotal, lang)} বার্ষিক`
                              : `${formatTaka(billedTotal, lang)} billed yearly`
                            : isBn
                              ? `${formatNumber(plan.duration_days || 30, lang)} দিন`
                              : `${plan.duration_days || 30} days`}
                        </p>
                      </div>
                      <ul className="space-y-1.5 pt-2 border-t border-border-subtle">
                        {(plan.features || []).map((f) => (
                          <li key={f} className="flex items-start gap-2 text-[12.5px] text-ink-secondary">
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{localizePlanFeature(f, lang)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlan(plan);
                        setErrorMsg(null);
                      }}
                      className={`h-9 rounded-xl text-[13px] font-semibold cursor-pointer ${
                        isSelected
                          ? 'bg-accent text-white'
                          : isCurrent
                            ? 'border border-border bg-canvas hover:bg-surface-hover text-ink'
                            : 'bg-cta-bg hover:bg-cta-hover text-cta-fg'
                      }`}
                    >
                      {isCurrent
                        ? isBn
                          ? 'রিনিউ করুন'
                          : 'Renew Plan'
                        : isBn
                          ? 'এই প্ল্যান বেছে নিন'
                          : 'Select Plan'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Payment Submission Form (Manual MFS Adapter) */}
          {selectedPlan && (
            <form
              onSubmit={handleSubmitPayment}
              className="rounded-2xl border border-accent/40 bg-surface p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-[16px] font-bold text-ink flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-accent" />
                    <span>
                      {isBn ? 'পেমেন্ট তথ্য জমা দিন:' : 'Submit payment for:'}{' '}
                      {localizePlanName(selectedPlan.name, lang)}{' '}
                      ({formatTaka(cycle === 'yearly' ? selectedPlan.price * 10 : selectedPlan.price, lang)})
                    </span>
                  </h3>
                  <p className="text-[12.5px] text-ink-secondary mt-0.5">
                    {isBn
                      ? 'নিচের নম্বরে Send Money করে প্রেরকের নম্বর ও TrxID জমা দিন।'
                      : 'Send the amount to any official account below, then submit your sender number and TrxID.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  className="w-8 h-8 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {founderAccounts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {founderAccounts.map((acc) => (
                    <div
                      key={acc.key}
                      className="rounded-xl border border-border bg-surface-subtle p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-ink-muted">{acc.label}</p>
                        <p className="font-mono text-[13.5px] font-bold text-ink">{acc.number}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(acc.key, acc.number)}
                        className="h-7 px-2 rounded-md border border-border bg-surface text-[11px] font-medium text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === acc.key ? (
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === acc.key ? (isBn ? 'কপি' : 'Copied') : (isBn ? 'কপি' : 'Copy')}</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 text-[12.5px] text-amber-900 dark:text-amber-200">
                  {isBn
                    ? 'এই মুহূর্তে কোনো পেমেন্ট নম্বর কনফিগার করা নেই। পেমেন্ট পাঠানোর আগে সাপোর্টে যোগাযোগ করুন।'
                    : 'No official payment numbers are configured right now. Please contact support before sending payment.'}
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/30 text-[12.5px] text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-ink-secondary">
                    {isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-border bg-canvas text-[13.5px] text-ink"
                  >
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Rocket">Rocket</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-ink-secondary">
                    {isBn ? 'প্রেরকের নম্বর' : 'Sender Phone Number'}
                  </label>
                  <input
                    type="tel"
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full h-10 px-3 rounded-lg border border-border bg-canvas text-[13.5px] font-mono text-ink"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-ink-secondary">
                    {isBn ? 'ট্রানজেকশন আইডি (TrxID)' : 'Transaction ID (TrxID)'}
                  </label>
                  <input
                    type="text"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="e.g. BL72K9M4X1"
                    className="w-full h-10 px-3 rounded-lg border border-border bg-canvas text-[13.5px] font-mono uppercase text-ink"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  className="h-9 px-4 rounded-lg border border-border bg-canvas text-[13px] font-medium text-ink-secondary cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-5 rounded-lg bg-cta-bg hover:bg-cta-hover text-cta-fg text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{isBn ? 'রিকোয়েস্ট জমা দিন' : 'Submit Verification'}</span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Billing & Payment Request History Ledger */}
      <section className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-ink-muted" />
            <h2 className="font-display text-[15.5px] font-bold text-ink">
              {isBn ? 'বিলিং ও পেমেন্ট ইতিহাস' : 'Billing History & Receipts'}
            </h2>
          </div>
          <span className="text-[12px] text-ink-muted tabular-nums">
            {formatNumber(requests.length, lang)} {isBn ? 'টি রেকর্ড' : requests.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {requests.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <ReceiptText className="w-7 h-7 text-ink-muted/50 mx-auto" />
            <p className="text-[13.5px] font-semibold text-ink">
              {isBn ? 'এখনও কোনো পেমেন্ট রেকর্ড নেই' : 'No billing records yet'}
            </p>
            <p className="text-[12.5px] text-ink-secondary">
              {isBn
                ? 'আপনি যখন কোনো প্ল্যানের পেমেন্ট জমা দেবেন, সেটি ও তার প্রিন্টেবল রসিদ এখানে দেখা যাবে।'
                : 'Submitted subscription payments and printable receipts will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border text-[11.5px] font-semibold uppercase tracking-wide text-ink-muted">
                  <th className="py-3 px-5">{isBn ? 'তারিখ' : 'Date'}</th>
                  <th className="py-3 px-4">{isBn ? 'প্ল্যান' : 'Plan'}</th>
                  <th className="py-3 px-4">{isBn ? 'মাধ্যম / TrxID' : 'Method / TrxID'}</th>
                  <th className="py-3 px-4 text-right">{isBn ? 'পরিমাণ' : 'Amount'}</th>
                  <th className="py-3 px-4 text-center">{isBn ? 'স্ট্যাটাস' : 'Status'}</th>
                  <th className="py-3 px-5 text-right">{isBn ? 'রসিদ' : 'Receipt'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[13px]">
                {requests.map((req) => {
                  const badge = resolveStatusBadge(req.status, lang);
                  return (
                    <tr key={req.id} className="hover:bg-surface-hover/50">
                      <td className="py-3 px-5 text-ink-secondary tabular-nums whitespace-nowrap">
                        {formatDateTime(req.created_at, lang)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-ink">
                        {localizePlanName(req.plan_name, lang)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-ink">{req.payment_method}</span>
                        <span className="block font-mono text-[11.5px] text-ink-muted">{req.trx_id}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-ink tabular-nums">
                        {formatTaka(req.amount, lang)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptReq(req)}
                          className="h-8 px-2.5 rounded-lg border border-border bg-canvas hover:bg-surface-hover text-[12px] font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{isBn ? 'রসিদ' : 'Receipt'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Printable Invoice / Payment Receipt Modal Portal */}
      {receiptReq &&
        createPortal(
          <div
            id="printable-invoice-portal"
            role="dialog"
            aria-modal="true"
            aria-label={isBn ? 'পেমেন্ট রসিদ' : 'Payment Receipt'}
            className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setReceiptReq(null)}
          >
            <div
              id="printable-invoice"
              className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl p-6 sm:p-8 space-y-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                    MASTAR · mastarstore.com
                  </p>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
                    {isBn ? 'পেমেন্ট রসিদ / ইনভয়েস' : 'Payment Receipt / Invoice'}
                  </h2>
                </div>
                <p className="font-mono text-xs text-slate-500">
                  #{receiptReq.id.slice(0, 8).toUpperCase()}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-slate-500">{isBn ? 'স্টোরের নাম' : 'Billed To'}</p>
                  <p className="font-bold text-slate-900 mt-0.5">{store.name}</p>
                  <p className="font-mono text-slate-500">{store.subdomain}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">{isBn ? 'তারিখ' : 'Date'}</p>
                  <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {formatDateTime(receiptReq.created_at, lang)}
                  </p>
                  <p className="font-semibold text-slate-700 mt-0.5 capitalize">
                    {resolveStatusBadge(receiptReq.status, lang).label}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-sm">
                <div className="p-3.5 flex items-center justify-between">
                  <span className="text-slate-600">{isBn ? 'সাবস্ক্রিপশন প্ল্যান' : 'Subscription Plan'}</span>
                  <span className="font-bold text-slate-900">{localizePlanName(receiptReq.plan_name, lang)}</span>
                </div>
                <div className="p-3.5 flex items-center justify-between">
                  <span className="text-slate-600">{isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}</span>
                  <span className="font-semibold text-slate-900">{receiptReq.payment_method}</span>
                </div>
                <div className="p-3.5 flex items-center justify-between">
                  <span className="text-slate-600">{isBn ? 'প্রেরক নম্বর' : 'Sender Number'}</span>
                  <span className="font-mono text-slate-900">{receiptReq.sender_number}</span>
                </div>
                <div className="p-3.5 flex items-center justify-between">
                  <span className="text-slate-600">TrxID</span>
                  <span className="font-mono font-semibold text-slate-900">{receiptReq.trx_id}</span>
                </div>
                <div className="p-3.5 bg-slate-50 flex items-center justify-between font-bold text-base">
                  <span>
                    {['approved', 'paid', 'verified'].includes((receiptReq.status || '').toLowerCase())
                      ? isBn
                        ? 'মোট পরিশোধিত (BDT)'
                        : 'Total Paid (BDT)'
                      : isBn
                        ? 'জমাকৃত পরিমাণ (BDT)'
                        : 'Amount Submitted (BDT)'}
                  </span>
                  <span className="tabular-nums">{formatTaka(receiptReq.amount, lang)}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 print:hidden">
                <button
                  type="button"
                  onClick={() => setReceiptReq(null)}
                  className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'বন্ধ করুন' : 'Close'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isBn ? 'প্রিন্ট / PDF সংরক্ষণ' : 'Print / Save PDF'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
