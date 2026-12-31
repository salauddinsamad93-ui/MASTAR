import React from "react";
import { Home, Bell, ShoppingCart, User } from "lucide-react";

export type BottomNavTab = "home" | "messages" | "cart" | "account";

interface BottomNavProps {
  activeTab: BottomNavTab | null;
  unreadMessagesCount: number;
  cartCount: number;
  language: "en" | "bn";
  onSelectHome: () => void;
  onSelectMessages: () => void;
  onSelectCart: () => void;
  onSelectAccount: () => void;
}

export default function BottomNav({
  activeTab,
  unreadMessagesCount,
  cartCount,
  language,
  onSelectHome,
  onSelectMessages,
  onSelectCart,
  onSelectAccount,
}: BottomNavProps) {
  const labels =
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

  const tabs: {
    id: BottomNavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    onClick: () => void;
  }[] = [
    {
      id: "home",
      label: labels.home,
      icon: Home,
      onClick: onSelectHome,
    },
    {
      id: "messages",
      label: labels.messages,
      icon: Bell,
      badge: unreadMessagesCount,
      onClick: onSelectMessages,
    },
    {
      id: "cart",
      label: labels.cart,
      icon: ShoppingCart,
      badge: cartCount,
      onClick: onSelectCart,
    },
    {
      id: "account",
      label: labels.account,
      icon: User,
      onClick: onSelectAccount,
    },
  ];

  return (
    <nav
      aria-label="Primary bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur-md border-t border-subtle pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-8px_rgba(0,0,0,0.12)]"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-4 h-15 sm:h-16 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={tab.onClick}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
                isActive ? "text-ink dark:text-brand" : "text-ink-muted hover:text-ink"
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-full bg-brand"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`w-5 h-5 ${
                    isActive ? "stroke-[2.3]" : "stroke-[1.85]"
                  }`}
                />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ring-2 ring-surface bg-sale text-white">
                    {tab.badge > 99 ? "99+" : tab.badge}
                  </span>
                )}
              </span>
              <span
                className={`text-[10.5px] leading-tight truncate max-w-full px-1 ${
                  isActive ? "font-bold" : "font-medium"
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
