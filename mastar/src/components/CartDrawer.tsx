import { useEffect, useMemo } from "react";
import {
  X,
  Minus,
  Plus,
  Trash2,
  ShoppingCart,
  ArrowRight,
  Truck,
  ShieldCheck,
} from "lucide-react";
import { CartItem, Product, StoreInfo } from "../types/store";
import {
  formatTaka,
  getStorePaymentChips,
  isProductFreeDelivery,
} from "../utils/formatters";
import { getProductImageUrl } from "../lib/supabase";
import { AppLanguage, getTranslations } from "../utils/i18n";
import ProductVisual from "./ProductVisual";

interface CartDrawerProps {
  store?: StoreInfo;
  isOpen: boolean;
  items: CartItem[];
  catalogProducts?: Product[];
  recommendedProducts?: Product[];
  language: AppLanguage;
  onUpdateQty: (itemKey: string, delta: number) => void;
  onRemoveItem: (itemKey: string) => void;
  onOpenProductById: (productId: string) => void;
  onQuickAddProduct?: (product: Product) => void;
  onClose: () => void;
  onProceedCheckout: () => void;
}

export default function CartDrawer({
  store,
  isOpen,
  items,
  catalogProducts = [],
  recommendedProducts = [],
  language,
  onUpdateQty,
  onRemoveItem,
  onOpenProductById,
  onQuickAddProduct,
  onClose,
  onProceedCheckout,
}: CartDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [isOpen, onClose]);

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + item.final_agreed_price * item.quantity,
        0
      ),
    [items]
  );

  const totalItems = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const freeDeliveryStatus = useMemo(() => {
    const insideZero = store?.deliveryInsideDhaka === 0;
    const outsideZero = store?.deliveryOutsideDhaka === 0;
    if (insideZero && outsideZero) {
      return language === "bn"
        ? "সারা দেশে ফ্রি ডেলিভারি চালু রয়েছে"
        : "You have free nationwide delivery";
    }
    if (insideZero) {
      return language === "bn"
        ? "ঢাকার ভেতরে ফ্রি ডেলিভারি প্রযোজ্য"
        : "Free delivery inside Dhaka applies";
    }
    if (outsideZero) {
      return language === "bn"
        ? "ঢাকার বাইরে ফ্রি ডেলিভারি প্রযোজ্য"
        : "Free delivery outside Dhaka applies";
    }
    const cartProductIds = new Set(items.map((i) => i.product_id));
    const hasFreeProduct = catalogProducts.some(
      (p) => cartProductIds.has(p.id) && isProductFreeDelivery(p, store)
    );
    if (hasFreeProduct) {
      return language === "bn"
        ? "আপনার কার্টে ফ্রি ডেলিভারি পণ্য রয়েছে"
        : "Your cart includes a free-delivery item";
    }
    return null;
  }, [store, items, catalogProducts, language]);

  const paymentChips = useMemo(
    () => getStorePaymentChips(store, language),
    [store, language]
  );

  if (!isOpen) return null;

  const t = getTranslations(language);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.shoppingCart}
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md bg-surface text-ink h-full shadow-2xl flex flex-col border-l border-subtle">
        {/* Drawer Header */}
        <div className="px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 border-b border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold tracking-tight text-ink">
              {t.shoppingCart}
            </h2>
            <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-surface-muted border border-subtle text-[11px] font-bold text-ink-secondary tabular-nums">
              {totalItems}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="w-9 h-9 rounded-full hover:bg-surface-muted text-ink-secondary hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dynamic Free-Delivery Status Strip */}
        {items.length > 0 && freeDeliveryStatus && (
          <div className="px-5 py-2.5 bg-trust-soft border-b border-subtle flex items-center gap-2 text-xs font-semibold text-trust">
            <Truck className="w-4 h-4 shrink-0" />
            <span className="truncate">{freeDeliveryStatus}</span>
          </div>
        )}

        {/* Cart Items List */}
        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-surface-muted text-ink-muted flex items-center justify-center">
              <ShoppingCart className="w-7 h-7" />
            </div>
            <p className="text-base font-bold text-ink">{t.emptyCartTitle}</p>
            <p className="text-sm text-ink-muted max-w-xs">{t.emptyCartDesc}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 px-6 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.continueShopping}
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto px-5">
              <div className="divide-y divide-subtle">
                {items.map((item) => {
                  const handleOpenCartProduct = () => {
                    onOpenProductById(item.product_id);
                  };

                  return (
                    <div key={item.key} className="py-4 flex gap-3.5">
                      <button
                        type="button"
                        onClick={handleOpenCartProduct}
                        aria-label={item.name}
                        className="w-20 h-16 rounded-xl overflow-hidden bg-surface-muted border border-subtle hover:border-brand shrink-0 group cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <ProductVisual
                          src={item.image}
                          alt={item.name}
                          className="group-hover:scale-105 transition-transform duration-200"
                        />
                      </button>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={handleOpenCartProduct}
                            className="text-left text-sm font-semibold text-ink hover:text-brand line-clamp-2 leading-snug cursor-pointer transition-colors"
                          >
                            {item.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.key)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1 text-ink-muted hover:text-sale transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {item.variant_label && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-muted border border-subtle text-[11px] font-medium text-ink-secondary">
                            {item.variant_label}
                          </span>
                        )}

                        <div className="pt-1 flex items-center justify-between gap-3">
                          <div className="inline-flex items-center border border-subtle-strong rounded-full bg-surface p-0.5">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.key, -1)}
                              aria-label="Decrease quantity"
                              className="w-6.5 h-6.5 flex items-center justify-center text-ink-secondary hover:bg-surface-muted rounded-full cursor-pointer transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center text-xs font-bold text-ink tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={
                                item.max_stock !== undefined &&
                                item.quantity >= item.max_stock
                              }
                              onClick={() => onUpdateQty(item.key, 1)}
                              aria-label="Increase quantity"
                              className="w-6.5 h-6.5 flex items-center justify-center text-ink-secondary hover:bg-surface-muted rounded-full cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <p className="text-sm font-bold text-price tabular-nums">
                            {formatTaka(item.final_agreed_price * item.quantity)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Gymshark-inspired "You Might Also Like" Cross-Sell Rail */}
              {recommendedProducts.length > 0 && onQuickAddProduct && (
                <div className="py-4 border-t border-subtle space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    {language === "bn"
                      ? "আপনার আরও পছন্দ হতে পারে"
                      : "You Might Also Like"}
                  </p>
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {recommendedProducts.map((rec) => (
                      <div
                        key={`cart-rec-${rec.id}`}
                        className="w-[144px] shrink-0 rounded-xl border border-subtle bg-surface-muted/60 p-2 flex flex-col justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProductById(rec.id)}
                          className="text-left space-y-1.5 cursor-pointer group"
                        >
                          <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-surface">
                            <ProductVisual
                              src={getProductImageUrl(rec)}
                              alt={rec.name}
                              className="group-hover:scale-105 transition-transform duration-200"
                            />
                          </div>
                          <p className="text-[11px] font-medium text-ink line-clamp-1 leading-tight">
                            {rec.name}
                          </p>
                          <p className="text-xs font-bold text-price tabular-nums leading-none">
                            {formatTaka(rec.selling_price)}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickAddProduct(rec)}
                          className="w-full h-7 rounded-full bg-surface border border-subtle-strong hover:bg-brand hover:border-brand hover:text-brand-fg text-ink text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          {language === "bn" ? "+ কার্টে যোগ" : "+ Add"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Subtotal + Trust Note + Sticky Checkout CTA */}
            <div className="border-t border-subtle bg-surface px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-ink-secondary">
                  {language === "bn" ? "সাবটোটাল" : "Subtotal"}
                </span>
                <span className="text-base font-extrabold text-price tabular-nums">
                  {formatTaka(subtotal)}
                </span>
              </div>

              <button
                type="button"
                onClick={onProceedCheckout}
                className="w-full h-12 rounded-full bg-brand hover:bg-brand-hover text-brand-fg font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-xs tabular-nums cursor-pointer"
              >
                <span>{t.proceedCheckout}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {paymentChips.length > 0 && (
                <div className="flex items-center justify-center gap-1.5 flex-wrap pt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-trust shrink-0" />
                  {paymentChips.slice(0, 5).map((chip) => (
                    <span
                      key={chip.id}
                      className="px-2 py-0.5 rounded-full bg-surface-muted border border-subtle text-[10px] font-semibold text-ink-secondary whitespace-nowrap"
                    >
                      {chip.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
