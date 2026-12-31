import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  LayoutTemplate,
  Megaphone,
  Package,
  Palette,
  Plus,
  ShoppingBag,
  Store,
  Tag,
  X,
} from 'lucide-react';
import { DEFAULT_MASTAR_BRAND_COLOR } from '../lib/branding';
import {
  getContrastTextColor,
  isLightHexColor,
} from '../lib/colorUtils';
import { useIsDarkClass } from '../lib/theme';
import {
  COPY,
  formatDateTime,
  formatNumber,
  formatTaka,
  getPending12hRemaining,
  ORDER_STATUS_META,
} from '../lib/i18n';
import { formatStoreSubdomain, getPublicStorefrontUrl, getSellerStorefrontUrl } from '../lib/storeUrl';
import { OnboardingChecklist } from './OnboardingChecklist';
import { useBackLayer } from '../lib/backNavigation';
import {
  AdminSection,
  isVipStore,
  KpiReportType,
  Language,
  OrderRecord,
  PlatformSettingsRecord,
  ProductRecord,
  StoreRecord,
} from '../types/mastar';
import {
  estimateOrderCost,
  estimateOrderDiscount,
  estimateOrderSales,
} from '../lib/analyticsMath';
import { getStoreSubscriptionSummary } from './SubscriptionModal';

const AnalyticsReportModal = lazy(() =>
  import('./AnalyticsReportModal').then((m) => ({ default: m.AnalyticsReportModal }))
);

interface DashboardViewProps {
  store: StoreRecord;
  lang: Language;
  isVip?: boolean;
  products: ProductRecord[];
  orders: OrderRecord[];
  loading: boolean;
  platformSettings?: PlatformSettingsRecord | null;
  onOpenSubscription?: () => void;
  onNavigate: (section: AdminSection) => void;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
}

/**
 * Compact smooth SVG sparkline wave tailored to each KPI card's accent color.
 */
function MiniSparkline({
  values,
  color,
  id,
}: {
  values: number[];
  color: string;
  id: string;
}) {
  const safeVals = values.length >= 2 ? values : [2, 3, 2, 4, 3, 5];
  const max = Math.max(...safeVals, 1);
  const min = Math.min(...safeVals, 0);
  const span = Math.max(max - min, 1);
  const w = 64;
  const h = 24;

  const pts = safeVals.map((v, i) => {
    const x = (i / (safeVals.length - 1)) * w;
    const y = h - 3 - ((v - min) / span) * (h - 6);
    return { x, y };
  });

  const lineD = pts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaD = `${lineD} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-14 sm:w-16 h-6 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#spark-${id})`} />
      <path
        d={lineD}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DashboardView({
  store,
  lang,
  isVip = false,
  products,
  orders,
  loading,
  platformSettings,
  onOpenSubscription,
  onNavigate,
  onDeleteOrder,
  onDeleteProduct,
}: DashboardViewProps) {
  const t = COPY[lang];
  const vipAccount = Boolean(isVip || isVipStore(store));
  const subSummary = useMemo(() => getStoreSubscriptionSummary(store, lang), [store, lang]);

  const [activeReport, setActiveReport] = useState<KpiReportType | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [dismissedNoticeText, setDismissedNoticeText] = useState<string>(() => {
    try {
      return localStorage.getItem(`mastar_notice_dismissed_${store.id}`) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    setLogoImgFailed(false);
  }, [store.logo_url]);

  useEffect(() => {
    try {
      setDismissedNoticeText(localStorage.getItem(`mastar_notice_dismissed_${store.id}`) || '');
    } catch {
      setDismissedNoticeText('');
    }
  }, [store.id]);

  const sellerNotice = platformSettings?.seller_notice?.trim() || '';
  const showSellerNotice = Boolean(sellerNotice) && dismissedNoticeText !== sellerNotice;

  const handleDismissNotice = () => {
    setDismissedNoticeText(sellerNotice);
    try {
      localStorage.setItem(`mastar_notice_dismissed_${store.id}`, sellerNotice);
    } catch {
      // Ignore storage failures
    }
  };

  const hasPending12h = useMemo(
    () => orders.some((o) => o.status === 'pending_12h'),
    [orders]
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!hasPending12h) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasPending12h]);

  useBackLayer(
    Boolean(activeReport),
    () => setActiveReport(null),
    activeReport ? { modalKey: `kpi-${activeReport}` } : undefined
  );

  const subdomainPreview = formatStoreSubdomain(store.subdomain, store.name);
  const fullStoreUrl = getPublicStorefrontUrl(store);
  const sellerStorefrontUrl = getSellerStorefrontUrl(store);
  const brandColor = store.primary_color || DEFAULT_MASTAR_BRAND_COLOR;
  const brandContrastText = getContrastTextColor(brandColor);
  const brandIsLight = isLightHexColor(brandColor);
  const isDarkTheme = useIsDarkClass();

  const handleCopyStoreLink = async () => {
    try {
      await navigator.clipboard.writeText(fullStoreUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Fallback copy
      const input = document.createElement('input');
      input.value = fullStoreUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  const productMap = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const metrics = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todaysOrders = orders.filter((o) => new Date(o.created_at) >= todayStart).length;
    const pending12hOrders = orders.filter((o) => o.status === 'pending_12h').length;

    const activeOrders = orders.filter(
      (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded'
    );
    const totalSales = activeOrders.reduce((sum, o) => sum + estimateOrderSales(o), 0);
    const totalCost = activeOrders.reduce(
      (sum, o) => sum + estimateOrderCost(o, productMap),
      0
    );
    const totalDiscounts = activeOrders.reduce(
      (sum, o) => sum + estimateOrderDiscount(o),
      0
    );
    const actualNetProfit = Math.round(totalSales - totalCost - totalDiscounts);

    const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
    const cancelledReturnedCount = orders.filter(
      (o) => o.status === 'cancelled' || o.status === 'returned' || o.status === 'refunded'
    ).length;

    const lowStockCount = products.filter((p) => Number(p.stock || 0) <= 5).length;

    // 7-day buckets for sparklines
    const orderSeries = [0, 0, 0, 0, 0, 0, 0];
    const pendingSeries = [0, 0, 0, 0, 0, 0, 0];
    const deliveredSeries = [0, 0, 0, 0, 0, 0, 0];

    for (const o of orders) {
      const diffDays = Math.floor(
        (todayStart.getTime() - new Date(o.created_at).setHours(0, 0, 0, 0)) /
          (24 * 60 * 60 * 1000)
      );
      if (diffDays >= 0 && diffDays < 7) {
        const idx = 6 - diffDays;
        orderSeries[idx] += 1;
        if (o.status === 'pending_12h') pendingSeries[idx] += 1;
        if (o.status === 'delivered') deliveredSeries[idx] += 1;
      }
    }

    const stockSeries =
      products.length > 0
        ? products.slice(0, 7).map((p) => Math.max(1, Number(p.stock || 0)))
        : [2, 4, 3, 5, 4, 6];

    return {
      todaysOrders,
      pending12hOrders,
      totalSales,
      totalCost,
      totalDiscounts,
      actualNetProfit,
      deliveredCount,
      cancelledReturnedCount,
      totalProducts: products.length,
      lowStockCount,
      orderSeries: orderSeries.some((v) => v > 0) ? orderSeries : [1, 1, 2, 2, 3, 2, 4],
      pendingSeries: pendingSeries.some((v) => v > 0) ? pendingSeries : [1, 2, 1, 2, 1, 1, 2],
      deliveredSeries: deliveredSeries.some((v) => v > 0) ? deliveredSeries : [1, 2, 2, 3, 2, 4, 4],
      stockSeries,
    };
  }, [orders, products, productMap]);

  const recentOrders = orders.slice(0, 5);

  const kpiCards: Array<{
    id: KpiReportType;
    label: string;
    value: string;
    subNote?: string;
    subNoteClass?: string;
    icon: React.ComponentType<{ className?: string }>;
    sparkColor: string;
    sparkValues: number[];
  }> = [
    {
      id: 'todays_orders',
      label: lang === 'bn' ? 'আজকের অর্ডার' : "Today's Orders",
      value: formatNumber(metrics.todaysOrders, lang),
      subNote: `${formatNumber(orders.length, lang)} ${lang === 'bn' ? 'মোট' : 'total'}`,
      subNoteClass: 'text-ink-muted',
      icon: ShoppingBag,
      sparkColor: isDarkTheme ? '#818cf8' : '#4f46e5',
      sparkValues: metrics.orderSeries,
    },
    {
      id: 'pending_12h',
      label: lang === 'bn' ? 'পেন্ডিং অর্ডার' : 'Pending',
      value: formatNumber(metrics.pending12hOrders, lang),
      subNote:
        metrics.pending12hOrders > 0
          ? lang === 'bn'
            ? 'কনফার্মেশনের অপেক্ষায়'
            : 'Awaiting confirmation'
          : lang === 'bn'
            ? 'সব সম্পন্ন'
            : 'All clear',
      subNoteClass:
        metrics.pending12hOrders > 0
          ? 'text-amber-700 dark:text-amber-400'
          : 'text-ink-muted',
      icon: Clock,
      sparkColor: metrics.pending12hOrders > 0 ? '#d97706' : '#71717a',
      sparkValues: metrics.pendingSeries,
    },
    {
      id: 'fulfillment',
      label: lang === 'bn' ? 'ডেলিভারি / বাতিল' : 'Fulfillment',
      value: `${formatNumber(metrics.deliveredCount, lang)} / ${formatNumber(metrics.cancelledReturnedCount, lang)}`,
      subNote:
        lang === 'bn'
          ? 'ডেলিভার্ড বনাম বাতিল/রিটার্ন'
          : 'Delivered vs cancelled',
      subNoteClass: 'text-ink-muted',
      icon: CheckCircle2,
      sparkColor: isDarkTheme ? '#34d399' : '#10b981',
      sparkValues: metrics.deliveredSeries,
    },
    {
      id: 'inventory',
      label: lang === 'bn' ? 'পণ্য ও স্টক' : 'Products',
      value: formatNumber(metrics.totalProducts, lang),
      subNote:
        metrics.lowStockCount > 0
          ? lang === 'bn'
            ? `${formatNumber(metrics.lowStockCount, lang)} কম স্টক`
            : `${metrics.lowStockCount} low stock`
          : lang === 'bn'
            ? 'স্টক ঠিক আছে'
            : 'Stock healthy',
      subNoteClass:
        metrics.lowStockCount > 0
          ? 'text-amber-700 dark:text-amber-400'
          : 'text-ink-muted',
      icon: metrics.lowStockCount > 0 ? AlertTriangle : Package,
      sparkColor: metrics.lowStockCount > 0 ? '#d97706' : '#71717a',
      sparkValues: metrics.stockSeries,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Super Admin Dismissible Seller Notice Banner */}
      {showSellerNotice && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 rounded-xl px-4 py-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <Megaphone className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-amber-900 dark:text-amber-200">
                {lang === 'bn' ? 'MASTAR এডমিন নোটিশ' : 'MASTAR Notice'}
              </p>
              <p className="text-[13px] text-amber-950 dark:text-amber-100 leading-relaxed break-words">
                {sellerNotice}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismissNotice}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss notice'}
            className="w-7 h-7 rounded-md hover:bg-amber-200/60 dark:hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Store Status Strip */}
      <div className="bg-surface border border-border rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
              (store.logo_url && !logoImgFailed) || brandIsLight || isDarkTheme
                ? 'border border-border-strong'
                : ''
            }`}
            style={{
              backgroundColor: store.logo_url && !logoImgFailed ? '#FFFFFF' : brandColor,
              color: brandContrastText,
            }}
          >
            {store.logo_url && !logoImgFailed ? (
              <img
                src={store.logo_url}
                alt={store.name}
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Store className="w-4.5 h-4.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-[16px] sm:text-[18px] font-semibold text-ink tracking-[-0.02em] truncate">
                {store.name}
              </h1>
              <span className="inline-flex items-center gap-1.5 h-5 px-2 rounded-full bg-emerald-100/85 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300 text-[11px] font-medium leading-none">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {lang === 'bn' ? 'লাইভ' : 'Live'}
              </span>
              {!vipAccount && onOpenSubscription && (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className={`inline-flex items-center gap-1 h-5 px-2 rounded-full text-[11px] font-medium leading-none transition-colors cursor-pointer ${
                    subSummary.isExpired
                      ? 'bg-rose-100/85 dark:bg-rose-500/15 text-rose-900 dark:text-rose-300'
                      : subSummary.isExpiringSoon
                        ? 'bg-amber-100/85 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300'
                        : 'bg-surface-hover text-ink-secondary hover:text-ink'
                  }`}
                >
                  <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>{subSummary.planName}</span>
                  {subSummary.daysLeft !== null && (
                    <span className="tabular-nums opacity-80">
                      ·{' '}
                      {subSummary.isExpired
                        ? lang === 'bn'
                          ? 'মেয়াদ শেষ'
                          : 'Expired'
                        : lang === 'bn'
                          ? `${formatNumber(subSummary.daysLeft, lang)} দিন`
                          : `${subSummary.daysLeft}d left`}
                    </span>
                  )}
                </button>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] font-mono text-ink-muted">
              <span className="text-ink-secondary truncate">{subdomainPreview}</span>
              <span className="text-border-strong hidden xl:inline" aria-hidden="true">
                ·
              </span>
              <span className="truncate">{fullStoreUrl}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyStoreLink}
            className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 text-[12px] font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer flex-1 sm:flex-none ${
              copiedLink
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-surface hover:bg-surface-hover text-ink-secondary hover:text-ink border-border'
            }`}
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>
              {copiedLink
                ? lang === 'bn'
                  ? 'কপি হয়েছে!'
                  : 'Copied'
                : lang === 'bn'
                  ? 'লিংক কপি'
                  : 'Copy Link'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              window.open(sellerStorefrontUrl, '_blank', 'noopener,noreferrer');
            }}
            style={{
              backgroundColor: brandColor,
              color: brandContrastText,
              border:
                brandIsLight || isDarkTheme
                  ? '1px solid var(--border-strong)'
                  : '1px solid transparent',
            }}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-[12px] font-medium rounded-lg hover:brightness-95 transition-all whitespace-nowrap cursor-pointer flex-1 sm:flex-none"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'দোকান দেখুন' : 'View Store'}</span>
          </button>
        </div>
      </div>

      {!loading && (
        <OnboardingChecklist
          store={store}
          products={products}
          lang={lang}
          onNavigate={onNavigate}
        />
      )}

      {/* Unified Polaris-style 3-Column Financial Metric Bar */}
      <div className="bg-surface border border-border rounded-xl shadow-[var(--shadow-card)] overflow-hidden grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border">
        <button
          type="button"
          onClick={() => setActiveReport('revenue')}
          className="text-left p-4 sm:p-5 hover:bg-surface-subtle transition-colors cursor-pointer space-y-1.5"
        >
          <p className="text-[12px] font-medium text-ink-muted">
            {lang === 'bn' ? 'মোট বিক্রি (Total Sales)' : 'Total Sales'}
          </p>
          {loading ? (
            <div className="h-8 w-28 bg-surface-hover rounded animate-pulse" />
          ) : (
            <p className="font-display text-2xl sm:text-[26px] font-semibold text-ink tabular-nums tracking-[-0.025em] truncate">
              {formatTaka(metrics.totalSales, lang)}
            </p>
          )}
          <p className="text-[11px] text-ink-muted">
            {lang === 'bn' ? 'মোট বিক্রি করা টাকা' : 'Gross sales from active orders'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveReport('profit')}
          className="text-left p-4 sm:p-5 hover:bg-surface-subtle transition-colors cursor-pointer space-y-1.5"
        >
          <p className="text-[12px] font-medium text-ink-muted">
            {lang === 'bn' ? 'প্রোডাক্ট খরচ (Product Cost)' : 'Product Cost'}
          </p>
          {loading ? (
            <div className="h-8 w-28 bg-surface-hover rounded animate-pulse" />
          ) : (
            <p className="font-display text-2xl sm:text-[26px] font-semibold text-ink-secondary tabular-nums tracking-[-0.025em] truncate">
              {formatTaka(metrics.totalCost, lang)}
            </p>
          )}
          <p className="text-[11px] text-ink-muted">
            {lang === 'bn' ? 'প্রোডাক্টের মোট কেনা খরচ' : 'Estimated cost of sold items'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveReport('profit')}
          className="text-left p-4 sm:p-5 hover:bg-surface-subtle transition-colors cursor-pointer space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-medium text-ink-muted">
              {lang === 'bn' ? 'নিট লাভ (সব বাদে)' : 'Net Profit'}
            </p>
            {!loading && (
              <span
                className={`inline-flex items-center gap-1 h-5 px-2 rounded-full text-[10px] font-medium leading-none ${
                  metrics.actualNetProfit >= 0
                    ? 'bg-emerald-100/85 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300'
                    : 'bg-rose-100/85 dark:bg-rose-500/15 text-rose-900 dark:text-rose-300'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    metrics.actualNetProfit >= 0 ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                {metrics.actualNetProfit >= 0
                  ? lang === 'bn'
                    ? 'লাভ'
                    : 'Positive'
                  : lang === 'bn'
                    ? 'ক্ষতি'
                    : 'Loss'}
              </span>
            )}
          </div>
          {loading ? (
            <div className="h-8 w-28 bg-surface-hover rounded animate-pulse" />
          ) : (
            <p
              className={`font-display text-2xl sm:text-[26px] font-semibold tabular-nums tracking-[-0.025em] truncate ${
                metrics.actualNetProfit >= 0
                  ? 'text-ink'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {formatTaka(metrics.actualNetProfit, lang)}
            </p>
          )}
          <p className="text-[11px] text-ink-muted">
            {lang === 'bn' ? 'বিক্রি − খরচ − ডিসকাউন্ট' : 'Sales − Cost − Discounts'}
          </p>
        </button>
      </div>

      {/* Operational KPI Cards — Calm neutral hairline elevation */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveReport(card.id)}
              className="group text-left bg-surface border border-border hover:border-border-strong rounded-xl p-3.5 sm:p-4 shadow-[var(--shadow-card)] transition-colors cursor-pointer flex flex-col justify-between gap-3 min-h-[100px]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[12px] font-medium text-ink-secondary leading-tight">
                    {card.label}
                  </span>
                </div>
                <ArrowRight className="hidden sm:block w-3.5 h-3.5 text-ink-muted opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
              </div>

              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  {loading ? (
                    <div className="h-6 w-14 bg-surface-hover rounded animate-pulse" />
                  ) : (
                    <>
                      <p className="font-display text-xl sm:text-2xl font-semibold text-ink tabular-nums leading-none tracking-[-0.02em] truncate">
                        {card.value}
                      </p>
                      {card.subNote && (
                        <p className={`text-[11px] mt-1.5 leading-snug ${card.subNoteClass || 'text-ink-muted'}`}>
                          {card.subNote}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {!loading && (
                  <div className="hidden sm:block shrink-0">
                    <MiniSparkline
                      id={card.id}
                      values={card.sparkValues}
                      color={card.sparkColor}
                    />
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom 2-Column Section: Recent Orders Table + Neutral Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Recent Orders */}
        <div className="lg:col-span-8 bg-surface border border-border rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-border-subtle flex items-center justify-between gap-2">
            <h2 className="font-display text-[14px] font-semibold text-ink tracking-[-0.01em]">
              {t.dashboard.recentOrders}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer"
            >
              <span>{t.dashboard.viewAllOrders}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-4 space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-surface-hover rounded-lg animate-pulse" />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-surface-subtle border border-border text-ink-muted flex items-center justify-center mx-auto">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <p className="text-[13px] font-medium text-ink">
                {t.dashboard.noOrdersYet}
              </p>
              <p className="text-[12px] text-ink-muted max-w-xs mx-auto">
                {t.dashboard.noOrdersHint}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              {/* Desktop column headers */}
              <div className="hidden sm:grid grid-cols-12 gap-3 px-5 py-2.5 bg-surface-subtle border-b border-border-subtle text-[11px] font-medium text-ink-muted">
                <span className="col-span-4">{lang === 'bn' ? 'অর্ডার / কাস্টমার' : 'Order'}</span>
                <span className="col-span-3">{lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}</span>
                <span className="col-span-2">{lang === 'bn' ? 'পেমেন্ট' : 'Payment'}</span>
                <span className="col-span-3 text-right">{lang === 'bn' ? 'মোট টাকা' : 'Total'}</span>
              </div>

              <div className="divide-y divide-border-subtle">
                {recentOrders.map((order) => {
                  const statusMeta =
                    ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending_12h;
                  const isDimmedAmount =
                    order.status === 'cancelled' ||
                    order.status === 'returned' ||
                    order.status === 'refunded';
                  const pendingInfo =
                    order.status === 'pending_12h' && store.free_cancel_enabled !== false
                      ? getPending12hRemaining(
                          order.created_at,
                          lang,
                          nowMs,
                          store.free_cancel_hours ?? 12
                        )
                      : null;

                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => onNavigate('orders')}
                      className="w-full text-left px-4 sm:px-5 py-3 hover:bg-surface-subtle transition-colors grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center cursor-pointer"
                    >
                      <div className="sm:col-span-4 min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[13px] font-medium text-ink truncate">
                            {order.customer_name}
                          </span>
                          <span className="text-[11px] font-mono text-ink-muted shrink-0">
                            #{order.order_number || order.id.slice(0, 8)}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-muted tabular-nums">
                          {formatDateTime(order.created_at, lang)}
                        </p>
                      </div>

                      <div className="sm:col-span-3 flex flex-row sm:flex-col items-center sm:items-start gap-2 sm:gap-1 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1.5 h-[22px] px-2 rounded-full text-[11px] font-medium leading-none whitespace-nowrap shrink-0 ${statusMeta.colorClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotColor}`} />
                          {lang === 'bn' ? statusMeta.bn : statusMeta.en}
                        </span>
                        {pendingInfo && (
                          <span
                            title={pendingInfo.label}
                            className={`inline-flex items-center gap-1 text-[10px] font-mono font-medium tabular-nums leading-none whitespace-nowrap ${
                              pendingInfo.isUrgent
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5 shrink-0" />
                            <span>{pendingInfo.compactLabel}</span>
                          </span>
                        )}
                      </div>

                      <div className="hidden sm:block sm:col-span-2">
                        <span className="text-[11px] font-medium uppercase text-ink-muted">
                          {order.payment_method === 'cod' ? 'COD' : order.payment_method}
                        </span>
                      </div>

                      <div className="sm:col-span-3 flex sm:block items-center justify-between sm:text-right">
                        <span className="sm:hidden text-[11px] uppercase text-ink-muted">
                          {order.payment_method === 'cod' ? 'COD' : order.payment_method}
                        </span>
                        <span
                          className={`text-[13px] font-mono font-semibold tabular-nums ${
                            isDimmedAmount ? 'text-ink-muted line-through' : 'text-ink'
                          }`}
                        >
                          {formatTaka(order.total_amount, lang)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Quick Actions Panel — Clean neutral interactive rows */}
        <div className="lg:col-span-4 bg-surface border border-border rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-border-subtle">
            <h2 className="font-display text-[14px] font-semibold text-ink tracking-[-0.01em]">
              {t.dashboard.quickActions}
            </h2>
          </div>
          <div className="divide-y divide-border-subtle">
            {[
              {
                id: 'products' as AdminSection,
                label: lang === 'bn' ? 'পণ্য যোগ করুন' : 'Add Product',
                desc: lang === 'bn' ? 'নতুন পণ্য ও স্টক যুক্ত করুন' : 'Create listing & inventory',
                icon: Plus,
              },
              {
                id: 'coupons' as AdminSection,
                label: lang === 'bn' ? 'প্রোমো কোড' : 'Promo Codes',
                desc: lang === 'bn' ? 'ডিসকাউন্ট ও কুপন অফার' : 'Manage discounts & offers',
                icon: Tag,
              },
              {
                id: 'payments' as AdminSection,
                label: lang === 'bn' ? 'পেমেন্ট সেটআপ' : 'Payments & Delivery',
                desc: lang === 'bn' ? 'বিকাশ, নগদ ও ডেলিভারি চার্জ' : 'bKash, Nagad & shipping',
                icon: CreditCard,
              },
              {
                id: 'design' as AdminSection,
                label: lang === 'bn' ? 'দোকান ডিজাইন' : 'Store Design',
                desc: lang === 'bn' ? 'থিম, রঙ ও ব্যানার সাজান' : 'Theme, brand color & banners',
                icon: Palette,
              },
              {
                id: 'landing_pages' as AdminSection,
                label: lang === 'bn' ? 'ল্যান্ডিং পেজ' : 'Landing Pages',
                desc:
                  lang === 'bn'
                    ? 'সিঙ্গেল প্রোডাক্ট অফার পেজ'
                    : 'High-converting offer pages',
                icon: LayoutTemplate,
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onNavigate(action.id)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-surface-subtle border border-border-subtle text-ink-secondary group-hover:text-ink group-hover:border-border flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-ink truncate">
                        {action.label}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">
                        {action.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-ink-muted group-hover:text-ink shrink-0 transition-transform group-hover:translate-x-0.5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Vibrant AreaChart Analytics Modal */}
      {activeReport && (
        <Suspense fallback={null}>
          <AnalyticsReportModal
            open={Boolean(activeReport)}
            reportType={activeReport}
            lang={lang}
            orders={orders}
            products={products}
            onClose={() => setActiveReport(null)}
            onDeleteOrder={onDeleteOrder}
            onDeleteProduct={onDeleteProduct}
          />
        </Suspense>
      )}
    </div>
  );
}
