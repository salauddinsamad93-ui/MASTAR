import React, { useState, useEffect } from "react";
import {
  Search,
  Camera,
  Home,
  Bell,
  ShoppingCart,
  User,
  Pause,
  Play,
} from "lucide-react";
import { StoreInfo } from "../types/store";
import { AppLanguage, getTranslations } from "../utils/i18n";
import type { BottomNavTab } from "./BottomNav";

interface HeaderProps {
  store: StoreInfo;
  isLoadingStore?: boolean;
  searchQuery: string;
  language: AppLanguage;
  activeTab?: BottomNavTab | null;
  cartCount?: number;
  unreadMessagesCount?: number;
  onSelectHome?: () => void;
  onSelectMessages?: () => void;
  onSelectCart?: () => void;
  onSelectAccount?: () => void;
  onOpenSearchPage: () => void;
  onGoHome: () => void;
  onOpenImageSearch: () => void;
}

export default function Header({
  store,
  isLoadingStore = false,
  searchQuery,
  language,
  activeTab = "home",
  cartCount = 0,
  unreadMessagesCount = 0,
  onSelectHome,
  onSelectMessages,
  onSelectCart,
  onSelectAccount,
  onOpenSearchPage,
  onGoHome,
  onOpenImageSearch,
}: HeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [store.logoUrl]);

  const t = getTranslations(language);
  const displayName = store.name.trim() || store.slug.trim();

  const announcementText = store.announcementText?.trim() || "";
  const announcementDir = store.announcementDirection || "static";
  const isMarqueePaused = hoverPaused || userPaused;

  const navLabels =
    language === "bn"
      ? {
          home: "হোম",
          messages: "নোটিফিকেশন",
          cart: "কার্ট",
          account: "অ্যাকাউন্ট",
        }
      : {
          home: "Home",
          messages: "Alerts",
          cart: "Cart",
          account: "Account",
        };

  const renderSearchBar = (compactMobile = false) => (
    <div className="relative flex-1 min-w-0 flex items-center">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpenSearchPage}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenSearchPage();
          }
        }}
        aria-label={t.searchPlaceholder}
        className={`w-full min-w-0 h-10 pl-9.5 ${
          compactMobile ? "pr-[96px]" : "pr-[112px]"
        } bg-surface-muted hover:bg-surface-muted/80 rounded-full border border-subtle hover:border-subtle-strong flex items-center cursor-pointer transition-all relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:border-brand`}
      >
        <Search className="w-4 h-4 text-ink-muted absolute left-3.5 pointer-events-none" />
        <span
          className={`text-xs sm:text-sm truncate ${
            searchQuery ? "text-ink font-medium" : "text-ink-muted"
          }`}
        >
          {searchQuery || t.searchPlaceholder}
        </span>
      </div>

      <div className="absolute right-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={onOpenImageSearch}
          aria-label={t.imageSearchTitle}
          title={t.imageSearchTitle}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full text-ink-secondary hover:text-brand hover:bg-brand/10 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <Camera className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenSearchPage}
          aria-label={t.searchBtn}
          className="h-7 sm:h-8 px-3 sm:px-3.5 bg-brand hover:bg-brand-hover text-brand-fg text-[11px] sm:text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.searchBtn}
        </button>
      </div>
    </div>
  );

  const renderBrand = (className: string) => (
    <button
      type="button"
      onClick={onGoHome}
      className={`inline-flex items-center gap-2.5 font-display font-extrabold tracking-[-0.025em] text-ink whitespace-nowrap hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg cursor-pointer ${className}`}
    >
      {isLoadingStore && !displayName && !store.logoUrl ? (
        <span
          aria-label="Loading store"
          className="inline-block h-5 w-24 rounded-md bg-surface-muted animate-pulse"
        />
      ) : (
        <>
          {store.logoUrl && !logoFailed && (
            <img
              src={store.logoUrl}
              alt={displayName || "Store logo"}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setLogoFailed(true)}
              className="h-7 sm:h-8 w-auto max-w-[38px] sm:max-w-[44px] object-contain rounded-md shrink-0"
            />
          )}
          {displayName && <span className="truncate">{displayName}</span>}
        </>
      )}
    </button>
  );

  const desktopNavItems: {
    id: BottomNavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    onClick?: () => void;
  }[] = [
    {
      id: "home",
      label: navLabels.home,
      icon: Home,
      onClick: onSelectHome || onGoHome,
    },
    {
      id: "messages",
      label: navLabels.messages,
      icon: Bell,
      badge: unreadMessagesCount,
      onClick: onSelectMessages,
    },
    {
      id: "cart",
      label: navLabels.cart,
      icon: ShoppingCart,
      badge: cartCount,
      onClick: onSelectCart,
    },
    {
      id: "account",
      label: navLabels.account,
      icon: User,
      onClick: onSelectAccount,
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full max-w-full sf-header-surface backdrop-blur-md border-b">
      {/* Live Seller Announcement Bar with Pause Toggle */}
      {announcementText.length > 0 && (
        <div
          className="mastar-marquee-container relative w-full py-1.5 text-[11px] font-semibold tracking-[0.015em] leading-snug overflow-hidden select-none"
          style={{
            backgroundColor: "var(--sf-promo-bg)",
            color: "var(--sf-promo-fg)",
          }}
          onPointerEnter={() => setHoverPaused(true)}
          onPointerLeave={() => setHoverPaused(false)}
          onTouchStart={() => setHoverPaused(true)}
          onTouchEnd={() => setHoverPaused(false)}
          onTouchCancel={() => setHoverPaused(false)}
        >
          {announcementDir === "static" ? (
            <div className="max-w-7xl mx-auto px-4 text-center truncate">
              {announcementText}
            </div>
          ) : (
            <div className="relative flex items-center pr-9">
              <div className="overflow-hidden flex-1">
                <div
                  className={`mastar-marquee-track ${
                    announcementDir === "ltr"
                      ? "mastar-marquee-ltr"
                      : "mastar-marquee-rtl"
                  } ${isMarqueePaused ? "mastar-marquee-paused" : ""}`}
                >
                  {[0, 1, 2, 3].map((copyIdx) => (
                    <span
                      key={copyIdx}
                      aria-hidden={copyIdx > 0}
                      className="inline-flex items-center whitespace-nowrap pr-12"
                    >
                      <span>{announcementText}</span>
                      <span className="ml-12 opacity-40" aria-hidden="true">
                        •
                      </span>
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUserPaused((p) => !p)}
                aria-label={
                  userPaused
                    ? language === "bn"
                      ? "ঘোষণা চালু করুন"
                      : "Play announcement"
                    : language === "bn"
                    ? "ঘোষণা থামান"
                    : "Pause announcement"
                }
                aria-pressed={userPaused}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-current/15 transition-opacity cursor-pointer"
              >
                {userPaused ? (
                  <Play className="w-2.5 h-2.5 fill-current" />
                ) : (
                  <Pause className="w-2.5 h-2.5 fill-current" />
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mobile Two-Row Header (< md) */}
      <div className="md:hidden w-full px-3 pt-2.5 pb-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 min-w-0">
          {renderBrand("text-[17px] min-w-0 flex-1")}
        </div>
        <div className="flex items-center w-full min-w-0">
          {renderSearchBar(true)}
        </div>
      </div>

      {/* Desktop Single-Row Header (>= md) */}
      <div className="hidden md:flex w-full max-w-7xl mx-auto px-5 h-[66px] items-center gap-4 lg:gap-6">
        {renderBrand("text-lg lg:text-[20px] shrink-0 max-w-[230px]")}
        {renderSearchBar(false)}

        <nav
          aria-label="Primary desktop navigation"
          className="flex items-center gap-1 shrink-0"
        >
          {desktopNavItems.map((item) => {
            if (!item.onClick) return null;
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-label={item.label}
                title={item.label}
                aria-current={isActive ? "page" : undefined}
                className={`relative h-9 px-2.5 lg:px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs lg:text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? "bg-brand/12 text-ink dark:text-brand ring-1 ring-inset ring-brand/30"
                    : "text-ink-secondary hover:text-ink hover:bg-surface-muted"
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon className="w-[17px] h-[17px]" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ring-2 ring-surface bg-sale text-white">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </span>
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
