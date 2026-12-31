import React from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Code2,
  CreditCard,
  Globe,
  Layers,
  LayoutTemplate,
  Lock,
  Palette,
  ShieldCheck,
  Smartphone,
  Truck,
  Webhook,
} from 'lucide-react';
import { navigate } from '../../lib/router';
import { Language } from '../../types/mastar';

interface LandingPageProps {
  lang: Language;
}

export function LandingPage({ lang }: LandingPageProps) {
  const isBn = lang === 'bn';

  const go = (path: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(path);
  };

  const pillars = [
    {
      icon: Palette,
      title: isBn ? 'ব্র্যান্ডেড মাল্টি-টেন্যান্ট স্টোরফ্রন্ট' : 'Branded Multi-Tenant Storefront',
      desc: isBn
        ? 'আপনার নিজস্ব লোগো, কালার, হিরো ব্যানার ও কাস্টম সেকশনসহ দ্রুত মোবাইল-ফার্স্ট স্টোর চালু করুন — কোনো কোডিং ছাড়াই।'
        : 'Launch a mobile-first storefront with your own logo, brand colors, hero banners, and custom sections — zero coding required.',
      bullets: isBn
        ? ['কাস্টম সাবডোমেইন ও নিজস্ব ডোমেইন', 'সার্চ, ফিল্টার ও স্মুথ কার্ট অভিজ্ঞতা']
        : ['Custom subdomain & your own domain', 'Instant search, filters & smooth cart'],
    },
    {
      icon: Truck,
      title: isBn ? 'অর্ডার লাইফসাইকেল, কুরিয়ার ও ফ্রড প্রোটেকশন' : 'Order Lifecycle, Courier & Fraud Shield',
      desc: isBn
        ? 'পেন্ডিং থেকে ডেলিভারি পর্যন্ত প্রতিটি ধাপ ট্র্যাক করুন, Steadfast/Pathao/RedX কানেক্ট করুন এবং ভুয়া অর্ডারকারী ব্লক করুন।'
        : 'Manage every order from confirmation to delivery, connect Steadfast/Pathao/RedX, and block repeat fake-order numbers.',
      bullets: isBn
        ? ['১২-ঘণ্টা অটো-কনফার্ম ও POS রসিদ', 'বাল্ক স্ট্যাটাস আপডেট ও CSV এক্সপোর্ট']
        : ['Printable invoices & 80mm POS receipts', 'Bulk actions & CSV import/export'],
    },
    {
      icon: CreditCard,
      title: isBn ? 'বাংলাদেশের সব পেমেন্ট মেথড প্রস্তুত' : 'Payments Built for Bangladesh',
      desc: isBn
        ? 'ক্যাশ অন ডেলিভারি (COD), বিকাশ, নগদ, রকেট, উপায় ও ব্যাংক ট্রান্সফার — TrxID ভেরিফিকেশনসহ সব এক জায়গায়।'
        : 'Support Cash on Delivery (COD), bKash, Nagad, Rocket, Upay, and bank transfers with built-in TrxID verification.',
      bullets: isBn
        ? ['এলাকাভিত্তিক ডেলিভারি চার্জ কনফিগার', 'অ্যাডভান্স পেমেন্ট ও ডিসকাউন্ট রুল']
        : ['Area-based delivery charge rules', 'Advance payment & promo discounts'],
    },
    {
      icon: LayoutTemplate,
      title: isBn ? 'হাই-কনভার্টিং ল্যান্ডিং পেজ ও পিক্সেল' : 'Landing Pages & Pixel Tracking',
      desc: isBn
        ? 'ফেসবুক বা টিকটক বিজ্ঞাপনের জন্য সিঙ্গেল-প্রোডাক্ট ল্যান্ডিং পেজ তৈরি করুন এবং Meta, TikTok ও GA4 পিক্সেল যুক্ত করুন।'
        : 'Build focused single-product campaign pages for Facebook/TikTok ads with built-in Meta, TikTok, GA4, and GTM tracking.',
      bullets: isBn
        ? ['বান্ডেল প্যাকেজ ও FAQ সেকশন', 'কাস্টম লিংক ও কনভার্শন ট্র্যাকিং']
        : ['Bundle packages & FAQ builder', 'Shareable campaign URLs & analytics'],
    },
    {
      icon: Smartphone,
      title: isBn ? 'দ্বিভাষিক (EN/BN) ও মোবাইল-ফার্স্ট অপারেশন' : 'Bilingual EN/BN & Mobile-First Ops',
      desc: isBn
        ? 'বাংলা ও ইংরেজি — উভয় ভাষায় এবং লাইট/ডার্ক মোডে ফোন বা ডেস্কটপ থেকে সহজেই আপনার পুরো ব্যবসা পরিচালনা করুন।'
        : 'Run your entire business comfortably in English or Bangla across mobile and desktop with full Light & Dark mode.',
      bullets: isBn
        ? ['রিয়েল-টাইম অর্ডার নোটিফিকেশন', 'কাস্টমার চ্যাট ও রিভিউ মডারেশন']
        : ['Real-time order & message alerts', 'Live buyer chat & review management'],
    },
  ];

  const proofHighlights = [
    {
      label: isBn ? 'সেটআপ সময়' : 'Setup Time',
      value: isBn ? '< ৫ মিনিট' : '< 5 min',
      sub: isBn ? 'সাইন আপ থেকে লাইভ স্টোর' : 'From signup to live storefront',
    },
    {
      label: isBn ? 'পেমেন্ট সাপোর্ট' : 'Local Payments',
      value: 'COD · bKash · Nagad',
      sub: isBn ? 'রকেট ও ব্যাংক ট্রান্সফারসহ' : 'Plus Rocket, Upay & Bank',
    },
    {
      label: isBn ? 'ফ্রি ট্রায়াল' : 'Free Trial',
      value: isBn ? '৭ দিন' : '7 Days',
      sub: isBn ? 'কোনো কার্ডের প্রয়োজন নেই' : 'No card required to start',
    },
    {
      label: isBn ? 'ডেটা নিরাপত্তা' : 'Tenant Isolation',
      value: isBn ? '১০০% আলাদা' : 'Isolated',
      sub: isBn ? 'প্রতিটি স্টোরের ডেটা সুরক্ষিত' : 'Encrypted per-store data',
    },
  ];

  const stories = [
    {
      quote: isBn
        ? '“আগে ফেসবুক ইনবক্সে অর্ডার নোট করতে গিয়ে অনেক অর্ডার মিস হতো। এখন এক ড্যাশবোর্ডে সব অর্ডার, বিকাশ TrxID আর ইনভয়েস প্রিন্ট করতে পারি।”'
        : '“We used to lose track of orders buried in Messenger threads. Now every order, bKash TrxID, and printable invoice sits in one clean workspace.”',
      author: isBn ? 'পাইলট মার্চেন্ট' : 'Pilot Merchant',
      role: isBn ? 'ফ্যাশন ও লাইফস্টাইল শপ, ঢাকা' : 'Fashion & Lifestyle Store, Dhaka',
    },
    {
      quote: isBn
        ? '“সিঙ্গেল-প্রোডাক্ট ল্যান্ডিং পেজ আর মেটা পিক্সেল একসাথে থাকায় বিজ্ঞাপন থেকে সরাসরি অর্ডার নেওয়া অনেক সহজ হয়েছে।”'
        : '“Having single-product landing pages and Meta Pixel ready out of the box cut our campaign launch time from days to minutes.”',
      author: isBn ? 'পাইলট মার্চেন্ট' : 'Pilot Merchant',
      role: isBn ? 'গ্যাজেট ও এক্সেসরিজ স্টোর, চট্টগ্রাম' : 'Gadgets & Accessories, Chattogram',
    },
  ];

  return (
    <div className="overflow-x-hidden">
      {/* 1. Outcome-focused Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-16">
        <div className="max-w-3xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border bg-surface text-[12px] font-medium text-ink-secondary">
            <Globe className="w-3.5 h-3.5 text-accent" />
            <span>
              {isBn
                ? 'বাংলাদেশের অনলাইন ব্যবসার জন্য আধুনিক কমার্স অপারেটিং সিস্টেম'
                : 'Built specifically for Bangladeshi online brands'}
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-ink leading-[1.1]">
            {isBn
              ? 'নিজস্ব ব্র্যান্ডেড অনলাইন স্টোর চালু করুন — মাত্র ৫ মিনিটে'
              : 'Launch and scale your branded online store across Bangladesh'}
          </h1>

          <p className="text-[15.5px] sm:text-[18px] text-ink-secondary leading-relaxed max-w-2xl mx-auto">
            {isBn
              ? 'স্টোরফ্রন্ট ডিজাইন, COD/বিকাশ/নগদ চেকআউট, কুরিয়ার ডিসপ্যাচ, ল্যান্ডিং পেজ এবং অর্ডার ম্যানেজমেন্ট — সবকিছু এক দ্রুত ও নিরাপদ প্ল্যাটফর্মে।'
              : 'Everything you need to sell online in one fast, reliable platform — branded storefronts, COD/bKash/Nagad checkout, courier dispatch, landing pages, and order ops.'}
          </p>

          {/* Dual-Motion CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a
              href="/signup"
              onClick={go('/signup')}
              className="w-full sm:w-auto h-11 px-6 rounded-xl bg-cta-bg hover:bg-cta-hover text-cta-fg text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <span>{isBn ? '৭ দিনের ফ্রি ট্রায়াল শুরু করুন' : 'Start 7-day free trial'}</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="/contact"
              onClick={go('/contact')}
              className="w-full sm:w-auto h-11 px-6 rounded-xl border border-border bg-surface hover:bg-surface-hover text-ink text-[14.5px] font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>{isBn ? 'ডেমো বুক করুন / সেলস' : 'Book a demo'}</span>
            </a>
          </div>

          <p className="text-[12px] text-ink-muted">
            {isBn
              ? 'ক্রেডিট কার্ডের প্রয়োজন নেই · বাংলা ও ইংরেজি সাপোর্ট · যেকোনো সময় ডেটা এক্সপোর্ট'
              : 'No credit card required · Full EN & Bangla interface · Export your data anytime'}
          </p>
        </div>

        {/* Authentic Product UI Preview (No Stock Photos) */}
        <div className="mt-14 sm:mt-16 rounded-2xl border border-border bg-surface shadow-[var(--shadow-popover)] overflow-hidden">
          {/* Mock Window Chrome */}
          <div className="px-4 py-3 border-b border-border bg-surface-subtle flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
            </div>
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-md bg-surface border border-border text-[11.5px] font-mono text-ink-muted">
              <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>mastarstore.com/dashboard</span>
            </div>
            <span className="text-[11px] font-medium text-ink-muted">
              {isBn ? 'লাইভ প্রিভিউ' : 'Workspace preview'}
            </span>
          </div>

          {/* Crafted Dashboard Preview */}
          <div className="grid grid-cols-1 md:grid-cols-12 min-h-[340px]">
            {/* Mini Sidebar */}
            <aside className="hidden md:flex md:col-span-3 border-r border-border bg-canvas/50 p-4 flex-col justify-between gap-6">
              <div className="space-y-1">
                <div className="px-2.5 pb-3 mb-2 border-b border-border-subtle flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-accent text-white dark:text-slate-950 flex items-center justify-center text-[11px] font-bold">
                    D
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-ink truncate">Dhaka Style House</p>
                    <p className="text-[10.5px] text-ink-muted truncate font-mono">dhaka-style.mastarstore.com</p>
                  </div>
                </div>
                {[
                  { label: isBn ? 'ড্যাশবোর্ড' : 'Overview', active: true },
                  { label: isBn ? 'অর্ডারসমূহ' : 'Orders', badge: '14' },
                  { label: isBn ? 'পণ্যসমূহ' : 'Products' },
                  { label: isBn ? 'ল্যান্ডিং পেজ' : 'Landing Pages' },
                  { label: isBn ? 'পেমেন্ট' : 'Payments' },
                  { label: isBn ? 'বিলিং' : 'Plan & Billing' },
                ].map((nav) => (
                  <div
                    key={nav.label}
                    className={`px-2.5 py-2 rounded-lg text-[12.5px] flex items-center justify-between ${
                      nav.active
                        ? 'bg-surface border border-border font-semibold text-ink shadow-xs'
                        : 'text-ink-secondary'
                    }`}
                  >
                    <span>{nav.label}</span>
                    {nav.badge && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold tabular-nums">
                        {nav.badge}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <div className="p-2.5 rounded-lg border border-border bg-surface text-[11px] text-ink-secondary space-y-1">
                <p className="font-semibold text-ink">{isBn ? 'বিজনেস প্ল্যান' : 'Business Plan'}</p>
                <div className="h-1.5 rounded-full bg-surface-hover overflow-hidden">
                  <div className="h-full w-2/3 bg-accent rounded-full" />
                </div>
              </div>
            </aside>

            {/* Main Preview Panel */}
            <div className="md:col-span-9 p-5 sm:p-6 space-y-5 bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-bold text-ink">
                    {isBn ? 'আজকের ওভারভিউ' : 'Today’s overview'}
                  </h2>
                  <p className="text-[12px] text-ink-muted">
                    {isBn ? 'রিয়েল-টাইম অর্ডার, আয় ও ডেলিভারি সারাংশ' : 'Real-time orders, revenue & fulfillment summary'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11.5px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>{isBn ? 'স্টোর লাইভ' : 'Store Live'}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: isBn ? 'আজকের অর্ডার' : "Today's Orders", value: '42', tone: 'text-ink' },
                  { label: isBn ? 'মোট বিক্রি' : 'Gross Sales', value: '৳ 58,400', tone: 'text-ink' },
                  { label: isBn ? 'পেন্ডিং ভেরিফাই' : 'Pending Review', value: '14', tone: 'text-amber-600 dark:text-amber-400' },
                  { label: isBn ? 'ডেলিভারি রেট' : 'Fulfillment', value: '96.4%', tone: 'text-emerald-600 dark:text-emerald-400' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-border bg-surface-subtle p-3.5 space-y-1"
                  >
                    <p className="text-[11px] font-medium text-ink-muted">{stat.label}</p>
                    <p className={`text-[18px] sm:text-[20px] font-bold tabular-nums ${stat.tone}`}>
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Sample Order Table */}
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="px-4 py-2.5 bg-surface-subtle border-b border-border flex items-center justify-between text-[11.5px] font-semibold text-ink-muted">
                  <span>{isBn ? 'সাম্প্রতিক অর্ডার' : 'Recent Orders'}</span>
                  <span>{isBn ? 'পেমেন্ট ও স্ট্যাটাস' : 'Payment & Status'}</span>
                </div>
                <div className="divide-y divide-border-subtle text-[12.5px]">
                  {[
                    {
                      id: '#MS-4821',
                      buyer: isBn ? 'রাহাত হোসেন · ঢাকা' : 'Rahat Hossain · Dhaka',
                      amount: '৳ 2,450',
                      method: 'bKash',
                      status: isBn ? 'কনফার্মড' : 'Confirmed',
                      cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                    },
                    {
                      id: '#MS-4820',
                      buyer: isBn ? 'নুসরাত জাহান · সিলেট' : 'Nusrat Jahan · Sylhet',
                      amount: '৳ 1,890',
                      method: 'COD',
                      status: isBn ? 'প্যাকড' : 'Packed',
                      cls: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
                    },
                    {
                      id: '#MS-4819',
                      buyer: isBn ? 'তানভীর আহমেদ · খুলনা' : 'Tanvir Ahmed · Khulna',
                      amount: '৳ 3,200',
                      method: 'Nagad',
                      status: isBn ? 'পেন্ডিং' : 'Pending',
                      cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
                    },
                  ].map((row) => (
                    <div
                      key={row.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-ink mr-2">{row.id}</span>
                        <span className="text-ink-secondary">{row.buyer}</span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="hidden sm:inline text-[11px] font-medium text-ink-muted">
                          {row.method}
                        </span>
                        <span className="font-semibold tabular-nums text-ink">{row.amount}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${row.cls}`}>
                          {row.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Honest Capability Proof Strip */}
      <section id="about" className="border-y border-border bg-surface/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {proofHighlights.map((item) => (
            <div key={item.label} className="space-y-1">
              <p className="text-[11.5px] font-medium uppercase tracking-wider text-ink-muted">
                {item.label}
              </p>
              <p className="font-display text-xl sm:text-2xl font-bold text-ink tabular-nums">
                {item.value}
              </p>
              <p className="text-[12.5px] text-ink-secondary">{item.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Core Capability Pillars */}
      <section id="product" className="max-w-6xl mx-auto px-4 sm:px-6 py-20 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-[12.5px] font-semibold text-accent uppercase tracking-wider">
            {isBn ? 'কোর প্ল্যাটফর্ম' : 'Core Platform'}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-ink">
            {isBn
              ? 'অনলাইন ব্যবসা পরিচালনার প্রতিটি ধাপ এখন একটি সিস্টেমে'
              : 'Every operational pillar needed to run a modern online brand'}
          </h2>
          <p className="text-[15px] text-ink-secondary leading-relaxed">
            {isBn
              ? 'আলাদা আলাদা স্প্রেডশিট, প্লাগইন আর চ্যাট ইনবক্সের ঝামেলা বাদ দিন। MASTAR-এ স্টোরফ্রন্ট থেকে ডেলিভারি — সবকিছু একসাথে কাজ করে।'
              : 'Replace scattered spreadsheets, fragile plugins, and missed inbox messages with one unified merchant platform.'}
          </p>
        </div>

        <div id="solutions" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl border border-border bg-surface p-6 space-y-4 hover:border-border-strong transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent-fg flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-[17px] font-bold text-ink">{pillar.title}</h3>
                  <p className="text-[13.5px] text-ink-secondary leading-relaxed">{pillar.desc}</p>
                </div>
                <ul className="space-y-1.5 pt-1">
                  {pillar.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-[12.5px] text-ink-secondary">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          {/* Developer / Ecosystem Preview Card */}
          <div className="rounded-2xl border border-border bg-surface-subtle p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-cta-bg text-cta-fg flex items-center justify-center">
                <Code2 className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h3 className="font-display text-[17px] font-bold text-ink">
                  {isBn ? 'ডেভেলপার ও ইন্টিগ্রেশন প্রস্তুত' : 'Extensible Ecosystem'}
                </h3>
                <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                  {isBn
                    ? 'কাস্টম ডোমেইন, Meta/TikTok/GA4 পিক্সেল, GTM কন্টেইনার এবং বাংলাদেশের প্রধান কুরিয়ার API সাপোর্ট।'
                    : 'Connect your own custom domain, Meta/TikTok/GA4 pixels, Google Tag Manager, and leading courier APIs.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[12px] font-medium text-ink-secondary">
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-surface border border-border">
                  <Globe className="w-3.5 h-3.5 text-accent" />
                  <span>{isBn ? 'কাস্টম ডোমেইন' : 'Custom Domains'}</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-surface border border-border">
                  <BarChart3 className="w-3.5 h-3.5 text-accent" />
                  <span>Meta & GA4</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-surface border border-border">
                  <Layers className="w-3.5 h-3.5 text-accent" />
                  <span>Steadfast / Pathao</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-surface border border-border">
                  <Webhook className="w-3.5 h-3.5 text-accent" />
                  <span>CSV Import/Export</span>
                </div>
              </div>
            </div>
            <a
              href="/docs#integrations"
              onClick={(e) => {
                e.preventDefault();
                navigate('/docs');
                setTimeout(() => {
                  document.getElementById('integrations')?.scrollIntoView({ behavior: 'smooth' });
                }, 120);
              }}
              className="text-[13px] font-semibold text-accent hover:underline inline-flex items-center gap-1.5"
            >
              <span>{isBn ? 'ইন্টিগ্রেশন ডকস দেখুন' : 'Explore integration docs'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* 4. Early Merchant Stories (honestly labeled as pilot feedback) */}
      <section id="stories" className="max-w-6xl mx-auto px-4 sm:px-6 pb-20 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[12.5px] font-semibold text-accent uppercase tracking-wider">
              {isBn ? 'মার্চেন্ট অভিজ্ঞতা' : 'Merchant Feedback'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
              {isBn
                ? 'বাস্তব সেলারদের প্রতিদিনের কাজ সহজ করতে তৈরি'
                : 'Designed around real day-to-day seller workflows'}
            </h2>
          </div>
          <a
            href="/security"
            onClick={go('/security')}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{isBn ? 'সিকিউরিটি ও ট্রাস্ট সেন্টার' : 'Visit our Trust Center'}</span>
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {stories.map((story, idx) => (
            <blockquote
              key={idx}
              className="rounded-2xl border border-border bg-surface p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <p className="text-[15px] sm:text-[16px] text-ink leading-relaxed font-medium">
                {story.quote}
              </p>
              <footer className="text-[13px]">
                <p className="font-semibold text-ink">{story.author}</p>
                <p className="text-ink-muted">{story.role}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* 5. Final Dual CTA Band */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-8">
        <div className="rounded-3xl border border-border bg-surface p-8 sm:p-14 text-center space-y-6 relative overflow-hidden">
          <div className="max-w-2xl mx-auto space-y-3">
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-ink">
              {isBn
                ? 'আজই আপনার নিজস্ব অনলাইন স্টোর শুরু করুন'
                : 'Ready to launch your branded storefront?'}
            </h2>
            <p className="text-[15px] text-ink-secondary leading-relaxed">
              {isBn
                ? '৭ দিনের ফ্রি ট্রায়ালে সব ফিচার যাচাই করুন। কোনো জটিল সেটআপ নেই, এবং প্রয়োজনে আমাদের টিম সবসময় পাশে আছে।'
                : 'Try MASTAR free for 7 days. Set up your storefront, add products, and start accepting orders today.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="/signup"
              onClick={go('/signup')}
              className="w-full sm:w-auto h-11 px-6 rounded-xl bg-cta-bg hover:bg-cta-hover text-cta-fg text-[14.5px] font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>{isBn ? 'ফ্রি ট্রায়াল শুরু করুন' : 'Start free trial'}</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="/pricing"
              onClick={go('/pricing')}
              className="w-full sm:w-auto h-11 px-6 rounded-xl border border-border bg-canvas hover:bg-surface-hover text-ink text-[14.5px] font-semibold inline-flex items-center justify-center"
            >
              {isBn ? 'প্ল্যান ও প্রাইসিং দেখুন' : 'View pricing'}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
