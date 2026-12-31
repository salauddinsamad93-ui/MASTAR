import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  LayoutDashboard,
  LayoutTemplate,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquare,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useBodyScrollLock } from '../lib/backNavigation';
import { DEFAULT_MASTAR_BRAND_COLOR } from '../lib/branding';
import {
  getContrastTextColor,
  getReadableAccentText,
  hexToRgba,
  isLightHexColor,
} from '../lib/colorUtils';
import { COPY, formatDateTime, formatNumber, PLAN_META } from '../lib/i18n';
import { formatStoreSubdomain, getSellerStorefrontUrl } from '../lib/storeUrl';
import { useIsDarkClass, type SellerThemeMode } from '../lib/theme';
import {
  AdminSection,
  isVipStore,
  Language,
  NotificationRecord,
  OrderRecord,
  ProductRecord,
  StoreRecord,
} from '../types/mastar';
import { AppearanceSelector } from './AppearanceSelector';
import { CommandPalette, type CommandPaletteNavItem } from './ui/CommandPalette';

interface AppShellProps {
  store: StoreRecord;
  lang: Language;
  isVip?: boolean;
  themeMode?: SellerThemeMode;
  onChangeThemeMode?: (mode: SellerThemeMode) => void;
  activeSection: AdminSection;
  canGoBack: boolean;
  onGoBack: () => void;
  mobileMoreOpen: boolean;
  onOpenMobileMore: () => void;
  onCloseMobileMore: () => void;
  onSelectFromMore: (section: AdminSection) => void;
  pendingOrdersCount: number;
  unreadMessagesCount?: number;
  unreadSupportCount?: number;
  orders?: OrderRecord[];
  products?: ProductRecord[];
  onSelectOrderFromCommand?: (order: OrderRecord) => void;
  onSelectProductFromCommand?: (product: ProductRecord) => void;
  notifications: NotificationRecord[];
  bellOpen: boolean;
  onToggleBell: () => void;
  onCloseBell: () => void;
  onMarkNotificationRead: (id: string) => void;
  onDeleteNotifications: (ids: string[]) => Promise<void>;
  onClearReadNotifications: () => Promise<void>;
  onClearAllNotifications: () => Promise<void>;
  onSelectSection: (section: AdminSection) => void;
  onOpenNotifications: (tab?: 'alerts' | 'settings') => void;
  onOpenSupport?: () => void;
  aiLogoUrl?: string | null;
  onOpenAiAssistant?: () => void;
  onOpenSubscription?: () => void;
  onOpenPlatformTerms?: () => void;
  onToggleLang: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function AppShell({
  store,
  lang,
  isVip = false,
  themeMode = 'system',
  onChangeThemeMode,
  activeSection,
  canGoBack,
  onGoBack,
  mobileMoreOpen,
  onOpenMobileMore,
  onCloseMobileMore,
  onSelectFromMore,
  pendingOrdersCount,
  unreadMessagesCount = 0,
  unreadSupportCount = 0,
  orders = [],
  products = [],
  onSelectOrderFromCommand,
  onSelectProductFromCommand,
  notifications,
  bellOpen,
  onToggleBell,
  onCloseBell,
  onMarkNotificationRead,
  onDeleteNotifications,
  onClearReadNotifications,
  onClearAllNotifications,
  onSelectSection,
  onOpenNotifications,
  onOpenSupport,
  aiLogoUrl,
  onOpenAiAssistant,
  onOpenSubscription,
  onOpenPlatformTerms,
  onToggleLang,
  onSignOut,
  children,
}: AppShellProps) {
  const t = COPY[lang];
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [aiLogoImgFailed, setAiLogoImgFailed] = useState(false);
  const [deletingBellId, setDeletingBellId] = useState<string | null>(null);
  const [clearingBellRead, setClearingBellRead] = useState(false);
  const [clearingBellAll, setClearingBellAll] = useState(false);
  const [bellError, setBellError] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);

  React.useEffect(() => {
    const onCmdKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => {
          const next = !open;
          if (next) {
            if (bellOpen) onCloseBell();
            if (mobileMoreOpen) onCloseMobileMore();
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onCmdKey);
    return () => window.removeEventListener('keydown', onCmdKey);
  }, [bellOpen, mobileMoreOpen, onCloseBell, onCloseMobileMore]);

  React.useEffect(() => {
    setAiLogoImgFailed(false);
  }, [aiLogoUrl]);

  React.useEffect(() => {
    setLogoImgFailed(false);
  }, [store.logo_url]);

  React.useEffect(() => {
    if (!bellOpen) setBellError(null);
  }, [bellOpen]);

  useBodyScrollLock(mobileMoreOpen || bellOpen);

  React.useEffect(() => {
    if (!mobileMoreOpen && !bellOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const hasHigherDialog = Array.from(
        document.querySelectorAll('[role="dialog"][aria-modal="true"]')
      ).some((el) => !el.hasAttribute('data-app-shell-overlay'));
      if (hasHigherDialog) return;
      if (bellOpen) onCloseBell();
      else if (mobileMoreOpen) onCloseMobileMore();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMoreOpen, bellOpen, onCloseBell, onCloseMobileMore]);

  const readCount = notifications.filter((n) => n.is_read).length;

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const vipAccount = Boolean(isVip || isVipStore(store));
  const hideSubscription = vipAccount || !onOpenSubscription;
  const planMeta = PLAN_META[store.plan || 'starter'] ?? PLAN_META.starter;
  const isDarkTheme = useIsDarkClass();
  const brandColor = store.primary_color || DEFAULT_MASTAR_BRAND_COLOR;
  const brandContrastText = getContrastTextColor(brandColor);
  const brandIsLight = isLightHexColor(brandColor);
  const brandAccentText = getReadableAccentText(brandColor, isDarkTheme);
  const activeTabStyle: React.CSSProperties = {
    boxShadow: 'var(--shadow-card)',
  };
  const brandButtonStyle: React.CSSProperties = {
    backgroundColor: brandColor,
    color: brandContrastText,
    boxShadow: `0 1px 2px ${hexToRgba(brandColor, brandIsLight ? 0.12 : 0.22)}`,
    border: brandIsLight || isDarkTheme ? '1px solid var(--border-strong)' : '1px solid transparent',
  };
  const subdomainPreview = formatStoreSubdomain(store.subdomain, store.name);
  const sellerStorefrontUrl = getSellerStorefrontUrl(store);

  const overviewNavItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
  ];

  const salesNavItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    badge?: number;
  }> = [
    {
      id: 'orders',
      label: t.nav.orders,
      icon: ShoppingBag,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    { id: 'products', label: t.nav.products, icon: Package },
    {
      id: 'customers',
      label: lang === 'bn' ? 'কাস্টমার তালিকা' : 'Customers',
      icon: Users,
    },
    { id: 'reviews', label: t.nav.reviews, icon: MessageSquare },
    {
      id: 'messages',
      label: lang === 'bn' ? 'মেসেজ' : 'Messages',
      icon: MessageCircle,
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
    },
    {
      id: 'payments',
      label: lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি' : 'Payments & Delivery',
      icon: CreditCard,
    },
  ];

  const growthNavItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    badge?: number;
  }> = [
    {
      id: 'design',
      label: lang === 'bn' ? 'দোকান ডিজাইন' : 'Store Design',
      icon: Palette,
    },
    {
      id: 'landing_pages',
      label: lang === 'bn' ? 'ল্যান্ডিং পেজ বিল্ডার' : 'Landing Pages',
      icon: LayoutTemplate,
    },
    {
      id: 'coupons',
      label: lang === 'bn' ? 'প্রোমো কোড ও কুপন' : 'Promo Codes',
      icon: Tag,
    },
    {
      id: 'marketing',
      label: lang === 'bn' ? 'মার্কেটিং ও পলিসি' : 'Marketing & Policies',
      icon: Megaphone,
    },
    {
      id: 'blocklist',
      label: lang === 'bn' ? 'ফেক অর্ডার ব্লক লিস্ট' : 'Fraud Blocklist',
      icon: ShieldAlert,
    },
  ];

  const manageShopItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'landing_pages',
      label: lang === 'bn' ? 'ল্যান্ডিং পেজ বিল্ডার' : 'Landing Page Builder',
      icon: LayoutTemplate,
    },
    {
      id: 'coupons',
      label: lang === 'bn' ? 'প্রোমো কোড ও কুপন' : 'Promo Codes',
      icon: Tag,
    },
    {
      id: 'customers',
      label: lang === 'bn' ? 'কাস্টমার তালিকা' : 'Customers',
      icon: Users,
    },
    {
      id: 'blocklist',
      label: lang === 'bn' ? 'ফেক অর্ডার ব্লক লিস্ট' : 'Fake Order Block List',
      icon: ShieldAlert,
    },
    {
      id: 'marketing',
      label: lang === 'bn' ? 'মার্কেটিং ও পলিসি' : 'Marketing & Policies',
      icon: Megaphone,
    },
  ];

  const commandNavItems: CommandPaletteNavItem[] = [
    ...overviewNavItems.map((i) => ({ ...i, group: lang === 'bn' ? 'ওভারভিউ' : 'Overview' })),
    ...salesNavItems.map((i) => ({ ...i, group: lang === 'bn' ? 'বিক্রয় ও ক্যাটালগ' : 'Sales & Catalog' })),
    ...growthNavItems.map((i) => ({ ...i, group: lang === 'bn' ? 'গ্রোথ ও স্টোর' : 'Growth & Storefront' })),
    {
      id: 'billing',
      label: lang === 'bn' ? 'প্ল্যান ও বিলিং' : 'Plan & Billing',
      group: lang === 'bn' ? 'সিস্টেম' : 'System',
      icon: Crown,
    },
    {
      id: 'account',
      label: lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile',
      group: lang === 'bn' ? 'সিস্টেম' : 'System',
      icon: User,
    },
    {
      id: 'notifications',
      label: lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings',
      group: lang === 'bn' ? 'সিস্টেম' : 'System',
      icon: Bell,
    },
    {
      id: 'support',
      label: lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support',
      group: lang === 'bn' ? 'সিস্টেম' : 'System',
      icon: Headphones,
      badge: unreadSupportCount > 0 ? unreadSupportCount : undefined,
    },
  ];

  const allSectionLabels: Record<AdminSection, string> = {
    dashboard: t.nav.dashboard,
    products: t.nav.products,
    landing_pages: lang === 'bn' ? 'ল্যান্ডিং পেজ বিল্ডার' : 'Landing Page Builder',
    orders: t.nav.orders,
    reviews: t.nav.reviews,
    messages: lang === 'bn' ? 'কাস্টমার মেসেজ' : 'Customer Messages',
    design: lang === 'bn' ? 'দোকান ডিজাইন ও সেটিংস' : 'Store Design & Settings',
    payments: lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি' : 'Payments & Delivery',
    billing: lang === 'bn' ? 'বিলিং ও প্ল্যান' : 'Billing & Plan',
    notifications: lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications',
    coupons: lang === 'bn' ? 'প্রোমো কোড ও কুপন' : 'Promo Codes',
    customers: lang === 'bn' ? 'কাস্টমার তালিকা' : 'Customers',
    blocklist: lang === 'bn' ? 'ফেক অর্ডার ব্লক লিস্ট' : 'Fake Order Block List',
    marketing: lang === 'bn' ? 'মার্কেটিং ও পলিসি' : 'Marketing & Policies',
    account: lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile',
    support: lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support',
  };

  const activeNavLabel = allSectionLabels[activeSection] ?? t.nav.dashboard;

  const isMoreSectionActive =
    activeSection === 'landing_pages' ||
    activeSection === 'messages' ||
    activeSection === 'design' ||
    activeSection === 'payments' ||
    activeSection === 'billing' ||
    activeSection === 'coupons' ||
    activeSection === 'customers' ||
    activeSection === 'blocklist' ||
    activeSection === 'marketing' ||
    activeSection === 'account' ||
    activeSection === 'support';

  const moreBadgeCount = unreadMessagesCount + unreadSupportCount;

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-canvas text-ink flex">
      {/* Desktop Sidebar Rail (Dub/Polaris framed shell) */}
      <aside
        className={`hidden lg:flex lg:h-screen lg:overflow-hidden flex-col shrink-0 bg-canvas transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {/* Brand Row */}
        <div
          className={`h-[52px] flex items-center ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3.5'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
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
                  <Store className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0 flex items-center gap-1.5">
                <span className="font-display font-semibold text-[14px] text-ink tracking-[-0.02em] truncate">
                  {store.name}
                </span>
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: brandAccentText }}
                  title={lang === 'bn' ? 'লাইভ স্টোর' : 'Live store'}
                />
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? `${store.name} — Expand sidebar` : 'Collapse sidebar'}
            className={`${
              sidebarCollapsed ? 'w-9 h-9' : 'w-7 h-7'
            } flex items-center justify-center text-ink-muted hover:text-ink rounded-lg hover:bg-surface-hover transition-colors cursor-pointer shrink-0`}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Store Subdomain & Plan Micro Card */}
        {!sidebarCollapsed && (
          <div className="px-3 pb-2.5">
            <div className="px-2.5 py-1.5 rounded-lg bg-surface border border-border flex items-center justify-between gap-2 text-[11px] shadow-[var(--shadow-card)]">
              <span className="font-mono text-ink-muted truncate">{subdomainPreview}</span>
              <span
                className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium leading-none ${planMeta.style}`}
              >
                {vipAccount ? 'VIP' : lang === 'bn' ? planMeta.bn : planMeta.en}
              </span>
            </div>
          </div>
        )}

        {/* Navigation Links — Grouped with calm micro-labels */}
        <nav className="flex-1 min-h-0 px-2.5 pb-2 space-y-4 overflow-y-auto">
          {[
            { label: lang === 'bn' ? 'ওভারভিউ' : 'Overview', items: overviewNavItems },
            { label: lang === 'bn' ? 'বিক্রয় ও ক্যাটালগ' : 'Sales & Catalog', items: salesNavItems },
            { label: lang === 'bn' ? 'গ্রোথ ও স্টোর' : 'Growth', items: growthNavItems },
          ].map((group) => (
            <div key={group.label} className="space-y-0.5">
              {!sidebarCollapsed && (
                <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    style={active ? activeTabStyle : undefined}
                    className={`relative w-full h-[34px] rounded-lg flex items-center text-[13px] active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap ${
                      sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
                    } ${
                      active
                        ? 'bg-surface text-ink font-medium ring-1 ring-border'
                        : 'text-ink-secondary font-normal hover:bg-surface-hover hover:text-ink'
                    }`}
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                        style={{ backgroundColor: brandAccentText }}
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? '' : 'text-ink-muted'}`}
                      style={active ? { color: brandAccentText } : undefined}
                    />
                    {!sidebarCollapsed && (
                      <span className="flex-1 text-left truncate">{item.label}</span>
                    )}
                    {!sidebarCollapsed && item.badge !== undefined && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-medium bg-accent-soft text-accent-fg leading-none">
                        {formatNumber(item.badge, lang)}
                      </span>
                    )}
                    {sidebarCollapsed && item.badge !== undefined && (
                      <span
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* System / Store Footer Group inside scroll on short screens */}
          <div className="space-y-0.5 pt-2 border-t border-border">
            {!sidebarCollapsed && (
              <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                {lang === 'bn' ? 'সিস্টেম' : 'System'}
              </p>
            )}

            <button
              type="button"
              onClick={() => onSelectSection('account')}
              title={
                sidebarCollapsed
                  ? lang === 'bn'
                    ? 'আমার অ্যাকাউন্ট ও প্রোফাইল'
                    : 'Account & Profile'
                  : undefined
              }
              style={activeSection === 'account' ? activeTabStyle : undefined}
              className={`relative w-full h-[34px] rounded-lg flex items-center text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
              } ${
                activeSection === 'account'
                  ? 'bg-surface text-ink font-medium ring-1 ring-border'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface-hover'
              }`}
            >
              {activeSection === 'account' && (
                <span
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                  style={{ backgroundColor: brandAccentText }}
                  aria-hidden="true"
                />
              )}
              {store.owner_avatar_url ? (
                <img
                  src={store.owner_avatar_url}
                  alt={store.owner_name || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded object-cover shrink-0 border border-border"
                />
              ) : (
                <User
                  className={`w-4 h-4 shrink-0 ${
                    activeSection === 'account' ? '' : 'text-ink-muted'
                  }`}
                  style={activeSection === 'account' ? { color: brandAccentText } : undefined}
                />
              )}
              {!sidebarCollapsed && (
                <span className="truncate">
                  {lang === 'bn' ? 'আমার অ্যাকাউন্ট' : 'Account & Profile'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenNotifications('settings')}
              title={
                sidebarCollapsed
                  ? lang === 'bn'
                    ? 'নোটিফিকেশন সেটিংস'
                    : 'Notification Settings'
                  : undefined
              }
              style={activeSection === 'notifications' ? activeTabStyle : undefined}
              className={`relative w-full h-[34px] rounded-lg flex items-center text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
              } ${
                activeSection === 'notifications'
                  ? 'bg-surface text-ink font-medium ring-1 ring-border'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface-hover'
              }`}
            >
              {activeSection === 'notifications' && (
                <span
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                  style={{ backgroundColor: brandAccentText }}
                  aria-hidden="true"
                />
              )}
              <Bell
                className={`w-4 h-4 shrink-0 ${
                  activeSection === 'notifications' ? '' : 'text-ink-muted'
                }`}
                style={activeSection === 'notifications' ? { color: brandAccentText } : undefined}
              />
              {!sidebarCollapsed && (
                <span className="truncate">
                  {lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notifications'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('support')}
              title={
                sidebarCollapsed
                  ? lang === 'bn'
                    ? 'হেল্প ও সাপোর্ট'
                    : 'Help & Support'
                  : undefined
              }
              style={activeSection === 'support' ? activeTabStyle : undefined}
              className={`relative w-full h-[34px] rounded-lg flex items-center text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
              } ${
                activeSection === 'support'
                  ? 'bg-surface text-ink font-medium ring-1 ring-border'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface-hover'
              }`}
            >
              {activeSection === 'support' && (
                <span
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                  style={{ backgroundColor: brandAccentText }}
                  aria-hidden="true"
                />
              )}
              <div className="relative shrink-0">
                <Headphones
                  className={`w-4 h-4 ${
                    activeSection === 'support' ? '' : 'text-ink-muted'
                  }`}
                  style={activeSection === 'support' ? { color: brandAccentText } : undefined}
                />
                {sidebarCollapsed && unreadSupportCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-accent" />
                )}
              </div>
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left truncate">
                    {lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support'}
                  </span>
                  {unreadSupportCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-medium bg-accent-soft text-accent-fg leading-none">
                      {unreadSupportCount > 9
                        ? lang === 'bn'
                          ? '৯+'
                          : '9+'
                        : formatNumber(unreadSupportCount, lang)}
                    </span>
                  )}
                </>
              )}
            </button>

            {!hideSubscription && (
              <button
                type="button"
                onClick={() => onSelectSection('billing')}
                title={
                  sidebarCollapsed
                    ? lang === 'bn'
                      ? 'প্ল্যান ও বিলিং'
                      : 'Plan & Billing'
                    : undefined
                }
                className={`w-full h-[34px] rounded-lg flex items-center text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeSection === 'billing'
                    ? 'bg-surface-hover text-ink'
                    : 'text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-500/15'
                } ${
                  sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
                }`}
              >
                <Crown className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                {!sidebarCollapsed && (
                  <span className="truncate">
                    {lang === 'bn' ? 'প্ল্যান ও বিলিং' : 'Plan & Billing'}
                  </span>
                )}
              </button>
            )}

            {onOpenPlatformTerms && (
              <button
                type="button"
                onClick={onOpenPlatformTerms}
                title={
                  sidebarCollapsed
                    ? lang === 'bn'
                      ? 'MASTAR প্ল্যাটফর্ম শর্তাবলী'
                      : 'Platform Terms'
                    : undefined
                }
                className={`w-full h-[34px] rounded-lg flex items-center text-[13px] text-ink-secondary hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer whitespace-nowrap ${
                  sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0 text-ink-muted" />
                {!sidebarCollapsed && (
                  <span className="truncate">
                    {lang === 'bn' ? 'প্ল্যাটফর্ম শর্তাবলী' : 'Platform Terms'}
                  </span>
                )}
              </button>
            )}
          </div>
        </nav>

        {/* Bottom Sidebar Controls */}
        <div className="p-2.5 border-t border-border space-y-1.5">
          {!sidebarCollapsed && onChangeThemeMode && (
            <AppearanceSelector
              mode={themeMode}
              onChange={onChangeThemeMode}
              lang={lang}
              primaryColor={brandColor}
              compact
            />
          )}

          <button
            type="button"
            onClick={onSignOut}
            title={sidebarCollapsed ? t.nav.signOut : undefined}
            className={`w-full h-[34px] rounded-lg flex items-center text-[13px] text-ink-secondary hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-rose-500/10 transition-colors cursor-pointer whitespace-nowrap ${
              sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0 text-ink-muted" />
            {!sidebarCollapsed && <span className="truncate">{t.nav.signOut}</span>}
          </button>
        </div>
      </aside>

      {/* Main Framed Workspace Panel */}
      <div className="flex-1 min-w-0 flex flex-col lg:h-screen lg:p-2 lg:pl-0">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-surface lg:rounded-2xl lg:border lg:border-border lg:shadow-[var(--shadow-workspace)] overflow-x-clip lg:overflow-hidden">
          {/* Top Header Bar (52px) */}
          <header className="sticky top-0 lg:static shrink-0 z-30 h-[52px] bg-surface/95 backdrop-blur-md border-b border-border-subtle px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
            {/* Left Zone: Back Arrow + Breadcrumb */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {activeSection !== 'dashboard' || canGoBack ? (
                <button
                  type="button"
                  onClick={onGoBack}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-surface-subtle hover:bg-surface-hover text-ink-secondary hover:text-ink active:scale-[0.94] transition-all shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div
                  className={`lg:hidden w-7 h-7 rounded-md flex items-center justify-center shrink-0 overflow-hidden ${
                    (store.logo_url && !logoImgFailed) || brandIsLight
                      ? 'border border-border'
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
                    <Store className="w-3.5 h-3.5" />
                  )}
                </div>
              )}
              <div className="flex items-center gap-1.5 min-w-0 text-[13px]">
                <span className="hidden sm:inline text-ink-muted truncate max-w-[160px]">
                  {store.name}
                </span>
                <span className="hidden sm:inline text-border-strong" aria-hidden="true">
                  /
                </span>
                <span className="font-display font-semibold text-ink truncate leading-tight">
                  {activeNavLabel}
                </span>
              </div>
            </div>

            {/* Right Zone: Command Trigger, Language, AI, Bell, View Store */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label={lang === 'bn' ? 'কুইক জাম্প খুলুন' : 'Open quick jump'}
                className="hidden md:inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-border bg-surface-subtle hover:bg-surface-hover text-ink-muted hover:text-ink text-[12px] transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="pr-2">{lang === 'bn' ? 'খুঁজুন...' : 'Quick jump...'}</span>
                <kbd className="px-1.5 py-0.5 rounded border border-border bg-surface font-mono text-[10px] leading-none text-ink-muted">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={onToggleLang}
                aria-label="Toggle language"
                title={lang === 'en' ? 'বাংলা ভাষায় পরিবর্তন করুন' : 'Switch to English'}
                className="inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 text-[11px] sm:text-[12px] font-medium text-ink-secondary hover:text-ink bg-surface-subtle hover:bg-surface-hover border border-border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 shrink-0 text-ink-muted" />
                <span className="hidden sm:inline">{lang === 'en' ? 'বাংলা' : 'EN'}</span>
                <span className="sm:hidden">{lang === 'en' ? 'বাং' : 'EN'}</span>
              </button>

              {/* MASTAR AI Assistant Shortcut (hidden when AI gateway is not configured) */}
              {onOpenAiAssistant && (
                <button
                  type="button"
                  onClick={onOpenAiAssistant}
                  title={lang === 'bn' ? 'MASTAR AI অ্যাসিস্ট্যান্ট' : 'MASTAR AI Assistant'}
                  aria-label={lang === 'bn' ? 'MASTAR AI অ্যাসিস্ট্যান্ট' : 'MASTAR AI Assistant'}
                  className="relative w-8 h-8 flex items-center justify-center rounded-lg border border-transparent hover:border-border hover:bg-surface-hover text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                >
                  {aiLogoUrl && !aiLogoImgFailed ? (
                    <img
                      src={aiLogoUrl}
                      alt="MASTAR AI"
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-contain"
                      onError={() => setAiLogoImgFailed(true)}
                    />
                  ) : (
                    <Sparkles className="w-4 h-4 text-accent" />
                  )}
                </button>
              )}

              {/* Notifications Bell */}
              <button
                type="button"
                onClick={onToggleBell}
                aria-label={t.header.notifications}
                aria-expanded={bellOpen}
                className={`relative w-8 h-8 flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  bellOpen || activeSection === 'notifications'
                    ? 'bg-surface-hover border-border-strong text-ink'
                    : 'border-transparent hover:border-border hover:bg-surface-hover text-ink-secondary hover:text-ink'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono tabular-nums font-semibold flex items-center justify-center ring-2 ring-surface">
                    {unreadCount > 9 ? (lang === 'bn' ? '৯+' : '9+') : formatNumber(unreadCount, lang)}
                  </span>
                )}
              </button>

              {/* Primary Storefront CTA */}
              <button
                type="button"
                onClick={() => {
                  window.location.href = sellerStorefrontUrl;
                }}
                aria-label={lang === 'en' ? 'View My Store' : 'আমার দোকান দেখুন'}
                title={lang === 'en' ? 'View My Store' : 'আমার দোকান দেখুন'}
                style={brandButtonStyle}
                className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[32px] px-2 sm:px-3 text-[12px] font-medium rounded-lg hover:brightness-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {lang === 'en' ? 'View Store' : 'দোকান দেখুন'}
                </span>
              </button>
            </div>
          </header>

          {/* Main Content Viewport */}
          <div className="flex-1 min-w-0 lg:overflow-y-auto">
            <main className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-7 py-5 sm:py-6 pb-24 lg:pb-10">
              {children}
            </main>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar (< lg) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/92 backdrop-blur-md border-t border-border pb-safe">
        <div className="grid grid-cols-5 h-[56px] items-center">
          {[
            { id: 'dashboard' as const, label: t.nav.dashboard, icon: LayoutDashboard },
            { id: 'products' as const, label: t.nav.products, icon: Package },
            {
              id: 'orders' as const,
              label: t.nav.orders,
              icon: ShoppingBag,
              badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
            },
            { id: 'reviews' as const, label: t.nav.reviews, icon: MessageSquare },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                }}
                style={active ? { color: brandAccentText } : undefined}
                className={`relative min-w-0 min-h-[48px] px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] leading-none font-medium active:scale-[0.94] transition-all cursor-pointer ${
                  active ? 'font-semibold' : 'text-ink-muted'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 inset-x-4 h-[2px] rounded-b-full"
                    style={{ backgroundColor: brandAccentText }}
                    aria-hidden="true"
                  />
                )}
                <div className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono tabular-nums font-semibold flex items-center justify-center ring-2 ring-surface">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              if (mobileMoreOpen) onCloseMobileMore();
              else onOpenMobileMore();
            }}
            style={isMoreSectionActive ? { color: brandAccentText } : undefined}
            className={`relative min-w-0 min-h-[48px] px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] leading-none font-medium active:scale-[0.94] transition-all cursor-pointer ${
              isMoreSectionActive ? 'font-semibold' : 'text-ink-muted'
            }`}
          >
            {isMoreSectionActive && (
              <span
                className="absolute top-0 inset-x-4 h-[2px] rounded-b-full"
                style={{ backgroundColor: brandAccentText }}
                aria-hidden="true"
              />
            )}
            <div className="relative">
              <Menu className="w-[18px] h-[18px]" />
              {moreBadgeCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono tabular-nums font-semibold flex items-center justify-center ring-2 ring-surface">
                  {moreBadgeCount > 9 ? '9+' : moreBadgeCount}
                </span>
              )}
            </div>
            <span className="truncate max-w-full">{t.nav.more}</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet Drawer */}
      {mobileMoreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-app-shell-overlay="true"
          aria-label={lang === 'bn' ? 'আরও মেনু' : 'More menu'}
          className="lg:hidden fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end"
          onClick={onCloseMobileMore}
        >
          <div
            className="w-full max-h-[88vh] overflow-y-auto bg-surface rounded-t-2xl p-5 pb-8 space-y-4 border-t border-border shadow-[var(--shadow-popover)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-border-strong rounded-full mx-auto" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onGoBack}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-surface-subtle hover:bg-surface-hover text-ink-secondary shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <p className="font-display font-semibold text-[15px] text-ink truncate">
                    {store.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted">
                    <span className="font-mono truncate max-w-[185px]">{subdomainPreview}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0 whitespace-nowrap font-medium text-ink-secondary">
                      {vipAccount ? 'VIP' : lang === 'bn' ? planMeta.bn : planMeta.en}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobileMore}
                aria-label="Close menu"
                className="w-8 h-8 flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-hover rounded-lg shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Jump Button on Mobile */}
            <button
              type="button"
              onClick={() => {
                onCloseMobileMore();
                window.setTimeout(() => setCommandOpen(true), 40);
              }}
              className="w-full h-9 px-3 rounded-lg border border-border bg-surface-subtle hover:bg-surface-hover flex items-center gap-2 text-[12px] text-ink-muted cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'দ্রুত পেজ খুঁজুন...' : 'Jump to any page or action...'}</span>
            </button>

            {/* Appearance Toggle (Light / Dark / System Default) */}
            {onChangeThemeMode && (
              <div className="space-y-1.5">
                <p className="px-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                  {lang === 'bn' ? 'অ্যাপিয়ারেন্স (থিম মোড)' : 'Appearance'}
                </p>
                <AppearanceSelector
                  mode={themeMode}
                  onChange={onChangeThemeMode}
                  lang={lang}
                  primaryColor={brandColor}
                />
              </div>
            )}

            {/* Customer Engagement: Customers & Messages */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSelectFromMore('customers')}
                className={`min-h-[54px] px-3 py-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  activeSection === 'customers'
                    ? 'bg-surface-hover border-border-strong text-ink font-semibold'
                    : 'bg-surface-subtle border-border text-ink hover:bg-surface-hover'
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-surface border border-border text-ink-secondary flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">
                    {lang === 'bn' ? 'কাস্টমার' : 'Customers'}
                  </p>
                  <p className="text-[10px] text-ink-muted truncate">
                    {lang === 'bn' ? 'তালিকা ও অর্ডার' : 'Directory'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectFromMore('messages')}
                className={`min-h-[54px] px-3 py-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  activeSection === 'messages'
                    ? 'bg-surface-hover border-border-strong text-ink font-semibold'
                    : 'bg-surface-subtle border-border text-ink hover:bg-surface-hover'
                }`}
              >
                <span className="relative w-8 h-8 rounded-lg bg-surface border border-border text-ink-secondary flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                  {unreadMessagesCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono tabular-nums font-semibold flex items-center justify-center ring-2 ring-surface">
                      {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                    </span>
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">
                    {lang === 'bn' ? 'মেসেজ' : 'Messages'}
                  </p>
                  <p className="text-[10px] text-ink-muted truncate">
                    {unreadMessagesCount > 0
                      ? lang === 'bn'
                        ? `${unreadMessagesCount}টি নতুন`
                        : `${unreadMessagesCount} unread`
                      : lang === 'bn'
                        ? 'কাস্টমার চ্যাট'
                        : 'Inbox'}
                  </p>
                </div>
              </button>
            </div>

            {/* Store Settings */}
            <div className="space-y-0.5">
              <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                {lang === 'bn' ? 'দোকান সেটিংস' : 'Store Settings'}
              </p>
              <button
                type="button"
                onClick={() => onSelectFromMore('design')}
                className={`w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] ${
                  activeSection === 'design'
                    ? 'bg-surface-hover text-ink font-semibold'
                    : 'text-ink-secondary hover:bg-surface-hover hover:text-ink font-medium'
                }`}
              >
                <span className="w-7 h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                  <Palette className="w-3.5 h-3.5" />
                </span>
                <span>{lang === 'bn' ? 'দোকান ডিজাইন ও সেটিংস' : 'Store Design & Settings'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectFromMore('payments')}
                className={`w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] ${
                  activeSection === 'payments'
                    ? 'bg-surface-hover text-ink font-semibold'
                    : 'text-ink-secondary hover:bg-surface-hover hover:text-ink font-medium'
                }`}
              >
                <span className="w-7 h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                  <CreditCard className="w-3.5 h-3.5" />
                </span>
                <span>{lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি' : 'Payments & Delivery'}</span>
              </button>
              {!hideSubscription && (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] font-medium text-amber-800 dark:text-amber-300 bg-amber-100/60 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-md bg-amber-200/60 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Crown className="w-3.5 h-3.5" />
                  </span>
                  <span>{lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectFromMore('account')}
                className={`w-full min-h-[46px] px-2.5 py-1.5 rounded-lg flex items-center gap-3 text-left text-[13px] cursor-pointer ${
                  activeSection === 'account'
                    ? 'bg-surface-hover text-ink font-semibold'
                    : 'text-ink-secondary hover:bg-surface-hover hover:text-ink font-medium'
                }`}
              >
                {store.owner_avatar_url ? (
                  <img
                    src={store.owner_avatar_url}
                    alt={store.owner_name || 'Account'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-md object-cover shrink-0 border border-border"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">
                    {lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile'}
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    {store.owner_name?.trim() ||
                      (lang === 'bn'
                        ? 'ব্যক্তিগত মালিক প্রোফাইল ও পাসওয়ার্ড'
                        : 'Private owner profile & password')}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenNotifications('settings');
                }}
                className="w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] font-medium text-ink-secondary hover:text-ink hover:bg-surface-hover"
              >
                <span className="w-7 h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                  <Bell className="w-3.5 h-3.5" />
                </span>
                <span>{lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectFromMore('support')}
                className={`w-full min-h-[46px] px-2.5 py-1.5 rounded-lg flex items-center gap-3 text-left text-[13px] cursor-pointer ${
                  activeSection === 'support'
                    ? 'bg-surface-hover text-ink font-semibold'
                    : 'text-ink-secondary hover:bg-surface-hover hover:text-ink font-medium'
                }`}
              >
                <span className="relative w-7 h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                  <Headphones className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">
                    {lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support'}
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    {unreadSupportCount > 0
                      ? lang === 'bn'
                        ? `${unreadSupportCount}টি নতুন সাপোর্ট উত্তর`
                        : `${unreadSupportCount} unread reply`
                      : lang === 'bn'
                        ? 'MASTAR ফাউন্ডার ও সরাসরি চ্যাট'
                        : 'Founder contact & direct chat'}
                  </p>
                </div>
                {unreadSupportCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-accent-soft text-accent-fg text-[10px] font-mono tabular-nums font-semibold shrink-0">
                    {unreadSupportCount > 9 ? '9+' : unreadSupportCount}
                  </span>
                )}
              </button>
            </div>

            {/* Manage Shop / Growth Tools */}
            <div className="pt-3 border-t border-border-subtle space-y-0.5">
              <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                {lang === 'bn' ? 'দোকান ম্যানেজ ও গ্রোথ টুলস' : 'Growth Tools'}
              </p>
              {manageShopItems
                .filter((item) => item.id !== 'customers')
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectFromMore(item.id)}
                      className={`w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] ${
                        active
                          ? 'bg-surface-hover text-ink font-semibold'
                          : 'text-ink-secondary hover:bg-surface-hover hover:text-ink font-medium'
                      }`}
                    >
                      <span className="w-7 h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </div>

            <div className="pt-3 border-t border-border-subtle space-y-0.5">
              {!hideSubscription && (
                <button
                  type="button"
                  onClick={() => onSelectFromMore('billing')}
                  className={`w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] cursor-pointer ${
                    activeSection === 'billing'
                      ? 'bg-surface-hover text-ink font-semibold'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-hover font-medium'
                  }`}
                >
                  <span className="w-7 h-7 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-900/70 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Crown className="w-3.5 h-3.5" />
                  </span>
                  <span>{lang === 'bn' ? 'প্ল্যান ও বিলিং' : 'Plan & Billing'}</span>
                </button>
              )}
              {onOpenPlatformTerms && (
                <button
                  type="button"
                  onClick={onOpenPlatformTerms}
                  className="w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] font-medium text-ink-secondary hover:text-ink hover:bg-surface-hover cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-md bg-surface-subtle border border-border-subtle text-ink-secondary flex items-center justify-center shrink-0">
                    <FileText className="w-3.5 h-3.5" />
                  </span>
                  <span>
                    {lang === 'bn' ? 'MASTAR প্ল্যাটফর্ম শর্তাবলী' : 'MASTAR Platform Terms'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onSignOut}
                className="w-full h-[42px] px-2.5 rounded-lg flex items-center gap-3 text-[13px] font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-rose-500/10 cursor-pointer"
              >
                <span className="w-7 h-7 rounded-md flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4" />
                </span>
                <span>{t.nav.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Bell Notification Panel */}
      {bellOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[1px] sm:bg-black/20 flex items-end sm:items-start sm:justify-end"
          role="dialog"
          aria-modal="true"
          data-app-shell-overlay="true"
          aria-label={t.header.notifications}
          onClick={onCloseBell}
        >
          <div
            className="w-full h-[86dvh] sm:h-auto sm:max-h-[78vh] sm:w-[410px] sm:mt-[60px] sm:mr-5 bg-surface rounded-t-2xl sm:rounded-xl border border-border shadow-[var(--shadow-popover)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile drag handle */}
            <div className="pt-2.5 pb-1 flex justify-center bg-surface sm:hidden shrink-0">
              <span className="w-10 h-1 rounded-full bg-border-strong" />
            </div>

            {/* Bell Panel Top Header */}
            <div className="px-4 py-3 border-b border-border-subtle bg-surface flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onGoBack}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="sm:hidden w-7 h-7 rounded-md border border-border bg-surface-subtle text-ink-secondary flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-[14px] font-semibold text-ink truncate">
                      {lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
                    </h2>
                    {notifications.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-surface-hover text-ink-secondary text-[10px] font-mono font-medium tabular-nums">
                        {notifications.length}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted truncate">{store.name}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenNotifications('settings')}
                  title={lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}
                  aria-label={lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}
                  className="w-7 h-7 rounded-md hover:bg-surface-hover text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onCloseBell}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="w-7 h-7 rounded-md hover:bg-surface-hover text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Action Toolbar: Clear Read & Clear All */}
            {notifications.length > 0 && (
              <div className="px-4 py-2 border-b border-border-subtle bg-surface-subtle flex items-center justify-between gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenNotifications('alerts')}
                  className="text-[12px] font-medium text-accent-fg hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সবগুলো দেখুন' : 'View all'}
                </button>

                <div className="flex items-center gap-1.5">
                  {readCount > 0 && (
                    <button
                      type="button"
                      disabled={clearingBellRead || clearingBellAll}
                      onClick={async () => {
                        setClearingBellRead(true);
                        setBellError(null);
                        try {
                          await onClearReadNotifications();
                        } catch (err) {
                          setBellError(
                            err instanceof Error
                              ? err.message
                              : lang === 'bn'
                                ? 'পড়া নোটিফিকেশন মুছা যায়নি।'
                                : 'Could not clear read notifications.'
                          );
                        } finally {
                          setClearingBellRead(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-ink-secondary hover:text-ink bg-surface border border-border rounded-md hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
                    >
                      <span>
                        {clearingBellRead
                          ? lang === 'bn'
                            ? 'মুছছে...'
                            : 'Clearing...'
                          : lang === 'bn'
                            ? 'পড়া মুছুন'
                            : 'Clear read'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={clearingBellAll || clearingBellRead}
                    onClick={async () => {
                      setClearingBellAll(true);
                      setBellError(null);
                      try {
                        await onClearAllNotifications();
                      } catch (err) {
                        setBellError(
                          err instanceof Error
                            ? err.message
                            : lang === 'bn'
                              ? 'সব নোটিফিকেশন মুছা যায়নি।'
                              : 'Could not clear all notifications.'
                        );
                      } finally {
                        setClearingBellAll(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-500/10 hover:bg-rose-100 border border-rose-200/80 dark:border-rose-500/25 rounded-md disabled:opacity-50 cursor-pointer"
                  >
                    <span>
                      {clearingBellAll
                        ? lang === 'bn'
                          ? 'মুছছে...'
                          : 'Clearing...'
                        : lang === 'bn'
                          ? 'সব মুছুন'
                          : 'Clear all'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {bellError && (
              <div className="mx-4 mt-3 p-2.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2 shrink-0">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bellError}</span>
              </div>
            )}

            {/* Notification Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-border-subtle bg-surface pb-safe">
              {notifications.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-surface-subtle border border-border text-ink-muted flex items-center justify-center mx-auto">
                    <Bell className="w-4 h-4" />
                  </div>
                  <p className="font-display text-[13px] font-semibold text-ink">
                    {lang === 'bn' ? 'সব পরিষ্কার! কোনো নোটিফিকেশন নেই' : 'All caught up'}
                  </p>
                  <p className="text-[12px] text-ink-muted">
                    {lang === 'bn'
                      ? 'নতুন অর্ডার, রিটার্ন ও অ্যালার্ট এখানে দেখাবে।'
                      : 'New orders, returns, and store alerts will appear here.'}
                  </p>
                </div>
              ) : (
                notifications.map((n) => {
                  const visual =
                    n.type === 'new_orders'
                      ? { icon: ShoppingBag, tone: 'text-ink-secondary' }
                      : n.type === 'cancellations_returns'
                        ? { icon: RotateCcw, tone: 'text-rose-600 dark:text-rose-400' }
                        : n.type === 'low_stock'
                          ? { icon: AlertTriangle, tone: 'text-amber-600 dark:text-amber-400' }
                          : n.type === 'new_reviews'
                            ? { icon: MessageSquare, tone: 'text-emerald-600 dark:text-emerald-400' }
                            : n.type === 'new_messages'
                              ? { icon: MessageCircle, tone: 'text-sky-600 dark:text-sky-400' }
                              : n.type === 'daily_summary'
                                ? { icon: Sparkles, tone: 'text-accent' }
                                : { icon: Bell, tone: 'text-ink-secondary' };
                  const ItemIcon = visual.icon;

                  return (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.is_read) onMarkNotificationRead(n.id);
                      }}
                      className={`px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        n.is_read
                          ? 'bg-surface hover:bg-surface-subtle'
                          : 'bg-accent-soft/45 hover:bg-accent-soft/70'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg bg-surface-subtle border border-border-subtle flex items-center justify-center shrink-0 ${visual.tone}`}
                      >
                        <ItemIcon className="w-3.5 h-3.5" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-[13px] leading-snug ${
                              n.is_read ? 'font-normal text-ink-secondary' : 'font-medium text-ink'
                            }`}
                          >
                            {n.title}
                          </p>
                          <div className="flex items-center gap-1 shrink-0">
                            {!n.is_read && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                                aria-label="Unread"
                              />
                            )}
                            <button
                              type="button"
                              disabled={deletingBellId === n.id}
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (deletingBellId) return;
                                setDeletingBellId(n.id);
                                setBellError(null);
                                try {
                                  await onDeleteNotifications([n.id]);
                                } catch (err) {
                                  setBellError(
                                    err instanceof Error
                                      ? err.message
                                      : lang === 'bn'
                                        ? 'নোটিফিকেশন মুছা যায়নি।'
                                        : 'Could not delete notification.'
                                  );
                                } finally {
                                  setDeletingBellId(null);
                                }
                              }}
                              aria-label={lang === 'bn' ? 'মুছুন' : 'Delete notification'}
                              className="w-6 h-6 rounded-md text-ink-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-300 dark:hover:bg-rose-500/15 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                            >
                              {deletingBellId === n.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                        <p className="text-[12px] text-ink-muted leading-relaxed">{n.message}</p>
                        <p className="text-[11px] text-ink-muted/80 tabular-nums">
                          {formatDateTime(n.created_at, lang)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ⌘K / Ctrl+K Quick Jump Command Palette */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        lang={lang}
        navItems={commandNavItems}
        onSelectSection={onSelectSection}
        orders={orders}
        products={products}
        onSelectOrder={onSelectOrderFromCommand}
        onSelectProduct={onSelectProductFromCommand}
        storefrontUrl={sellerStorefrontUrl}
        themeMode={themeMode}
        onChangeThemeMode={onChangeThemeMode}
        onToggleLang={onToggleLang}
        onOpenAiAssistant={onOpenAiAssistant}
        onOpenNotifications={() => onOpenNotifications('alerts')}
        onOpenSupport={onOpenSupport}
        onOpenSubscription={!hideSubscription ? () => onSelectSection('billing') : undefined}
      />
    </div>
  );
}
