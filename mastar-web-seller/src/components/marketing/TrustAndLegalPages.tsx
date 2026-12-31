import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Globe,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  AUP_SECTIONS,
  COOKIE_SECTIONS,
  DPA_SECTIONS,
  PRIVACY_SECTIONS,
  PolicySectionItem,
  SELLER_TERMS_SECTIONS,
} from '../../lib/policies';
import { navigate } from '../../lib/router';
import { supabase } from '../../lib/supabase';
import { Language } from '../../types/mastar';

interface LegalDocPageProps {
  lang: Language;
  badge: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  sections: PolicySectionItem[];
}

function LegalDocPage({
  lang,
  badge,
  title,
  subtitle,
  updatedAt,
  sections,
}: LegalDocPageProps) {
  const isBn = lang === 'bn';
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-10">
      <header className="space-y-3 border-b border-border pb-8">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-accent-soft text-accent-fg text-[11.5px] font-semibold">
          {badge}
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
          {title}
        </h1>
        <p className="text-[15px] text-ink-secondary leading-relaxed">{subtitle}</p>
        <p className="text-[12px] text-ink-muted">
          {isBn ? 'সর্বশেষ হালনাগাদ:' : 'Last updated:'} {updatedAt}
        </p>
      </header>

      <div className="space-y-4">
        {sections.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.enTitle}
              className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-2.5"
            >
              <div className="flex items-center gap-3">
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${sec.iconTint}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <h2 className="font-display text-[16px] font-bold text-ink">
                  {isBn ? sec.bnTitle : sec.enTitle}
                </h2>
              </div>
              <p className="text-[14px] text-ink-secondary leading-relaxed pl-11">
                {isBn ? sec.bnBody : sec.enBody}
              </p>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function TermsPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  return (
    <LegalDocPage
      lang={lang}
      badge={isBn ? 'লিগ্যাল' : 'Legal'}
      title={isBn ? 'ব্যবহারের শর্তাবলী ও নীতিমালা' : 'Terms of Service'}
      subtitle={
        isBn
          ? 'MASTAR প্ল্যাটফর্মে অনলাইন দোকান পরিচালনা করার জন্য সকল সেলারের জন্য প্রযোজ্য শর্তাবলী।'
          : 'The terms governing merchant accounts, storefronts, prohibited goods, and order fulfillment on MASTAR.'
      }
      updatedAt={isBn ? '২০২৬' : '2026'}
      sections={SELLER_TERMS_SECTIONS}
    />
  );
}

export function PrivacyPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  return (
    <LegalDocPage
      lang={lang}
      badge={isBn ? 'প্রাইভেসি' : 'Privacy'}
      title={isBn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
      subtitle={
        isBn
          ? 'আমরা কীভাবে মার্চেন্ট ও ক্রেতার তথ্য সংগ্রহ, সুরক্ষা ও সংরক্ষণ করি।'
          : 'How MASTAR collects, protects, and handles merchant and storefront data.'
      }
      updatedAt={isBn ? '২০২৬' : '2026'}
      sections={PRIVACY_SECTIONS}
    />
  );
}

export function DpaPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  return (
    <LegalDocPage
      lang={lang}
      badge="DPA"
      title={isBn ? 'ডেটা প্রসেসিং অ্যাগ্রিমেন্ট (DPA)' : 'Data Processing Agreement'}
      subtitle={
        isBn
          ? 'মার্চেন্ট ও MASTAR-এর মধ্যে ক্রেতার ডেটা প্রক্রিয়াকরণের দায়িত্ব ও নিরাপত্তা মানদণ্ড।'
          : 'Roles, safeguards, and retention commitments for buyer data processed on behalf of merchants.'
      }
      updatedAt={isBn ? '২০২৬' : '2026'}
      sections={DPA_SECTIONS}
    />
  );
}

export function AupPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  return (
    <LegalDocPage
      lang={lang}
      badge={isBn ? 'পলিসি' : 'Policy'}
      title={isBn ? 'গ্রহণযোগ্য ব্যবহারের নীতিমালা (AUP)' : 'Acceptable Use Policy'}
      subtitle={
        isBn
          ? 'প্ল্যাটফর্মটি নিরাপদ রাখতে নিষিদ্ধ কার্যক্রম ও পণ্যের তালিকা।'
          : 'Prohibited products, behaviors, and technical misuse rules that keep MASTAR safe for everyone.'
      }
      updatedAt={isBn ? '২০২৬' : '2026'}
      sections={AUP_SECTIONS}
    />
  );
}

export function CookiesPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  return (
    <LegalDocPage
      lang={lang}
      badge={isBn ? 'কুকিজ' : 'Cookies'}
      title={isBn ? 'কুকি ও স্টোরেজ নীতিমালা' : 'Cookie & Storage Policy'}
      subtitle={
        isBn
          ? 'আমরা কেবল প্রয়োজনীয় সেশন, ভাষা এবং থিম পছন্দ সংরক্ষণের জন্য ব্রাউজার স্টোরেজ ব্যবহার করি।'
          : 'Transparency into browser storage used on MASTAR marketing pages and merchant storefronts.'
      }
      updatedAt={isBn ? '২০২৬' : '2026'}
      sections={COOKIE_SECTIONS}
    />
  );
}

export function SecurityPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  const cards = [
    {
      icon: ShieldCheck,
      title: isBn ? 'মাল্টি-টেন্যান্ট ডেটা আইসোলেশন' : 'Multi-Tenant Data Isolation',
      body: isBn
        ? 'প্রতিটি স্টোরের পণ্য, অর্ডার ও ক্রেতার তথ্য রো-লেভেল অ্যাক্সেস কন্ট্রোল দিয়ে আলাদাভাবে সুরক্ষিত থাকে — কোনো স্টোর অন্য স্টোরের ডেটা দেখতে পারে না।'
        : 'Row-level access policies isolate every store’s catalog, orders, and buyer records so no merchant can read or modify another tenant’s data.',
    },
    {
      icon: Lock,
      title: isBn ? 'এনক্রিপ্টেড অথেন্টিকেশন ও ট্রান্সপোর্ট' : 'Encrypted Auth & Transport',
      body: isBn
        ? 'সব ট্রাফিক HTTPS/TLS এনক্রিপ্টেড। পাসওয়ার্ড কখনো প্লেইন টেক্সটে রাখা হয় না এবং সেশন টোকেন নিরাপদে পরিচালনা করা হয়।'
        : 'All connections are secured over HTTPS/TLS. Passwords are never stored in plain text, and authentication uses industry-standard encrypted sessions.',
    },
    {
      icon: CreditCard,
      title: isBn ? 'নিরাপদ পেমেন্ট ও TrxID যাচাই' : 'Safe Payment Verification',
      body: isBn
        ? 'আমরা কোনো কার্ড নম্বর বা মোবাইল ব্যাংকিং পিন সংরক্ষণ করি না। পেমেন্ট যাচাই শুধুমাত্র প্রেরকের নম্বর ও TrxID-এর ভিত্তিতে সম্পন্ন হয়।'
        : 'MASTAR never collects or stores MFS PINs or raw card numbers. Manual bKash/Nagad/Rocket verification uses only reference TrxID records.',
    },
    {
      icon: Server,
      title: isBn ? 'স্বচ্ছ ডেটা মালিকানা ও এক্সপোর্ট' : 'Data Ownership & Portability',
      body: isBn
        ? 'আপনি যেকোনো সময় অ্যাকাউন্ট সেটিংস থেকে আপনার সম্পূর্ণ স্টোর ডেটা JSON বা CSV ফরম্যাটে এক্সপোর্ট করতে পারবেন।'
        : 'Export your complete product catalog, order ledger, and customer list in JSON or CSV anytime directly from Account Settings.',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-12">
      <div className="max-w-2xl space-y-3">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11.5px] font-semibold">
          {isBn ? 'ট্রাস্ট সেন্টার' : 'Trust Center'}
        </span>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {isBn ? 'নিরাপত্তা ও ডেটা সুরক্ষা সবার আগে' : 'Security & trust by default'}
        </h1>
        <p className="text-[15.5px] text-ink-secondary leading-relaxed">
          {isBn
            ? 'MASTAR-এ আপনার ব্যবসা ও ক্রেতার ব্যক্তিগত তথ্যের নিরাপত্তা আমাদের সর্বোচ্চ অগ্রাধিকার।'
            : 'How we protect merchant accounts, isolate storefront data, and handle responsible security disclosures.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.title} className="rounded-2xl border border-border bg-surface p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent-fg flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="font-display text-[17px] font-bold text-ink">{c.title}</h2>
              <p className="text-[13.5px] text-ink-secondary leading-relaxed">{c.body}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border bg-surface-subtle p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-display text-[16px] font-bold text-ink">
            {isBn ? 'নিরাপত্তা দুর্বলতা রিপোর্ট করুন' : 'Responsible vulnerability disclosure'}
          </h3>
          <p className="text-[13.5px] text-ink-secondary">
            {isBn
              ? 'কোনো নিরাপত্তা ত্রুটি খুঁজে পেলে অনুগ্রহ করে আমাদের সিকিউরিটি টিমকে সরাসরি জানান।'
              : 'If you discover a security issue, please email our team directly so we can investigate promptly.'}
          </p>
        </div>
        <a
          href="mailto:security@mastarstore.com"
          className="h-10 px-4 rounded-xl bg-cta-bg hover:bg-cta-hover text-cta-fg text-[13px] font-semibold inline-flex items-center gap-2 shrink-0"
        >
          <Mail className="w-4 h-4" />
          <span>security@mastarstore.com</span>
        </a>
      </div>
    </div>
  );
}

type CheckState = 'checking' | 'operational' | 'degraded';

export function StatusPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  const [apiStatus, setApiStatus] = useState<{ state: CheckState; latencyMs: number | null }>({
    state: 'checking',
    latencyMs: null,
  });
  const [dataStatus, setDataStatus] = useState<{ state: CheckState; latencyMs: number | null }>({
    state: 'checking',
    latencyMs: null,
  });
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  const runChecks = useCallback(async () => {
    setApiStatus({ state: 'checking', latencyMs: null });
    setDataStatus({ state: 'checking', latencyMs: null });

    const apiStart = performance.now();
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const latency = Math.round(performance.now() - apiStart);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
        setApiStatus({ state: body?.ok === true ? 'operational' : 'degraded', latencyMs: latency });
      } else {
        setApiStatus({ state: 'degraded', latencyMs: latency });
      }
    } catch {
      setApiStatus({ state: 'degraded', latencyMs: null });
    }

    const dbStart = performance.now();
    try {
      const { error } = await supabase
        .from('platform_settings')
        .select('id')
        .limit(1);
      const latency = Math.round(performance.now() - dbStart);
      if (error) {
        setDataStatus({ state: 'degraded', latencyMs: latency });
      } else {
        setDataStatus({ state: 'operational', latencyMs: latency });
      }
    } catch {
      setDataStatus({ state: 'degraded', latencyMs: null });
    }

    setCheckedAt(new Date());
  }, []);

  useEffect(() => {
    void runChecks();
  }, [runChecks]);

  const allOk = apiStatus.state === 'operational' && dataStatus.state === 'operational';
  const anyChecking = apiStatus.state === 'checking' || dataStatus.state === 'checking';

  const services = [
    {
      name: isBn ? 'সেলার ড্যাশবোর্ড ও ওয়েব অ্যাপ' : 'Seller Dashboard & Web App',
      status: { state: 'operational' as CheckState, latencyMs: null },
    },
    {
      name: isBn ? 'স্টোরফ্রন্ট API সার্ভিস' : 'Storefront API Service (/api/health)',
      status: apiStatus,
    },
    {
      name: isBn ? 'ডেটাবেজ ও ক্যাটালগ রিড সার্ভিস' : 'Database & Catalog Read Service',
      status: dataStatus,
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-accent uppercase tracking-wider">
            <Activity className="w-4 h-4" />
            <span>{isBn ? 'সিস্টেম স্ট্যাটাস' : 'System Status'}</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold text-ink">
            {anyChecking
              ? isBn
                ? 'সিস্টেম চেক করা হচ্ছে...'
                : 'Checking live systems...'
              : allOk
                ? isBn
                  ? 'সব সিস্টেম সচল রয়েছে'
                  : 'All systems operational'
                : isBn
                  ? 'কিছু সেবায় বিলম্ব বা সমস্যা দেখা যাচ্ছে'
                  : 'Partial service degradation detected'}
          </h1>
          {checkedAt && (
            <p className="text-[12.5px] text-ink-muted">
              {isBn ? 'সর্বশেষ যাচাই:' : 'Last checked:'} {checkedAt.toLocaleTimeString()}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={runChecks}
          className="h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-[13px] font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${anyChecking ? 'animate-spin' : ''}`} />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      <div className="rounded-2xl border border-border bg-surface divide-y divide-border-subtle overflow-hidden">
        {services.map((svc) => {
          const st = svc.status.state;
          return (
            <div key={svc.name} className="px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-[14px] font-semibold text-ink">{svc.name}</p>
                {svc.status.latencyMs !== null && (
                  <p className="text-[11.5px] text-ink-muted tabular-nums">
                    {svc.status.latencyMs} ms
                  </p>
                )}
              </div>
              <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold shrink-0">
                {st === 'checking' ? (
                  <>
                    <Loader2 className="w-4 h-4 text-ink-muted animate-spin" />
                    <span className="text-ink-muted">{isBn ? 'চেক হচ্ছে' : 'Checking'}</span>
                  </>
                ) : st === 'operational' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">
                      {isBn ? 'সচল' : 'Operational'}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span className="text-rose-700 dark:text-rose-300">
                      {isBn ? 'অনুপলব্ধ' : 'Unavailable'}
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ChangelogPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  const entries = [
    {
      date: isBn ? 'ডিসেম্বর ২০২৬' : 'December 2026',
      tag: isBn ? 'রিলিজ' : 'Release',
      title: isBn
        ? 'পাবলিক SaaS সাইট, বিলিং ইনভয়েস এবং CSV ইম্পোর্ট/এক্সপোর্ট'
        : 'Public SaaS site, Billing Invoices & Bulk CSV Operations',
      items: isBn
        ? [
            'নতুন মার্কেটিং হোমপেজ, লাইভ প্রাইসিং, ডকস, সিকিউরিটি, স্ট্যাটাস ও লিগ্যাল পেজ।',
            'অ্যাকাউন্ট রিকভারি: Forgot Password ও Google SSO লগইন সাপোর্ট।',
            'ডেডিকেটেড Plan & Billing ভিউ: ইউসেজ মিটার, পেমেন্ট হিস্ট্রি ও প্রিন্টেবল রসিদ।',
            'পণ্য ও অর্ডারের জন্য CSV এক্সপোর্ট, প্রোডাক্ট CSV ইম্পোর্ট এবং বাল্ক অ্যাকশন।',
            'স্টোর ডেটা পোর্টেবিলিটি: JSON ও CSV ফরম্যাটে পূর্ণ ব্যাকআপ এক্সপোর্ট।',
          ]
        : [
            'New public homepage, live /pricing page, /docs, /security, /status, and standalone legal pages.',
            'Account recovery upgrades: Forgot Password flow, password reset screen, and Google SSO option.',
            'Dedicated Plan & Billing view with usage meters, request history ledger, and printable invoices.',
            'Bulk CSV import/export for products, CSV export for orders, and multi-select bulk actions.',
            'Full store data export (JSON & CSV) plus Account Deletion request flow in Account Settings.',
          ],
    },
    {
      date: isBn ? 'নভেম্বর ২০২৬' : 'November 2026',
      tag: isBn ? 'উন্নতি' : 'Improvement',
      title: isBn
        ? 'দ্বিভাষিক ইন্টারফেস ও মাল্টি-টেন্যান্ট পারফরম্যান্স আপডেট'
        : 'Bilingual EN/BN polish & multi-tenant storefront performance',
      items: isBn
        ? [
            'সকল সেলার ও কাস্টমার ভিউতে পূর্ণ বাংলা ও ইংরেজি সাপোর্ট।',
            'ভ্যারিয়েন্ট ট্রি, ল্যান্ডিং পেজ বান্ডেল ও POS রসিদ প্রিন্টিং উন্নতি।',
            'সুরক্ষিত রো-লেভেল ডেটা আইসোলেশন ও স্টোরেজ হার্ডেনিং।',
          ]
        : [
            'Refined English and Bangla typography and light/dark contrast across merchant screens.',
            'Improved nested product variants, landing page bundles, and 80mm thermal POS receipts.',
            'Strengthened row-level tenant isolation and server-side validation.',
          ],
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-10">
      <header className="space-y-2 border-b border-border pb-6">
        <p className="text-[12.5px] font-semibold text-accent uppercase tracking-wider">
          {isBn ? 'চেঞ্জলগ' : 'Changelog'}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ink">
          {isBn ? 'সর্বশেষ আপডেট ও রিলিজ নোট' : 'Product updates & release notes'}
        </h1>
      </header>

      <div className="space-y-8">
        {entries.map((entry) => (
          <article key={entry.title} className="rounded-2xl border border-border bg-surface p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[12px]">
              <span className="font-mono font-medium text-ink-muted">{entry.date}</span>
              <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent-fg font-semibold">
                {entry.tag}
              </span>
            </div>
            <h2 className="font-display text-[19px] font-bold text-ink">{entry.title}</h2>
            <ul className="space-y-2 text-[14px] text-ink-secondary list-disc pl-5">
              {entry.items.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}

export function DocsPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const timer = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  const guides = [
    {
      icon: BookOpen,
      id: 'guides',
      title: isBn ? '১. ৫ মিনিটে স্টোর চালু করুন' : '1. Launch your store in 5 minutes',
      steps: isBn
        ? [
            'সাইন আপ করে আপনার স্টোরের নাম, সাবডোমেইন এবং ক্যাটাগরি নির্বাচন করুন।',
            'Design থেকে লোগো, ব্র্যান্ড কালার এবং হিরো ব্যানার আপলোড করুন।',
            'Products থেকে প্রথম পণ্য যুক্ত করুন অথবা CSV দিয়ে একসাথে ইম্পোর্ট করুন।',
            'পাবলিক স্টোরফ্রন্ট লিংক কপি করে ফেসবুক পেজ বা কাস্টমারদের সাথে শেয়ার করুন।',
          ]
        : [
            'Sign up and pick your store name, *.mastarstore.com subdomain, and category.',
            'Open Design to upload your logo, set brand colors, and configure hero banners.',
            'Add products individually or upload in bulk using the CSV Import template.',
            'Share your live storefront link on Facebook, Instagram, and WhatsApp.',
          ],
    },
    {
      icon: CreditCard,
      id: 'payments',
      title: isBn ? '২. COD, বিকাশ ও নগদ সেটআপ' : '2. Configure COD, bKash & Nagad',
      steps: isBn
        ? [
            'Payments সেকশনে গিয়ে Cash on Delivery বা Advance MFS চালু করুন।',
            'আপনার পার্সোনাল/মার্চেন্ট বিকাশ, নগদ বা রকেট নম্বর ও নির্দেশনা লিখুন।',
            'ঢাকা ও ঢাকার বাইরের ডেলিভারি চার্জ ও আনুমানিক সময় নির্ধারণ করুন।',
          ]
        : [
            'Open Payments to enable Cash on Delivery, bKash, Nagad, Rocket, or Bank transfers.',
            'Enter your payment numbers and clear instructions shown to buyers at checkout.',
            'Configure inside/outside Dhaka and custom area delivery charges.',
          ],
    },
    {
      icon: Truck,
      id: 'integrations',
      title: isBn ? '৩. কুরিয়ার, পিক্সেল ও কাস্টম ডোমেইন' : '3. Couriers, Pixels & Custom Domains',
      steps: isBn
        ? [
            'Marketing & Policies সেকশনে আপনার Meta Pixel, TikTok Pixel, GA4 বা GTM ID যুক্ত করুন।',
            'Payments সেকশনে Steadfast, Pathao বা RedX কনফিগার করে অর্ডারে ম্যানুয়াল ট্র্যাকিং/কনসাইনমেন্ট আইডি লগ করুন।',
            'কাস্টম ডোমেইন যুক্ত করতে CNAME/A রেকর্ড আপডেট করে সাপোর্টে জানান।',
          ]
        : [
            'Paste your Meta Pixel, TikTok Pixel, GA4, or GTM container ID under Marketing & Policies.',
            'Configure Steadfast, Pathao, or RedX in Payments, then log consignment/tracking IDs from Orders (manual dispatch during beta).',
            'For custom domains, point your DNS record and reach out to support for verification.',
          ],
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-12">
      <header className="space-y-3 max-w-2xl">
        <p className="text-[12.5px] font-semibold text-accent uppercase tracking-wider">
          {isBn ? 'ডকুমেন্টেশন ও গাইড' : 'Documentation'}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ink">
          {isBn ? 'MASTAR কুইক-স্টার্ট গাইড' : 'Getting started with MASTAR'}
        </h1>
        <p className="text-[15px] text-ink-secondary">
          {isBn
            ? 'স্টোর সেটআপ, পেমেন্ট কনফিগারেশন ও মার্কেটিং ইন্টিগ্রেশনের ধাপে ধাপে নির্দেশিকা।'
            : 'Step-by-step guides to launch your storefront, accept local payments, and connect tracking pixels.'}
        </p>
      </header>

      <div className="space-y-5">
        {guides.map((g) => {
          const Icon = g.icon;
          return (
            <section
              key={g.id}
              id={g.id}
              className="scroll-mt-24 rounded-2xl border border-border bg-surface p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-accent-soft text-accent-fg flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <h2 className="font-display text-[17px] font-bold text-ink">{g.title}</h2>
              </div>
              <ol className="space-y-2 text-[14px] text-ink-secondary list-decimal pl-5">
                {g.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border bg-surface-subtle p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Globe className="w-5 h-5 text-accent shrink-0" />
          <p className="text-[13.5px] text-ink-secondary">
            {isBn
              ? 'আরও সাহায্যের প্রয়োজন? আমাদের টিমের সাথে সরাসরি কথা বলুন।'
              : 'Need hands-on onboarding help? Our team is happy to walk you through setup.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/contact')}
          className="h-9 px-4 rounded-lg bg-cta-bg hover:bg-cta-hover text-cta-fg text-[13px] font-semibold shrink-0 cursor-pointer"
        >
          {isBn ? 'যোগাযোগ করুন' : 'Contact support'}
        </button>
      </div>
    </div>
  );
}

export function ContactPage({ lang }: { lang: Language }) {
  const isBn = lang === 'bn';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [storeName, setStoreName] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError(
        isBn
          ? 'অনুগ্রহ করে নাম, ইমেইল এবং আপনার বার্তা লিখুন।'
          : 'Please fill in your name, email address, and message.'
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(
        isBn
          ? 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।'
          : 'Please enter a valid email address.'
      );
      return;
    }

    // Open user's email client with prefilled inquiry so no message is silently dropped
    const subject = encodeURIComponent(
      `[MASTAR Inquiry] ${storeName.trim() || name.trim()}`
    );
    const body = encodeURIComponent(
      `Name: ${name.trim()}\nEmail: ${email.trim()}\nStore: ${storeName.trim() || 'N/A'}\n\n${message.trim()}`
    );
    window.location.href = `mailto:support@mastarstore.com?subject=${subject}&body=${body}`;
    setSubmitted(true);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 md:grid-cols-12 gap-10">
      <div className="md:col-span-5 space-y-5">
        <p className="text-[12.5px] font-semibold text-accent uppercase tracking-wider">
          {isBn ? 'যোগাযোগ ও ডেমো' : 'Contact Sales & Support'}
        </p>
        <h1 className="font-display text-3xl font-extrabold text-ink">
          {isBn ? 'আমাদের টিমের সাথে কথা বলুন' : 'Let’s get your store live'}
        </h1>
        <p className="text-[14.5px] text-ink-secondary leading-relaxed">
          {isBn
            ? 'ডেমো বুক করতে, এন্টারপ্রাইজ প্ল্যান সম্পর্কে জানতে অথবা স্টোর সেটআপে সাহায্যের জন্য আমাদের ইমেইল করুন।'
            : 'Book a live walkthrough, discuss enterprise volume pricing, or ask anything about migrating your shop to MASTAR.'}
        </p>
        <div className="space-y-3 pt-2 text-[13.5px]">
          <div className="flex items-center gap-2.5 text-ink-secondary">
            <Mail className="w-4 h-4 text-accent shrink-0" />
            <a href="mailto:support@mastarstore.com" className="hover:text-ink font-medium">
              support@mastarstore.com
            </a>
          </div>
          <div className="flex items-center gap-2.5 text-ink-secondary">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <a href="mailto:security@mastarstore.com" className="hover:text-ink font-medium">
              security@mastarstore.com
            </a>
          </div>
        </div>
      </div>

      <div className="md:col-span-7">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-surface p-6 sm:p-8 space-y-4"
        >
          {submitted && (
            <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/30 text-[13px] text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isBn
                  ? 'আপনার ইমেইল অ্যাপ খোলা হয়েছে। সরাসরি মেইল পাঠাতে পারেন: support@mastarstore.com'
                  : 'Your email client has been opened with your inquiry. You can also email support@mastarstore.com directly.'}
              </span>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/30 text-[13px] text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[12.5px] font-medium text-ink-secondary">
                {isBn ? 'আপনার নাম *' : 'Your name *'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isBn ? 'যেমন: রাহাত আহমেদ' : 'Rahat Ahmed'}
                className="w-full h-10 px-3 rounded-lg border border-border bg-canvas text-[13.5px] text-ink"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12.5px] font-medium text-ink-secondary">
                {isBn ? 'ইমেইল ঠিকানা *' : 'Work email *'}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourstore.com"
                className="w-full h-10 px-3 rounded-lg border border-border bg-canvas text-[13.5px] text-ink"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[12.5px] font-medium text-ink-secondary">
              {isBn ? 'স্টোর / ব্র্যান্ডের নাম' : 'Store or brand name'}
            </label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder={isBn ? 'ঐচ্ছিক' : 'Optional'}
              className="w-full h-10 px-3 rounded-lg border border-border bg-canvas text-[13.5px] text-ink"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12.5px] font-medium text-ink-secondary">
              {isBn ? 'কীভাবে সাহায্য করতে পারি? *' : 'How can we help? *'}
            </label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                isBn
                  ? 'আপনার ব্যবসার ধরন, মাসিক অর্ডার সংখ্যা বা প্রশ্ন লিখুন...'
                  : 'Tell us about your store, order volume, or demo request...'
              }
              className="w-full p-3 rounded-lg border border-border bg-canvas text-[13.5px] text-ink resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-cta-bg hover:bg-cta-hover text-cta-fg text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{isBn ? 'বার্তা পাঠান' : 'Send inquiry'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
