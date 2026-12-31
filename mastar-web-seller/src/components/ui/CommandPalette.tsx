import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CornerDownLeft,
  CreditCard,
  ExternalLink,
  Globe,
  Headphones,
  Monitor,
  Moon,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useBackLayer, useBodyScrollLock } from '../../lib/backNavigation';
import {
  formatNumber,
  formatTaka,
  getCategoryLabel,
  ORDER_STATUS_META,
} from '../../lib/i18n';
import type { SellerThemeMode } from '../../lib/theme';
import type {
  AdminSection,
  Language,
  OrderRecord,
  ProductRecord,
} from '../../types/mastar';

export interface CommandPaletteNavItem {
  id: AdminSection;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  keywords?: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  navItems: CommandPaletteNavItem[];
  onSelectSection: (section: AdminSection) => void;
  orders?: OrderRecord[];
  products?: ProductRecord[];
  onSelectOrder?: (order: OrderRecord) => void;
  onSelectProduct?: (product: ProductRecord) => void;
  storefrontUrl: string;
  themeMode: SellerThemeMode;
  onChangeThemeMode?: (mode: SellerThemeMode) => void;
  onToggleLang: () => void;
  onOpenAiAssistant?: () => void;
  onOpenNotifications: () => void;
  onOpenSupport?: () => void;
  onOpenSubscription?: () => void;
}

interface CommandEntry {
  key: string;
  label: string;
  sublabel?: string;
  hint?: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
  badge?: number;
  statusDotColor?: string;
  statusBadgeClass?: string;
  action: () => void;
}

const MAX_EMPTY_RECENT_ORDERS = 3;
const MAX_SEARCH_ORDERS = 5;
const MAX_SEARCH_PRODUCTS = 5;

function normalizePhoneDigits(raw?: string | null): string {
  return String(raw || '').replace(/\D+/g, '');
}

export function CommandPalette({
  open,
  onClose,
  lang,
  navItems,
  onSelectSection,
  orders = [],
  products = [],
  onSelectOrder,
  onSelectProduct,
  storefrontUrl,
  themeMode,
  onChangeThemeMode,
  onToggleLang,
  onOpenAiAssistant,
  onOpenNotifications,
  onOpenSupport,
  onOpenSubscription,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(open);
  useBackLayer(open, onClose, { modalKey: 'command-palette' });

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const closeThen = (fn: () => void) => {
    onClose();
    window.setTimeout(fn, 40);
  };

  const entries = useMemo<CommandEntry[]>(() => {
    const goGroup = lang === 'bn' ? 'পেজ নেভিগেশন' : 'Navigate';
    const actionsGroup = lang === 'bn' ? 'কুইক অ্যাকশন' : 'Actions';
    const appearanceGroup = lang === 'bn' ? 'থিম ও ভাষা' : 'Preferences';

    const list: CommandEntry[] = navItems.map((item) => ({
      key: `nav-${item.id}`,
      label: item.label,
      hint: item.group,
      group: goGroup,
      icon: item.icon,
      badge: item.badge,
      keywords: `${item.label} ${item.group} ${item.id} ${item.keywords || ''}`,
      action: () => {
        onSelectSection(item.id);
        onClose();
      },
    }));

    list.push({
      key: 'act-store',
      label: lang === 'bn' ? 'আমার স্টোর দেখুন' : 'Open Live Storefront',
      hint: lang === 'bn' ? 'নতুন ট্যাবে' : 'New tab',
      group: actionsGroup,
      icon: ExternalLink,
      keywords: 'view store website storefront live preview স্টোর ওয়েবসাইট',
      action: () => {
        window.open(storefrontUrl, '_blank', 'noopener,noreferrer');
        onClose();
      },
    });

    if (onOpenAiAssistant) {
      list.push({
        key: 'act-ai',
        label: lang === 'bn' ? 'MASTAR AI অ্যাসিস্ট্যান্ট খুলুন' : 'Ask MASTAR AI Assistant',
        hint: 'AI',
        group: actionsGroup,
        icon: Sparkles,
        keywords: 'ai assistant chat help copilot এআই',
        action: () => {
          closeThen(onOpenAiAssistant);
        },
      });
    }

    list.push({
      key: 'act-notifications',
      label: lang === 'bn' ? 'নোটিফিকেশন ও অ্যালার্ট' : 'Open Notifications & Alerts',
      group: actionsGroup,
      icon: Bell,
      keywords: 'notifications alerts bell নোটিফিকেশন',
      action: () => {
        closeThen(onOpenNotifications);
      },
    });

    if (onOpenSupport) {
      list.push({
        key: 'act-support',
        label: lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support Center',
        group: actionsGroup,
        icon: Headphones,
        keywords: 'help support ticket contact সাপোর্ট',
        action: () => {
          closeThen(onOpenSupport);
        },
      });
    }

    if (onOpenSubscription) {
      list.push({
        key: 'act-plan',
        label: lang === 'bn' ? 'প্ল্যান ও বিলিং' : 'Manage Plan & Billing',
        group: actionsGroup,
        icon: CreditCard,
        keywords: 'subscription billing upgrade plan বিলিং প্ল্যান',
        action: () => {
          closeThen(onOpenSubscription);
        },
      });
    }

    list.push({
      key: 'pref-lang',
      label:
        lang === 'bn'
          ? 'ভাষা পরিবর্তন করুন (English)'
          : 'Switch Language to বাংলা (BN)',
      hint: lang === 'bn' ? 'EN' : 'BN',
      group: appearanceGroup,
      icon: Globe,
      keywords: 'language english bangla bengali ভাষা বাংলা',
      action: () => {
        onToggleLang();
        onClose();
      },
    });

    if (onChangeThemeMode) {
      list.push(
        {
          key: 'pref-light',
          label: lang === 'bn' ? 'লাইট মোড চালু করুন' : 'Switch to Light Mode',
          hint: themeMode === 'light' ? (lang === 'bn' ? 'সক্রিয়' : 'Active') : undefined,
          group: appearanceGroup,
          icon: Sun,
          keywords: 'theme light white appearance লাইট',
          action: () => {
            onChangeThemeMode('light');
            onClose();
          },
        },
        {
          key: 'pref-dark',
          label: lang === 'bn' ? 'ডার্ক মোড চালু করুন' : 'Switch to Dark Mode',
          hint: themeMode === 'dark' ? (lang === 'bn' ? 'সক্রিয়' : 'Active') : undefined,
          group: appearanceGroup,
          icon: Moon,
          keywords: 'theme dark night appearance ডার্ক',
          action: () => {
            onChangeThemeMode('dark');
            onClose();
          },
        },
        {
          key: 'pref-system',
          label: lang === 'bn' ? 'সিস্টেম থিম ব্যবহার করুন' : 'Use System Theme',
          hint: themeMode === 'system' ? (lang === 'bn' ? 'সক্রিয়' : 'Active') : undefined,
          group: appearanceGroup,
          icon: Monitor,
          keywords: 'theme system auto device appearance সিস্টেম',
          action: () => {
            onChangeThemeMode('system');
            onClose();
          },
        }
      );
    }

    return list;
  }, [
    lang,
    navItems,
    onChangeThemeMode,
    onClose,
    onOpenAiAssistant,
    onOpenNotifications,
    onOpenSubscription,
    onOpenSupport,
    onSelectSection,
    onToggleLang,
    storefrontUrl,
    themeMode,
  ]);

  const buildOrderEntry = useMemo(() => {
    const ordersGroup = lang === 'bn' ? 'অর্ডার' : 'Orders';
    const recentOrdersGroup = lang === 'bn' ? 'সাম্প্রতিক অর্ডার' : 'Recent Orders';
    return (order: OrderRecord, isRecentSection: boolean): CommandEntry => {
      const safeId = String(order.id || '');
      const orderCode = String(order.order_number || order.order_code || safeId.slice(0, 8)).replace(/^#/, '');
      const customerName =
        (order.customer_name || '').trim() || (lang === 'bn' ? 'কাস্টমার' : 'Customer');
      const statusMeta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending_12h;
      const phone = (order.customer_phone || order.sender_phone || '').trim();
      const amount = formatTaka(order.total_amount, lang);
      return {
        key: `order-${safeId}`,
        label: orderCode ? `${customerName} · #${orderCode}` : customerName,
        sublabel: phone ? `${phone} · ${amount}` : amount,
        hint: lang === 'bn' ? statusMeta.bn : statusMeta.en,
        statusDotColor: statusMeta.dotColor,
        statusBadgeClass: statusMeta.colorClass,
        group: isRecentSection ? recentOrdersGroup : ordersGroup,
        icon: ShoppingBag,
        keywords: [
          orderCode,
          orderCode ? `#${orderCode}` : '',
          safeId,
          customerName,
          order.customer_phone,
          order.sender_phone,
          order.trx_id,
        ]
          .filter(Boolean)
          .join(' '),
        action: () => {
          if (onSelectOrder) {
            onSelectOrder(order);
          } else {
            onSelectSection('orders');
          }
          onClose();
        },
      };
    };
  }, [lang, onClose, onSelectOrder, onSelectSection]);

  const buildProductEntry = useMemo(() => {
    const productsGroup = lang === 'bn' ? 'পণ্য' : 'Products';
    return (product: ProductRecord): CommandEntry => {
      const stockNum = Number(product.stock ?? 0);
      const stockLabel =
        stockNum <= 0
          ? lang === 'bn'
            ? 'স্টক শেষ'
            : 'Out of stock'
          : stockNum <= 5
            ? lang === 'bn'
              ? `${formatNumber(stockNum, lang)} বাকি`
              : `${stockNum} left`
            : lang === 'bn'
              ? `${formatNumber(stockNum, lang)} স্টক`
              : `${stockNum} in stock`;
      const skuText = product.sku?.trim();
      const productTitle =
        (product.title || '').trim() ||
        skuText ||
        (lang === 'bn' ? 'নামহীন পণ্য' : 'Untitled Product');
      const priceText = formatTaka(product.selling_price, lang);
      return {
        key: `product-${product.id}`,
        label: productTitle,
        sublabel: skuText ? `SKU: ${skuText} · ${priceText}` : priceText,
        hint: stockLabel,
        statusBadgeClass:
          stockNum <= 0
            ? 'bg-rose-100/85 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300'
            : stockNum <= 5
              ? 'bg-amber-100/85 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
              : 'bg-surface-hover text-ink-secondary',
        group: productsGroup,
        icon: Package,
        keywords: [
          product.title,
          product.sku,
          product.category,
          getCategoryLabel(product.category || '', lang),
        ]
          .filter(Boolean)
          .join(' '),
        action: () => {
          if (onSelectProduct) {
            onSelectProduct(product);
          } else {
            onSelectSection('products');
          }
          onClose();
        },
      };
    };
  }, [lang, onClose, onSelectProduct, onSelectSection]);

  const filtered = useMemo(() => {
    const rawQ = query.trim().toLowerCase();
    if (!rawQ) {
      if (orders.length === 0) return entries;
      const recent = orders.slice(0, MAX_EMPTY_RECENT_ORDERS).map((o) => buildOrderEntry(o, true));
      return [...entries, ...recent];
    }

    const qNoHash = rawQ.replace(/^#/, '');
    const qDigits = normalizePhoneDigits(rawQ);

    const matchedOrders = orders
      .filter((order) => {
        const safeId = String(order.id || '');
        const orderCode = String(order.order_number || order.order_code || safeId).toLowerCase();
        const codeNoHash = orderCode.replace(/^#/, '');
        const idLower = safeId.toLowerCase();
        const nameLower = (order.customer_name || '').toLowerCase();
        const custPhone = (order.customer_phone || '').toLowerCase();
        const senderPhone = (order.sender_phone || '').toLowerCase();
        const trxLower = (order.trx_id || '').toLowerCase();

        if (
          nameLower.includes(rawQ) ||
          custPhone.includes(rawQ) ||
          senderPhone.includes(rawQ) ||
          orderCode.includes(rawQ) ||
          (qNoHash && (codeNoHash.includes(qNoHash) || idLower.includes(qNoHash))) ||
          trxLower.includes(rawQ)
        ) {
          return true;
        }
        if (qDigits.length >= 3) {
          if (
            normalizePhoneDigits(order.customer_phone).includes(qDigits) ||
            normalizePhoneDigits(order.sender_phone).includes(qDigits)
          ) {
            return true;
          }
        }
        return false;
      })
      .slice(0, MAX_SEARCH_ORDERS)
      .map((o) => buildOrderEntry(o, false));

    const matchedProducts = products
      .filter((product) => {
        const titleLower = (product.title || '').toLowerCase();
        const skuLower = (product.sku || '').toLowerCase();
        const catLower = (product.category || '').toLowerCase();
        const catLabelLower = getCategoryLabel(product.category || '', lang).toLowerCase();
        return (
          titleLower.includes(rawQ) ||
          skuLower.includes(rawQ) ||
          catLower.includes(rawQ) ||
          catLabelLower.includes(rawQ)
        );
      })
      .slice(0, MAX_SEARCH_PRODUCTS)
      .map((p) => buildProductEntry(p));

    const matchedEntries = entries.filter((entry) => {
      const hay = `${entry.label} ${entry.hint || ''} ${entry.group} ${entry.keywords || ''}`.toLowerCase();
      return hay.includes(rawQ);
    });

    return [...matchedOrders, ...matchedProducts, ...matchedEntries];
  }, [buildOrderEntry, buildProductEntry, entries, lang, orders, products, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    setActiveIndex((prev) => {
      if (filtered.length === 0) return 0;
      return prev >= filtered.length ? filtered.length - 1 : prev;
    });
  }, [filtered.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, filtered, onClose, open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-cmd-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const grouped: Array<{ group: string; items: Array<{ entry: CommandEntry; index: number }> }> = [];
  filtered.forEach((entry, index) => {
    const last = grouped[grouped.length - 1];
    if (last && last.group === entry.group) {
      last.items.push({ entry, index });
    } else {
      grouped.push({ group: entry.group, items: [{ entry, index }] });
    }
  });

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'কুইক জাম্প কমান্ড প্যালেট' : 'Quick Jump Command Palette'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] rounded-2xl bg-surface border border-border shadow-[var(--shadow-popover)] overflow-hidden flex flex-col max-h-[70vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border-subtle">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'পেজ, অর্ডার (#, নাম, ফোন), পণ্য বা SKU খুঁজুন...'
                : 'Search pages, orders (#, name, phone), products, or SKU...'
            }
            className="flex-1 min-w-0 bg-transparent text-[14px] text-ink placeholder:text-ink-muted focus:outline-none focus-visible:outline-none focus-visible:shadow-none focus-visible:border-transparent"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="w-6 h-6 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto py-2 px-2">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-ink-muted">
              {lang === 'bn'
                ? `"${query}" এর সাথে কোনো পেজ, অর্ডার বা পণ্য মেলেনি`
                : `No pages, orders, or products match "${query}"`}
            </div>
          ) : (
            grouped.map((sec) => (
              <div key={sec.group} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                  {sec.group}
                </div>
                {sec.items.map(({ entry, index }) => {
                  const Icon = entry.icon;
                  const active = index === activeIndex;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      data-cmd-idx={index}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={entry.action}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-surface-hover text-ink'
                          : 'text-ink-secondary hover:bg-surface-hover/70'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                          active
                            ? 'bg-surface border-border-strong text-ink'
                            : 'bg-surface-subtle border-border-subtle text-ink-muted'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col">
                        <span className="text-[13px] font-medium truncate">
                          {entry.label}
                        </span>
                        {entry.sublabel && (
                          <span className="text-[11px] text-ink-muted font-mono tabular-nums truncate">
                            {entry.sublabel}
                          </span>
                        )}
                      </span>
                      {typeof entry.badge === 'number' && entry.badge > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-accent-soft text-accent-fg shrink-0">
                          {entry.badge}
                        </span>
                      ) : entry.hint && entry.statusBadgeClass ? (
                        <span
                          className={`inline-flex items-center gap-1 h-5 px-2 rounded-full text-[10px] font-medium leading-none whitespace-nowrap shrink-0 ${entry.statusBadgeClass}`}
                        >
                          {entry.statusDotColor && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${entry.statusDotColor}`}
                            />
                          )}
                          <span>{entry.hint}</span>
                        </span>
                      ) : entry.hint ? (
                        <span className="text-[11px] text-ink-muted shrink-0 whitespace-nowrap">
                          {entry.hint}
                        </span>
                      ) : null}
                      {active ? (
                        <CornerDownLeft className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-border-subtle bg-surface-subtle flex items-center justify-between text-[11px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-border bg-surface font-mono text-[10px]">
                ↑↓
              </kbd>
              <span>{lang === 'bn' ? 'নির্বাচন' : 'Navigate'}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-border bg-surface font-mono text-[10px]">
                ↵
              </kbd>
              <span>{lang === 'bn' ? 'খুলুন' : 'Open'}</span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded border border-border bg-surface font-mono text-[10px]">
              Esc
            </kbd>
            <span>{lang === 'bn' ? 'বন্ধ' : 'Close'}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
