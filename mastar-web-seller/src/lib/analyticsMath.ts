import { OrderRecord, ProductRecord } from '../types/mastar';

export interface OrderCostBreakdown {
  sales: number;
  cost: number;
  discount: number;
  profit: number;
  hasEstimatedCost: boolean;
  estimatedItemCount: number;
}

const EXCLUDED_ORDER_STATUSES = new Set(['cancelled', 'returned', 'refunded']);

export function resolveProductUnitCost(product?: ProductRecord | null): number | null {
  if (!product) return null;
  const candidates = [
    product.buying_price,
    product.cost_price,
    product.purchase_price,
    product.cost,
  ];
  for (const raw of candidates) {
    if (raw != null && raw !== ('' as unknown) && Number.isFinite(Number(raw)) && Number(raw) >= 0) {
      return Number(raw);
    }
  }
  return null;
}

export function estimateOrderSales(order: OrderRecord): number {
  if (EXCLUDED_ORDER_STATUSES.has(order.status)) {
    return 0;
  }
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length > 0) {
    return Math.round(
      items.reduce((sum, item) => {
        const rawQty = Math.max(1, Number(item.quantity ?? 1));
        const pkgPrice = Number(item.package_price);
        if (item.package_price != null && Number.isFinite(pkgPrice) && pkgPrice > 0) {
          return sum + pkgPrice;
        }
        return sum + Number(item.price ?? 0) * rawQty;
      }, 0)
    );
  }
  if (typeof order.subtotal === 'number' && order.subtotal > 0) {
    return Math.round(order.subtotal);
  }
  return Math.round(
    Math.max(
      0,
      Number(order.total_amount ?? 0) -
        Number(order.delivery_charge ?? 0) +
        Number(order.discount_amount ?? 0)
    )
  );
}

export function estimateOrderDiscount(order: OrderRecord): number {
  if (EXCLUDED_ORDER_STATUSES.has(order.status)) {
    return 0;
  }
  return Math.round(Math.max(0, Number(order.discount_amount ?? 0)));
}

export function computeOrderCostBreakdown(
  order: OrderRecord,
  productMap: Map<string, ProductRecord>
): OrderCostBreakdown {
  if (EXCLUDED_ORDER_STATUSES.has(order.status)) {
    return {
      sales: 0,
      cost: 0,
      discount: 0,
      profit: 0,
      hasEstimatedCost: false,
      estimatedItemCount: 0,
    };
  }
  const sales = estimateOrderSales(order);
  const discount = estimateOrderDiscount(order);
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) {
    return {
      sales,
      cost: 0,
      discount,
      profit: Math.round(sales - discount),
      hasEstimatedCost: sales > 0,
      estimatedItemCount: sales > 0 ? 1 : 0,
    };
  }
  let cost = 0;
  let estimatedItemCount = 0;
  for (const item of items) {
    const matched =
      (item.product_id && productMap.get(item.product_id)) ||
      Array.from(productMap.values()).find(
        (p) => p.title.toLowerCase() === (item.title || '').toLowerCase()
      );
    const rawQty = Math.max(1, Number(item.quantity ?? 1));
    const pkgQty = Number(
      item.landing_package_qty ??
        item.package_qty ??
        (items.length === 1 ? (order.landing_package_qty ?? order.package_qty) : 0) ??
        0
    );
    const realQty = Math.max(rawQty, Number.isFinite(pkgQty) && pkgQty > 0 ? pkgQty : 0);
    const unitCost = resolveProductUnitCost(matched);
    if (unitCost != null) {
      cost += unitCost * realQty;
    } else {
      estimatedItemCount += 1;
    }
  }
  const roundedCost = Math.round(cost);
  return {
    sales,
    cost: roundedCost,
    discount,
    profit: Math.round(sales - roundedCost - discount),
    hasEstimatedCost: estimatedItemCount > 0,
    estimatedItemCount,
  };
}

export function estimateOrderCost(
  order: OrderRecord,
  productMap: Map<string, ProductRecord>
): number {
  return computeOrderCostBreakdown(order, productMap).cost;
}

export function estimateOrderProfit(
  order: OrderRecord,
  productMap: Map<string, ProductRecord>
): number {
  return computeOrderCostBreakdown(order, productMap).profit;
}
