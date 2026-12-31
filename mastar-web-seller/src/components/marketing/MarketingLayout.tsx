import React, { useState } from 'react';
import { Globe, Menu, Moon, Store, Sun, X } from 'lucide-react';
import { navigate } from '../../lib/router';
import { Language } from '../../types/mastar';

interface MarketingLayoutProps {
  currentPath: string;
  lang: Language;
  onToggleLang: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const ANNOUNCEMENT_KEY = 'mastar_announcement_dismissed_v1';

export function MarketingLayout({
  currentPath,
  lang,
  onToggleLang,
  isDark,
  onToggleTheme,
  children,
}: MarketingLayoutProps) {
  const isBn = lang === 'bn';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementVisible, setAnnouncementVisible] = useState(() => {
    try {
      return window.localStorage.getItem(ANNOUNCEMENT_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const dismissAnnouncement = () => {
    setAnnouncementVisible(false);
    try {
      window.localStorage.setItem(ANNOUNCEMENT_KEY, '1');
    } catch {
      // ignore storage failures
    }
  };

  const handleLinkClick = (path: string) => (e: React.MouseEvent) => {
    const hashIdx = path.indexOf('#');
    if (hashIdx !== -1) {
      e.preventDefault();
      setMobileMenuOpen(false);
      const basePath = path.slice(0, hashIdx) || '/';
      const hash = path.slice(hashIdx + 1);
      if (currentPath !== basePath) {
        navigate(basePath);
        setTimeout(() => {
          document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      } else {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    e.preventDefault();
    setMobileMenuOpen(false);
    navigate(path);
  };

  // Max 5 top-level navigation items following international B2B SaaS restraint
  const navItems = [
    { href: '/#product', label: isBn ? 'প্রোডাক্ট' : 'Product', match: '/#product' },
    { href: '/#solutions', label: isBn ? 'সমাধান' : 'Solutions', match: '/#solutions' },
    { href: '/pricing', label: isBn ? 'প্রাইসিং' : 'Pricing', match: '/pricing' },
    { href: '/docs', label: isBn ? 'ডকস' : 'Docs', match: '/docs' },
    { href: '/contact', label: isBn ? 'যোগাযোগ' : 'Contact', match: '/contact' },
  ];

  const footerColumns = [
    {
      heading: isBn ? 'প্রোডাক্ট' : 'Product',
      links: [
        { href: '/#product', label: isBn ? 'স্টোরফ্রন্ট বিল্ডার' : 'Storefront Builder' },
        { href: '/#solutions', label: isBn ? 'অর্ডার ও কুরিয়ার' : 'Orders & Courier' },
        { href: '/#solutions', label: isBn ? 'পেমেন্ট (COD ও MFS)' : 'Payments (COD & MFS)' },
        { href: '/#product', label: isBn ? 'ল্যান্ডিং পেজ বিল্ডার' : 'Landing Pages' },
        { href: '/pricing', label: isBn ? 'প্রাইসিং প্ল্যান' : 'Pricing' },
        { href: '/changelog', label: isBn ? 'চেঞ্জলগ' : 'Changelog' },
      ],
    },
    {
      heading: isBn ? 'রিসোর্স' : 'Resources',
      links: [
        { href: '/docs', label: isBn ? 'হেল্প ডকস ও গাইড' : 'Help Docs' },
        { href: '/docs#guides', label: isBn ? 'মার্চেন্ট গাইড' : 'Merchant Guides' },
        { href: '/docs#integrations', label: isBn ? 'কুরিয়ার ও পিক্সেল' : 'Integrations & Pixels' },
        { href: '/status', label: isBn ? 'সিস্টেম স্ট্যাটাস' : 'System Status' },
        { href: '/contact', label: isBn ? 'সাপোর্টে যোগাযোগ' : 'Contact Support' },
      ],
    },
    {
      heading: isBn ? 'কোম্পানি' : 'Company',
      links: [
        { href: '/#about', label: isBn ? 'MASTAR সম্পর্কে' : 'About' },
        { href: '/#stories', label: isBn ? 'কাস্টমার স্টোরিজ' : 'Customer Stories' },
        { href: '/contact', label: isBn ? 'সেলস ও ডেমো' : 'Contact Sales' },
        { href: '/security', label: isBn ? 'সিকিউরিটি ও ট্রাস্ট' : 'Trust Center' },
      ],
    },
    {
      heading: isBn ? 'লিগ্যাল ও ট্রাস্ট' : 'Legal & Trust',
      links: [
        { href: '/privacy', label: isBn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy' },
        { href: '/terms', label: isBn ? 'ব্যবহারের শর্তাবলী' : 'Terms of Service' },
        { href: '/aup', label: isBn ? 'নিষিদ্ধ পণ্য ও AUP' : 'Acceptable Use Policy' },
        { href: '/dpa', label: isBn ? 'ডেটা প্রসেসিং (DPA)' : 'Data Processing (DPA)' },
        { href: '/security', label: isBn ? 'সিকিউরিটি' : 'Security' },
        { href: '/cookies', label: isBn ? 'কুকি নীতিমালা' : 'Cookie Settings' },
      ],
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Slim Dismissible Announcement Bar */}
      {announcementVisible && (
        <div className="bg-ink text-cta-fg text-[12px] py-2 px-4 flex items-center justify-center relative border-b border-border/20">
          <a
            href="/changelog"
            onClick={handleLinkClick('/changelog')}
            className="inline-flex items-center gap-2 hover:opacity-85 transition-opacity pr-7 text-center"
          >
            <span className="px-1.5 py-0.5 rounded bg-accent text-white dark:text-slate-950 text-[10px] font-semibold uppercase tracking-wide shrink-0">
              {isBn ? 'নতুন' : 'New'}
            </span>
            <span className="leading-snug">
              {isBn
                ? 'CSV প্রোডাক্ট ইম্পোর্ট, বিলিং ইনভয়েস এবং সেলস রিপোর্ট এখন লাইভ →'
                : 'Bulk CSV product import, billing invoices & upgraded merchant analytics →'}
            </span>
          </a>
          <button
            type="button"
            onClick={dismissAnnouncement}
            aria-label={isBn ? 'ঘোষণা বন্ধ করুন' : 'Dismiss announcement'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/15 dark:hover:bg-black/15 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-40 bg-canvas/85 backdrop-blur-md border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={handleLinkClick('/')}
            className="inline-flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-cta-bg text-cta-fg flex items-center justify-center shadow-xs">
              <Store className="w-4 h-4" />
            </div>
            <span className="font-display text-[17px] font-bold tracking-tight text-ink">
              MASTAR
            </span>
          </a>

          {/* Desktop Nav (5 items max) */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = currentPath === item.match;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={handleLinkClick(item.href)}
                  className={`px-3 py-1.5 rounded-lg text-[13.5px] font-medium transition-colors ${
                    active
                      ? 'text-ink bg-surface-hover'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-hover/70'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? (isBn ? 'লাইট মোড' : 'Switch to light mode') : (isBn ? 'ডার্ক মোড' : 'Switch to dark mode')}
              className="w-8 h-8 rounded-lg border border-border bg-surface text-ink-secondary hover:text-ink hover:bg-surface-hover flex items-center justify-center cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="h-8 px-2.5 rounded-lg border border-border bg-surface text-ink-secondary hover:text-ink hover:bg-surface-hover text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>
            <a
              href="/login"
              onClick={handleLinkClick('/login')}
              className="h-8 px-3 rounded-lg text-[13px] font-medium text-ink-secondary hover:text-ink hover:bg-surface-hover inline-flex items-center"
            >
              {isBn ? 'লগ ইন' : 'Log in'}
            </a>
            <a
              href="/signup"
              onClick={handleLinkClick('/signup')}
              className="h-8 px-3.5 rounded-lg bg-cta-bg hover:bg-cta-hover text-cta-fg text-[13px] font-semibold inline-flex items-center shadow-xs"
            >
              {isBn ? 'শুরু করুন' : 'Get started'}
            </a>
          </div>

          {/* Mobile Menu Trigger */}
          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Light mode' : 'Dark mode'}
              className="w-8 h-8 rounded-lg border border-border bg-surface text-ink-secondary flex items-center justify-center cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="h-8 px-2 rounded-lg border border-border bg-surface text-[11px] font-medium text-ink-secondary cursor-pointer"
            >
              {lang === 'en' ? 'বাং' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="w-8 h-8 rounded-lg border border-border bg-surface text-ink flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-border bg-surface px-4 py-4 space-y-3">
            <nav className="flex flex-col space-y-1">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={handleLinkClick(item.href)}
                  className="px-3 py-2.5 rounded-lg text-[14px] font-medium text-ink-secondary hover:text-ink hover:bg-surface-hover"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="pt-3 border-t border-border-subtle grid grid-cols-2 gap-2.5">
              <a
                href="/login"
                onClick={handleLinkClick('/login')}
                className="h-10 rounded-lg border border-border bg-surface text-[13.5px] font-semibold text-ink flex items-center justify-center"
              >
                {isBn ? 'লগ ইন' : 'Log in'}
              </a>
              <a
                href="/signup"
                onClick={handleLinkClick('/signup')}
                className="h-10 rounded-lg bg-cta-bg text-cta-fg text-[13.5px] font-semibold flex items-center justify-center"
              >
                {isBn ? 'ফ্রি ট্রায়াল শুরু' : 'Get started'}
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Main Page Content */}
      <main className="flex-1">{children}</main>

      {/* Structured Multi-Column Footer */}
      <footer className="border-t border-border bg-surface mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-8 lg:gap-10">
            <div className="col-span-2 space-y-3.5">
              <a
                href="/"
                onClick={handleLinkClick('/')}
                className="inline-flex items-center gap-2.5"
              >
                <div className="w-8 h-8 rounded-lg bg-cta-bg text-cta-fg flex items-center justify-center">
                  <Store className="w-4 h-4" />
                </div>
                <span className="font-display text-[17px] font-bold tracking-tight text-ink">
                  MASTAR
                </span>
              </a>
              <p className="text-[13px] text-ink-secondary leading-relaxed max-w-xs">
                {isBn
                  ? 'বাংলাদেশের অনলাইন মার্চেন্টদের জন্য আধুনিক হোয়াইট-লেবেল ই-কমার্স ও অর্ডার ম্যানেজমেন্ট প্ল্যাটফর্ম।'
                  : 'The modern commerce platform built for Bangladeshi merchants to launch branded storefronts, manage orders, and scale with confidence.'}
              </p>
              <a
                href="/status"
                onClick={handleLinkClick('/status')}
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-border bg-surface-subtle text-[11.5px] font-medium text-ink-secondary hover:text-ink transition-colors"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{isBn ? 'সিস্টেম স্ট্যাটাস' : 'System status'}</span>
              </a>
            </div>

            {footerColumns.map((col) => (
              <div key={col.heading} className="space-y-3">
                <h3 className="text-[12.5px] font-semibold text-ink tracking-tight">
                  {col.heading}
                </h3>
                <ul className="space-y-2">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        onClick={handleLinkClick(link.href)}
                        className="text-[13px] text-ink-secondary hover:text-ink transition-colors"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-12 pt-6 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-4 text-[12.5px] text-ink-muted">
            <p>
              © {new Date().getFullYear()} MASTAR (mastarstore.com).{' '}
              {isBn ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleTheme}
                className="h-8 px-2.5 rounded-lg border border-border bg-canvas text-ink-secondary hover:text-ink text-[12px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{isDark ? (isBn ? 'লাইট' : 'Light') : (isBn ? 'ডার্ক' : 'Dark')}</span>
              </button>
              <button
                type="button"
                onClick={onToggleLang}
                className="h-8 px-2.5 rounded-lg border border-border bg-canvas text-ink-secondary hover:text-ink text-[12px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'বাংলা (BN)' : 'English (EN)'}</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
