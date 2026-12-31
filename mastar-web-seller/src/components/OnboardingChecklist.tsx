import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  CreditCard,
  ExternalLink,
  Package,
  Palette,
  Share2,
  Truck,
  X,
} from 'lucide-react';
import { formatNumber } from '../lib/i18n';
import { getPublicStorefrontUrl } from '../lib/storeUrl';
import {
  AdminSection,
  getStorefrontSettings,
  Language,
  ProductRecord,
  StoreRecord,
} from '../types/mastar';

interface OnboardingChecklistProps {
  store: StoreRecord;
  products: ProductRecord[];
  lang: Language;
  onNavigate: (section: AdminSection) => void;
}

export function OnboardingChecklist({
  store,
  products,
  lang,
  onNavigate,
}: OnboardingChecklistProps) {
  const isBn = lang === 'bn';
  const dismissKey = `mastar_checklist_dismissed_${store.id}`;
  const sharedKey = `mastar_checklist_shared_${store.id}`;

  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(dismissKey) === '1';
    } catch {
      return false;
    }
  });
  const [shared, setShared] = useState(() => {
    try {
      return window.localStorage.getItem(sharedKey) === '1';
    } catch {
      return false;
    }
  });
  const [copied, setCopied] = useState(false);

  const storefrontSettings = getStorefrontSettings(store);
  const hasBranding = Boolean(store.logo_url && store.primary_color);
  const hasProduct = products.length > 0;
  const hasDelivery = Boolean(
    storefrontSettings.delivery_inside_dhaka !== undefined &&
      storefrontSettings.delivery_outside_dhaka !== undefined &&
      (storefrontSettings.delivery_time_inside ||
        storefrontSettings.delivery_inside_days ||
        (storefrontSettings.delivery_inside_dhaka || 0) > 0)
  );
  const hasPayments = Boolean(
    store.payment_config?.cod_enabled ||
      store.payment_config?.manual_mfs?.bkash_number ||
      store.payment_config?.manual_mfs?.nagad_number ||
      (store.payment_config?.mobile_banking_accounts || []).length > 0
  );

  const steps = [
    {
      id: 'brand',
      done: hasBranding,
      icon: Palette,
      title: isBn ? 'স্টোর লোগো ও ব্র্যান্ড কালার যুক্ত করুন' : 'Upload store logo & brand color',
      desc: isBn
        ? 'আপনার ব্র্যান্ডের পরিচয় তৈরি করতে লোগো ও প্রাইমারি কালার সেট করুন।'
        : 'Give your storefront a trusted identity with your logo and accent color.',
      cta: isBn ? 'ডিজাইন খুলুন' : 'Open Design',
      onClick: () => onNavigate('design'),
    },
    {
      id: 'product',
      done: hasProduct,
      icon: Package,
      title: isBn ? 'আপনার প্রথম পণ্য যুক্ত করুন' : 'Add your first product',
      desc: isBn
        ? 'একটি পণ্য তৈরি করুন অথবা CSV দিয়ে একসাথে তালিকা আপলোড করুন।'
        : 'Create a listing manually or upload products in bulk via CSV.',
      cta: isBn ? 'পণ্য যোগ করুন' : 'Add Product',
      onClick: () => onNavigate('products'),
    },
    {
      id: 'delivery',
      done: hasDelivery,
      icon: Truck,
      title: isBn ? 'ডেলিভারি চার্জ ও সময় নির্ধারণ করুন' : 'Set delivery charges & timelines',
      desc: isBn
        ? 'ঢাকা, ঢাকার বাইরে এবং কাস্টম এলাকার ডেলিভারি রেট কনফিগার করুন।'
        : 'Configure inside/outside Dhaka rates and estimated delivery days.',
      cta: isBn ? 'সেটিংসে যান' : 'Configure',
      onClick: () => onNavigate('payments'),
    },
    {
      id: 'payment',
      done: hasPayments,
      icon: CreditCard,
      title: isBn ? 'COD / বিকাশ / নগদ পেমেন্ট সেটআপ করুন' : 'Configure COD, bKash & Nagad payments',
      desc: isBn
        ? 'চেকআউটে ক্রেতারা কীভাবে পেমেন্ট করবে তা নির্ধারণ করুন।'
        : 'Enable Cash on Delivery or add your mobile banking numbers.',
      cta: isBn ? 'পেমেন্ট সেটআপ' : 'Open Payments',
      onClick: () => onNavigate('payments'),
    },
    {
      id: 'share',
      done: shared,
      icon: Share2,
      title: isBn ? 'লাইভ স্টোরফ্রন্ট লিংক শেয়ার করুন' : 'Share your live storefront link',
      desc: isBn
        ? 'লিংক কপি করে আপনার ফেসবুক পেজ, হোয়াটসঅ্যাপ বা বায়োতে দিন।'
        : 'Copy your store URL and post it on Facebook, Instagram, or WhatsApp.',
      cta: copied
        ? isBn
          ? 'কপি হয়েছে!'
          : 'Copied!'
        : isBn
          ? 'লিংক কপি করুন'
          : 'Copy Link',
      onClick: () => {
        const url = getPublicStorefrontUrl(store);
        try {
          void navigator.clipboard?.writeText(url);
        } catch {
          // ignore clipboard errors
        }
        setCopied(true);
        setShared(true);
        try {
          window.localStorage.setItem(sharedKey, '1');
        } catch {
          // ignore
        }
        setTimeout(() => setCopied(false), 2000);
      },
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const pct = Math.round((completedCount / steps.length) * 100);

  if (dismissed || completedCount === steps.length) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(dismissKey, '1');
    } catch {
      // ignore
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-[16px] font-bold text-ink">
              {isBn ? 'শুরু করার চেকলিস্ট' : 'Getting Started Checklist'}
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent-fg text-[11px] font-semibold tabular-nums">
              {formatNumber(completedCount, lang)}/{formatNumber(steps.length, lang)} {isBn ? 'সম্পন্ন' : 'complete'}
            </span>
          </div>
          <p className="text-[12.5px] text-ink-secondary">
            {isBn
              ? 'কয়েক মিনিটে আপনার দোকান লাইভ করতে নিচের ধাপগুলো সম্পন্ন করুন।'
              : 'Complete these quick steps to launch your storefront and receive your first order.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label={isBn ? 'চেকলিস্ট লুকান' : 'Dismiss checklist'}
          className="w-8 h-8 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Progress Bar */}
      <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
        <div
          className="h-full rounded-full bg-accent transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="divide-y divide-border-subtle border border-border-subtle rounded-xl overflow-hidden">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.id}
              className="px-4 py-3 bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                {step.done ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-ink-muted/60 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-[13.5px] font-semibold flex items-center gap-1.5 ${
                      step.done ? 'line-through text-ink-muted' : 'text-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <span>{step.title}</span>
                  </p>
                  <p className="text-[12px] text-ink-secondary">{step.desc}</p>
                </div>
              </div>

              <div className="pl-8 sm:pl-0 shrink-0 flex items-center gap-2">
                {step.id === 'share' && (
                  <a
                    href={getPublicStorefrontUrl(store)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-2.5 rounded-lg border border-border bg-canvas hover:bg-surface-hover text-[12px] font-medium text-ink-secondary inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>{isBn ? 'দেখুন' : 'View'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={step.onClick}
                  className={`h-8 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    step.done
                      ? 'border border-border bg-canvas text-ink-secondary hover:bg-surface-hover'
                      : 'bg-cta-bg hover:bg-cta-hover text-cta-fg'
                  }`}
                >
                  {step.id === 'share' && <Copy className="w-3 h-3" />}
                  <span>{step.cta}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
