import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Loader2,
  Minus,
  RefreshCw,
} from 'lucide-react';
import { formatNumber, formatTaka } from '../../lib/i18n';
import { navigate } from '../../lib/router';
import { fetchSubscriptionPlans } from '../../lib/supabase';
import { Language, SubscriptionPlanRecord } from '../../types/mastar';
import {
  localizePlanBadge,
  localizePlanDescription,
  localizePlanFeature,
  localizePlanName,
} from '../SubscriptionModal';

interface PricingPageProps {
  lang: Language;
}

type MatrixCell = boolean | { en: string; bn: string };

interface MatrixGroup {
  category: { en: string; bn: string };
  rows: Array<{
    feature: { en: string; bn: string };
    starter: MatrixCell;
    business: MatrixCell;
    pro: MatrixCell;
    enterprise: MatrixCell;
  }>;
}

const MATRIX_GROUPS: MatrixGroup[] = [
  {
    category: { en: 'Storefront & Branding', bn: 'স্টোরফ্রন্ট ও ব্র্যান্ডিং' },
    rows: [
      {
        feature: { en: 'Mobile-first storefront & themes', bn: 'মোবাইল-ফার্স্ট স্টোরফ্রন্ট ও থিম' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Free *.mastarstore.com subdomain', bn: 'ফ্রি *.mastarstore.com সাবডোমেইন' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Custom domain support (Business & Pro during testing)', bn: 'নিজস্ব কাস্টম ডোমেইন (টেস্টিংয়ে Business ও Pro)' },
        starter: false,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Remove "Powered by MASTAR" footer (open during testing)', bn: '"Powered by MASTAR" ফুটার রিমুভ (টেস্টিংয়ে খোলা)' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
    ],
  },
  {
    category: { en: 'Products & Orders', bn: 'পণ্য ও অর্ডার পরিচালনা' },
    rows: [
      {
        feature: { en: 'Product catalog capacity', bn: 'পণ্য তালিকা ধারণক্ষমতা' },
        starter: { en: 'Up to 100', bn: 'সর্বোচ্চ ১০০টি' },
        business: { en: 'Unlimited', bn: 'আনলিমিটেড' },
        pro: { en: 'Unlimited', bn: 'আনলিমিটেড' },
        enterprise: { en: 'Unlimited', bn: 'আনলিমিটেড' },
      },
      {
        feature: { en: 'CSV import/export & bulk actions', bn: 'CSV ইম্পোর্ট/এক্সপোর্ট ও বাল্ক অ্যাকশন' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Printable invoices & 80mm POS receipts', bn: 'প্রিন্টেবল ইনভয়েস ও ৮০মিমি POS রসিদ' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Return & refund management (open during testing)', bn: 'রিটার্ন ও রিফান্ড ম্যানেজমেন্ট (টেস্টিংয়ে খোলা)' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
    ],
  },
  {
    category: { en: 'Marketing & Pixels', bn: 'মার্কেটিং ও পিক্সেল ট্র্যাকিং' },
    rows: [
      {
        feature: { en: 'Landing page builder (open during testing)', bn: 'সিঙ্গেল-প্রোডাক্ট ল্যান্ডিং পেজ (টেস্টিংয়ে খোলা)' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Meta, TikTok, GA4 & GTM pixels (open during testing)', bn: 'Meta, TikTok, GA4 ও GTM পিক্সেল (টেস্টিংয়ে খোলা)' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Promo codes & flash sales (open during testing)', bn: 'প্রোমো কোড ও ফ্ল্যাশ সেল (টেস্টিংয়ে খোলা)' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
    ],
  },
  {
    category: { en: 'Payments & Couriers', bn: 'পেমেন্ট ও কুরিয়ার' },
    rows: [
      {
        feature: { en: 'COD, bKash, Nagad, Rocket & Bank', bn: 'COD, বিকাশ, নগদ, রকেট ও ব্যাংক' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Manual courier tracking & dispatch log', bn: 'ম্যানুয়াল কুরিয়ার ট্র্যাকিং ও ডিসপ্যাচ লগ' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Fraud phone blocklist', bn: 'ভুয়া অর্ডার ব্লকলিস্ট' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
    ],
  },
  {
    category: { en: 'Security & Support', bn: 'নিরাপত্তা ও সাপোর্ট' },
    rows: [
      {
        feature: { en: 'Tenant data isolation & HTTPS', bn: 'ডেটা আইসোলেশন ও HTTPS এনক্রিপশন' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Full JSON/CSV data export', bn: 'সম্পূর্ণ JSON/CSV ডেটা এক্সপোর্ট' },
        starter: true,
        business: true,
        pro: true,
        enterprise: true,
      },
      {
        feature: { en: 'Support level', bn: 'সাপোর্ট লেভেল' },
        starter: { en: 'Standard', bn: 'স্ট্যান্ডার্ড' },
        business: { en: 'Fast Email / Chat', bn: 'দ্রুত ইমেইল / চ্যাট' },
        pro: { en: 'Priority Founder', bn: 'প্রাইওরিটি ফাউন্ডার' },
        enterprise: { en: 'Dedicated SLA', bn: 'ডেডিকেটেড SLA' },
      },
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: {
      en: 'How does the 7-day free trial work?',
      bn: '৭ দিনের ফ্রি ট্রায়াল কীভাবে কাজ করে?',
    },
    a: {
      en: 'Create your store in under 5 minutes without entering any card or payment details. You get full access to explore your storefront, products, and order tools during the trial.',
      bn: 'কোনো কার্ড বা পেমেন্ট ছাড়াই ৫ মিনিটে স্টোর তৈরি করুন। ট্রায়াল সময়ে স্টোরফ্রন্ট, পণ্য ও অর্ডার ম্যানেজমেন্টের সব সুবিধা যাচাই করতে পারবেন।',
    },
  },
  {
    q: {
      en: 'Which payment methods do you accept for subscriptions?',
      bn: 'সাবস্ক্রিপশনের জন্য কোন পেমেন্ট মেথড গ্রহণ করেন?',
    },
    a: {
      en: 'Currently we accept manual verification via bKash, Nagad, and Rocket (with TrxID receipt submission inside your Billing dashboard). Automated payment gateways will be added seamlessly as they come online.',
      bn: 'বর্তমানে বিকাশ, নগদ ও রকেটের মাধ্যমে TrxID জমা দিয়ে পেমেন্ট যাচাই করা হয়। প্রতিটি পেমেন্টের জন্য বিলিং ড্যাশবোর্ডে প্রিন্টেবল রসিদ/ইনভয়েস পাওয়া যায়।',
    },
  },
  {
    q: {
      en: 'Can I switch plans or cancel anytime?',
      bn: 'আমি কি যেকোনো সময় প্ল্যান পরিবর্তন বা বাতিল করতে পারি?',
    },
    a: {
      en: 'Yes. You can upgrade, request a downgrade, or cancel at the end of your current billing cycle with no lock-in fees. Your data always remains exportable in JSON and CSV formats.',
      bn: 'হ্যাঁ। কোনো লক-ইন ছাড়াই যেকোনো সময় প্ল্যান আপগ্রেড, ডাউনগ্রেড বা বাতিলের অনুরোধ করতে পারবেন। আপনার ডেটা সবসময় JSON ও CSV ফরম্যাটে এক্সপোর্ট করা যাবে।',
    },
  },
  {
    q: {
      en: 'Are prices inclusive of VAT or additional taxes?',
      bn: 'দেখানো দামের সাথে কি ভ্যাট বা অতিরিক্ত চার্জ যুক্ত?',
    },
    a: {
      en: 'All prices are listed in Bangladeshi Taka (BDT ৳). Any applicable statutory VAT or tax required under Bangladesh law will be shown clearly on your billing receipt before payment confirmation.',
      bn: 'সকল মূল্য বাংলাদেশি টাকায় (BDT ৳) দেখানো হয়েছে। প্রযোজ্য কোনো সরকারি ভ্যাট/ট্যাক্স থাকলে পেমেন্টের আগেই আপনার বিলিং রসিদে স্পষ্টভাবে উল্লেখ করা হবে।',
    },
  },
  {
    q: {
      en: 'Who owns my customer list, products, and orders?',
      bn: 'আমার ক্রেতার তালিকা, পণ্য ও অর্ডারের মালিক কে?',
    },
    a: {
      en: 'You retain 100% ownership of all catalog, order, and customer data created on your MASTAR store. We never sell or share merchant data with competing sellers or ad networks.',
      bn: 'আপনার স্টোরের সব পণ্য, অর্ডার ও ক্রেতার তথ্যের ১০০% মালিক আপনি নিজেই। আমরা কখনো আপনার ডেটা তৃতীয় পক্ষের কাছে বিক্রি বা শেয়ার করি না।',
    },
  },
];

export function PricingPage({ lang }: PricingPageProps) {
  const isBn = lang === 'bn';
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSubscriptionPlans();
      setPlans(data.filter((p) => p.is_active !== false));
    } catch {
      setError('load_failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const sortedPlans = useMemo(
    () => [...plans].sort((a, b) => a.price - b.price),
    [plans]
  );

  const go = (path: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(path);
  };

  const renderCell = (cell: MatrixCell) => {
    if (cell === true) {
      return <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />;
    }
    if (cell === false) {
      return <Minus className="w-4 h-4 text-ink-muted/50 mx-auto" />;
    }
    return <span className="text-[12.5px] font-medium text-ink">{isBn ? cell.bn : cell.en}</span>;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-8 space-y-20">
      {/* Header + Billing Toggle */}
      <div className="max-w-2xl mx-auto text-center space-y-5">
        <p className="text-[12.5px] font-semibold text-accent uppercase tracking-wider">
          {isBn ? 'স্বচ্ছ প্রাইসিং' : 'Simple, transparent pricing'}
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {isBn ? 'আপনার ব্যবসার গতি অনুযায়ী প্ল্যান বেছে নিন' : 'Plans that scale with your store'}
        </h1>
        <p className="text-[15.5px] text-ink-secondary leading-relaxed">
          {isBn
            ? '৭ দিনের ফ্রি ট্রায়াল দিয়ে শুরু করুন। সকল মূল্য বাংলাদেশি টাকায় (BDT ৳)। প্রযোজ্য ভ্যাট/ট্যাক্স বিলিং রসিদে স্পষ্টভাবে উল্লেখ থাকবে।'
            : 'Start with a 7-day free trial. All prices are shown in Bangladeshi Taka (BDT ৳). Any applicable VAT/tax is disclosed prior to payment.'}
        </p>

        {/* Monthly / Yearly Toggle */}
        <div className="inline-flex items-center p-1 rounded-xl border border-border bg-surface shadow-xs">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`h-9 px-4 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
              cycle === 'monthly'
                ? 'bg-cta-bg text-cta-fg'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            {isBn ? 'মাসিক বিলিং' : 'Monthly'}
          </button>
          <button
            type="button"
            onClick={() => setCycle('yearly')}
            className={`h-9 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              cycle === 'yearly'
                ? 'bg-cta-bg text-cta-fg'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <span>{isBn ? 'বার্ষিক বিলিং' : 'Yearly'}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                cycle === 'yearly'
                  ? 'bg-emerald-400/20 text-emerald-200 dark:text-emerald-800 dark:bg-emerald-600/20'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {isBn ? '১৭% সাশ্রয়' : 'Save 17%'}
            </span>
          </button>
        </div>
        {cycle === 'yearly' && (
          <p className="text-[12px] text-ink-muted">
            {isBn
              ? 'বার্ষিক বিলিংয়ে ১২ মাসের সেবায় ১০ মাসের মূল্য প্রযোজ্য (২ মাস ফ্রি)।'
              : 'Annual billing gives you 12 months for the price of 10 (2 months free).'}
          </p>
        )}
      </div>

      {/* Live Plan Cards */}
      <div>
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-ink-muted">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="text-[13.5px]">
              {isBn ? 'লাইভ প্রাইসিং লোড হচ্ছে...' : 'Loading live plans...'}
            </p>
          </div>
        ) : error || sortedPlans.length === 0 ? (
          <div className="max-w-xl mx-auto rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-ink-muted mx-auto" />
            <div className="space-y-1.5">
              <h2 className="text-[16px] font-bold text-ink">
                {error === 'load_failed'
                  ? isBn
                    ? 'এই মুহূর্তে প্রাইসিং প্ল্যান লোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
                    : 'Could not load live pricing plans right now. Please try again.'
                  : isBn
                    ? 'এই মুহূর্তে কোনো সক্রিয় প্ল্যান পাওয়া যায়নি'
                    : 'No active plans are currently published'}
              </h2>
              <p className="text-[13.5px] text-ink-secondary">
                {isBn
                  ? 'সর্বশেষ প্রাইসিং জানতে পুনরায় চেষ্টা করুন অথবা আমাদের সেলস টিমের সাথে যোগাযোগ করুন।'
                  : 'Please retry or contact our sales team directly for current subscription pricing.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={loadPlans}
                className="h-9 px-4 rounded-lg border border-border bg-canvas hover:bg-surface-hover text-[13px] font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
              </button>
              <a
                href="/contact"
                onClick={go('/contact')}
                className="h-9 px-4 rounded-lg bg-cta-bg hover:bg-cta-hover text-cta-fg text-[13px] font-semibold inline-flex items-center"
              >
                {isBn ? 'সেলসে যোগাযোগ' : 'Contact sales'}
              </a>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {sortedPlans.map((plan) => {
              const isHighlighted =
                Boolean(plan.badge && plan.badge.trim()) ||
                (plan.code || '').toLowerCase() === 'business';
              const displayPrice =
                cycle === 'yearly' ? Math.round((plan.price * 10) / 12) : plan.price;
              const billedYearlyTotal = plan.price * 10;

              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 ${
                    isHighlighted
                      ? 'border-accent bg-surface ring-1 ring-accent/25 shadow-[var(--shadow-popover)]'
                      : 'border-border bg-surface'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-[18px] font-bold text-ink">
                          {localizePlanName(plan.name, lang)}
                        </h2>
                        {plan.badge && (
                          <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent-fg text-[11px] font-semibold shrink-0">
                            {localizePlanBadge(plan.badge, lang)}
                          </span>
                        )}
                      </div>
                      {plan.description && (
                        <p className="text-[13px] text-ink-secondary leading-relaxed">
                          {localizePlanDescription(plan.description, lang)}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-display text-3xl font-extrabold text-ink tabular-nums">
                          {formatTaka(displayPrice, lang)}
                        </span>
                        <span className="text-[12.5px] text-ink-muted">
                          {isBn ? '/ মাস' : '/ month'}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-ink-muted tabular-nums">
                        {cycle === 'yearly'
                          ? isBn
                            ? `${formatTaka(billedYearlyTotal, lang)} বার্ষিক বিল`
                            : `${formatTaka(billedYearlyTotal, lang)} billed annually`
                          : isBn
                            ? `${formatNumber(plan.duration_days || 30, lang)} দিনের বিলিং সাইকেল`
                            : `${plan.duration_days || 30}-day billing cycle`}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2 border-t border-border-subtle">
                      {(plan.features || []).map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-[13px] text-ink-secondary">
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{localizePlanFeature(feat, lang)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href="/signup"
                    onClick={go('/signup')}
                    className={`h-10 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                      isHighlighted
                        ? 'bg-cta-bg hover:bg-cta-hover text-cta-fg'
                        : 'border border-border bg-canvas hover:bg-surface-hover text-ink'
                    }`}
                  >
                    <span>{isBn ? 'ফ্রি ট্রায়াল শুরু' : 'Start 7-day trial'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              );
            })}

            {/* Enterprise Custom Tier */}
            <div className="rounded-2xl border border-border bg-surface-subtle p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <h2 className="font-display text-[18px] font-bold text-ink">
                    {isBn ? 'এন্টারপ্রাইজ' : 'Enterprise'}
                  </h2>
                  <p className="text-[13px] text-ink-secondary leading-relaxed">
                    {isBn
                      ? 'একাধিক ব্র্যান্ড, কাস্টম ইন্টিগ্রেশন এবং ডেডিকেটেড সাপোর্টের জন্য।'
                      : 'For multi-brand operators, custom integrations, and dedicated SLA support.'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-display text-3xl font-extrabold text-ink">
                    {isBn ? 'কাস্টম' : 'Custom'}
                  </p>
                  <p className="text-[11.5px] text-ink-muted">
                    {isBn ? 'প্রয়োজন অনুযায়ী কোটেশন' : 'Tailored to your order volume'}
                  </p>
                </div>
                <ul className="space-y-2.5 pt-2 border-t border-border-subtle text-[13px] text-ink-secondary">
                  {[
                    isBn ? 'একাধিক স্টোর ও হোয়াইট-লেবেল সেটআপ' : 'Multi-store & white-label setup',
                    isBn ? 'কাস্টম কুরিয়ার ও ERP ইন্টিগ্রেশন' : 'Custom courier & ERP workflows',
                    isBn ? 'ডেডিকেটেড অনবোর্ডিং ও SLA' : 'Dedicated onboarding & SLA',
                    isBn ? 'কাস্টম সিকিউরিটি রিভিউ' : 'Custom security review & DPA',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <a
                href="/contact"
                onClick={go('/contact')}
                className="h-10 rounded-xl border border-border bg-surface hover:bg-surface-hover text-ink text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>{isBn ? 'সেলসের সাথে কথা বলুন' : 'Contact sales'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Feature Comparison Matrix */}
      <section className="space-y-6">
        <div className="text-center space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
            {isBn ? 'ফিচার তুলনা' : 'Compare all features'}
          </h2>
          <p className="text-[14px] text-ink-secondary">
            {isBn
              ? 'প্রতিটি প্ল্যানে কী কী অন্তর্ভুক্ত রয়েছে বিস্তারিত দেখুন।'
              : 'Detailed breakdown across storefront, order ops, marketing, and security.'}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface-subtle text-[13px] font-bold text-ink">
                <th className="py-3.5 px-5 w-[38%]">{isBn ? 'ফিচার' : 'Feature'}</th>
                <th className="py-3.5 px-4 text-center">{isBn ? 'স্টার্টার' : 'Starter'}</th>
                <th className="py-3.5 px-4 text-center text-accent">{isBn ? 'বিজনেস' : 'Business'}</th>
                <th className="py-3.5 px-4 text-center">{isBn ? 'প্রো' : 'Pro'}</th>
                <th className="py-3.5 px-4 text-center">{isBn ? 'এন্টারপ্রাইজ' : 'Enterprise'}</th>
              </tr>
            </thead>
            <tbody>
              {MATRIX_GROUPS.map((group) => (
                <React.Fragment key={group.category.en}>
                  <tr className="bg-surface-subtle/60 border-y border-border-subtle">
                    <td
                      colSpan={5}
                      className="py-2.5 px-5 text-[11.5px] font-bold uppercase tracking-wider text-ink-muted"
                    >
                      {isBn ? group.category.bn : group.category.en}
                    </td>
                  </tr>
                  {group.rows.map((row) => (
                    <tr
                      key={row.feature.en}
                      className="border-b border-border-subtle last:border-b-0 text-[13px]"
                    >
                      <td className="py-3 px-5 text-ink-secondary">
                        {isBn ? row.feature.bn : row.feature.en}
                      </td>
                      <td className="py-3 px-4 text-center">{renderCell(row.starter)}</td>
                      <td className="py-3 px-4 text-center bg-accent-soft/20">{renderCell(row.business)}</td>
                      <td className="py-3 px-4 text-center">{renderCell(row.pro)}</td>
                      <td className="py-3 px-4 text-center">{renderCell(row.enterprise)}</td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="max-w-3xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
            {isBn ? 'সাধারণ প্রশ্নোত্তর (FAQ)' : 'Frequently asked questions'}
          </h2>
        </div>

        <div className="rounded-2xl border border-border bg-surface divide-y divide-border-subtle overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q.en}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  aria-expanded={expanded}
                  className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-surface-hover/60 transition-colors cursor-pointer"
                >
                  <span className="text-[14.5px] font-semibold text-ink">
                    {isBn ? item.q.bn : item.q.en}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-ink-muted shrink-0 transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <div className="px-5 sm:px-6 pb-5 text-[13.5px] text-ink-secondary leading-relaxed">
                    {isBn ? item.a.bn : item.a.en}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
