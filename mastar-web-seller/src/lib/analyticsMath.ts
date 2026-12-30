import { OrderRecord, ProductRecord } from '../types/mastar';

export function estimateOrderSales(order: OrderRecord): number {
  if (
    order.status === 'cancelled' ||
    order.status === 'returned' ||
    order.status === 'refunded'
  ) {
    return 0;
  }
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length > 0) {
    return Math.round(
      items.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
        0
      )
    );
  }
  if (typeof order.subtotal === 'number' && order.subtotal > 0) {
    return Math.round(order.subtotal);
  }
  return Math.round(
    Math.max(
      0,
      Number(order.total_amount || 0) -
        Number(order.delivery_charge || 0) +
        Number(order.discount_amount || 0)
    )
  );
}

export function estimateOrderDiscount(order: OrderRecord): number {
  if (
    order.status === 'cancelled' ||
    order.status === 'returned' ||
    order.status === 'refunded'
  ) {
    return 0;
  }
  return Math.round(Math.max(0, Number(order.discount_amount || 0)));
}

export function estimateOrderCost(
  order: OrderRecord,
  productMap: Map<string, ProductRecord>
): number {
  if (
    order.status === 'cancelled' ||
    order.status === 'returned' ||
    order.status === 'refunded'
  ) {
    return 0;
  }
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) {
    return Math.round(estimateOrderSales(order) * 0.75);
  }
  let cost = 0;
  for (const item of items) {
    const matched =
      (item.product_id && productMap.get(item.product_id)) ||
      Array.from(productMap.values()).find(
        (p) => p.title.toLowerCase() === (item.title || '').toLowerCase()
      );
    const qty = Number(item.quantity || 1);
    const sellPrice = Number(item.price || matched?.selling_price || 0);
    const rawCost =
      matched?.buying_price ??
      matched?.cost_price ??
      matched?.purchase_price ??
      matched?.cost;
    if (
      rawCost != null &&
      Number.isFinite(Number(rawCost)) &&
      Number(rawCost) >= 0
    ) {
      cost += Number(rawCost) * qty;
    } else {
      cost += sellPrice * qty * 0.75;
    }
  }
  return Math.round(cost);
}

export function estimateOrderProfit(
  order: OrderRecord,
  productMap: Map<string, ProductRecord>
): number {
  if (
    order.status === 'cancelled' ||
    order.status === 'returned' ||
    order.status === 'refunded'
  ) {
    return 0;
  }
  return Math.round(
    estimateOrderSales(order) -
      estimateOrderCost(order, productMap) -
      estimateOrderDiscount(order)
  );
}
