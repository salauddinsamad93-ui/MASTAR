import { useMemo } from "react";
import { Star, Heart } from "lucide-react";
import { Product } from "../types/store";
import { formatTaka, getFlashSaleStockProgress } from "../utils/formatters";
import { AppLanguage, getTranslations } from "../utils/i18n";
import { getProductImageUrl, sanitizeThemeColor } from "../lib/supabase";
import { useLongPress, NO_CALLOUT_WRAPPER_STYLE } from "../hooks/useLongPress";
import ProductVisual from "./ProductVisual";

interface ProductCardProps {
  product: Product;
  language?: AppLanguage;
  isWishlisted?: boolean;
  showFlashSaleProgress?: boolean;
  onOpenProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onToggleWishlist?: (product: Product) => void;
  onFindSimilar?: (product: Product) => void;
}

export default function ProductCard({
  product,
  language = "en",
  isWishlisted = false,
  showFlashSaleProgress = false,
  onOpenProduct,
  onQuickAdd,
  onToggleWishlist,
  onFindSimilar,
}: ProductCardProps) {
  const t = getTranslations(language);
  const isOutOfStock = product.stock === 0;
  const isTopRated = product.rating >= 4.5 && product.review_count > 0;
  const discountPct =
    product.compare_at_price > product.selling_price
      ? Math.round(
          ((product.compare_at_price - product.selling_price) /
            product.compare_at_price) *
            100
        )
      : 0;
  const { remainingStock, claimedPercent } = getFlashSaleStockProgress(product);

  const colorSwatches = useMemo(() => {
    const found: string[] = [];
    const seen = new Set<string>();
    const addColor = (raw?: string) => {
      const valid = sanitizeThemeColor(raw);
      if (!valid) return;
      const key = valid.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      found.push(valid);
    };

    if (Array.isArray(product.variants)) {
      for (const v of product.variants) {
        addColor(v.color);
      }
    }
    if (product.variants_tree?.options) {
      for (const opt of product.variants_tree.options) {
        addColor(opt.color);
        if (opt.sub_variants?.options) {
          for (const sub of opt.sub_variants.options) {
            addColor(sub.color);
          }
        }
      }
    }
    return found;
  }, [product.variants, product.variants_tree]);

  const { handlers: longPressHandlers, consumeLongPress } = useLongPress({
    delay: 550,
    onLongPress: () => {
      onFindSimilar?.(product);
    },
  });

  const handleCardOpen = () => {
    if (consumeLongPress()) return;
    onOpenProduct(product);
  };

  const visibleSwatches = colorSwatches.slice(0, 4);
  const extraSwatchCount = Math.max(0, colorSwatches.length - 4);

  return (
    <article
      {...longPressHandlers}
      style={{
        ...NO_CALLOUT_WRAPPER_STYLE,
        borderRadius: "var(--sf-radius-card, 1rem)",
      }}
      className="group sf-card sf-card-hover border overflow-hidden flex flex-col select-none touch-manipulation"
    >
      <div className="relative aspect-[4/3] w-full bg-surface-muted overflow-hidden">
        <button
          type="button"
          onClick={handleCardOpen}
          className="relative w-full h-full block text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset"
        >
          <ProductVisual
            src={getProductImageUrl(product)}
            alt={product.name}
            className="group-hover:scale-[1.035] transition-transform duration-300 ease-out"
          />
        </button>

        {/* Top-left discount / out-of-stock pill */}
        {(isOutOfStock || discountPct > 0) && (
          <div className="absolute top-2.5 left-2.5 pointer-events-none">
            {isOutOfStock ? (
              <span className="inline-flex items-center bg-ink/85 backdrop-blur-sm text-surface text-[10.5px] font-bold px-2.5 py-0.5 rounded-full leading-tight">
                {t.outOfStock}
              </span>
            ) : (
              <span className="inline-flex items-center bg-sale text-white text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums leading-tight shadow-xs">
                -{discountPct}%
              </span>
            )}
          </div>
        )}

        {/* Top-right floating wishlist trigger */}
        {onToggleWishlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product);
            }}
            aria-label={`${
              isWishlisted ? t.inWishlist : t.addToWishlist
            }: ${product.name}`}
            className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sale ${
              isWishlisted
                ? "bg-surface/95 text-sale opacity-100 shadow-xs"
                : "bg-surface/80 text-ink-secondary hover:bg-surface hover:text-sale md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 shadow-xs"
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${isWishlisted ? "fill-sale" : ""}`}
            />
          </button>
        )}

        {/* Bottom-left subtle frosted Top Rated badge */}
        {!isOutOfStock && isTopRated && (
          <div className="absolute bottom-2 left-2.5 pointer-events-none">
            <span className="inline-flex items-center gap-1 bg-surface/90 backdrop-blur-sm text-ink text-[10px] font-semibold px-2 py-0.5 rounded-full leading-tight border border-subtle/80 shadow-xs">
              <Star className="w-2.5 h-2.5 fill-rating text-rating shrink-0" />
              <span>{language === "bn" ? "টপ রেটেড" : "Top Rated"}</span>
            </span>
          </div>
        )}
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={handleCardOpen}
            className="text-left text-[13px] sm:text-sm font-medium text-ink line-clamp-2 hover:text-brand transition-colors leading-snug block w-full cursor-pointer"
          >
            {product.name}
          </button>

          {/* Variant color dots (Nike-inspired) */}
          {visibleSwatches.length > 0 && (
            <div className="flex items-center gap-1 pt-0.5">
              {visibleSwatches.map((color, idx) => (
                <span
                  key={`${color}-${idx}`}
                  title={color}
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full border border-subtle-strong shrink-0"
                  style={{ backgroundColor: color }}
                />
              ))}
              {extraSwatchCount > 0 && (
                <span className="text-[10px] font-medium text-ink-muted tabular-nums leading-none ml-0.5">
                  +{extraSwatchCount}
                </span>
              )}
            </div>
          )}

          {/* High-contrast ink price row */}
          <div className="flex items-baseline gap-1.5 pt-0.5 flex-wrap">
            <span className="text-[15px] sm:text-[16px] font-bold text-price tracking-tight tabular-nums leading-none">
              {formatTaka(product.selling_price)}
            </span>
            {product.compare_at_price > product.selling_price && (
              <span className="text-[11px] text-ink-muted line-through tabular-nums leading-none">
                {formatTaka(product.compare_at_price)}
              </span>
            )}
          </div>

          {showFlashSaleProgress && (
            <div className="pt-1 space-y-1">
              <div className="w-full h-1.5 rounded-full bg-sale-soft overflow-hidden">
                <div
                  className="h-full rounded-full bg-sale transition-all duration-300"
                  style={{ width: `${claimedPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-1 text-[10px] font-semibold leading-none tabular-nums">
                <span className="text-sale">
                  {language === "bn"
                    ? `${claimedPercent}% বিক্রি`
                    : `${claimedPercent}% claimed`}
                </span>
                <span className="text-ink-muted">
                  {language === "bn"
                    ? `${remainingStock}টি বাকি`
                    : `${remainingStock} left`}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-subtle/80 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 text-[11px] text-ink-muted min-w-0">
            <Star className="w-3 h-3 fill-rating text-rating shrink-0" />
            <span className="font-semibold text-ink-secondary tabular-nums">
              {product.rating.toFixed(1)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate tabular-nums">
              {t.soldCount(product.sold_count)}
            </span>
          </div>

          {isOutOfStock ? (
            <span className="text-[10.5px] font-semibold text-ink-muted whitespace-nowrap shrink-0">
              {language === "bn" ? "স্টক শেষ" : "Sold out"}
            </span>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAdd(product);
              }}
              aria-label={`${t.addToCart}: ${product.name}`}
              className="px-2.5 h-7 rounded-full bg-surface-muted text-ink border border-subtle hover:bg-brand hover:text-brand-fg hover:border-brand text-[11px] font-semibold flex items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {language === "bn" ? "+ কার্ট" : "+ Add"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
