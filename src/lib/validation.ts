import type { DeliveryMethod, OrderItem, Promotion } from '../types';

/**
 * Length constraints synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const FIELD_LIMITS = {
  idMax: 128,
  categoryNameMax: 80,
  categoryDescMax: 400,
  productNameMax: 140,
  productDescMax: 2500,
  ingredientsMax: 1500,
  allergensMax: 600,
  storageMax: 800,
  customerNameMax: 120,
  customerPhoneMax: 40,
  addressMax: 500,
  deliveryAreaMax: 120,
  instructionsMax: 800,
  recipeTitleMax: 160,
  recipeDescMax: 2000,
  promotionTitleMax: 140,
  promotionCodeMax: 40,
  bannerTextMax: 240,
  quoteMax: 800,
  messageMax: 2000,
  batchCodeMax: 60,
  batchNotesMax: 600,
  paymentRefMax: 80,
  urlMax: 1000,
  maxOrderItems: 30,
  maxProductSizes: 12,
  maxDeliveryZones: 25,
  maxRecipeIngredients: 40,
  maxRecipeSteps: 30,
};

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const SLUG_PATTERN = /^[a-z0-9\-]+$/;
export const BATCH_CODE_PATTERN = /^[a-zA-Z0-9\-]+$/;

export function toSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'item-' + Date.now().toString(36);
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateOrderRef(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const code = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `AS-${yy}${mm}${dd}-${code}`;
}

export function generateBatchCode(productName: string, existingCountToday = 0): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = (productName || 'BAT')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, 'X');
  const seq = String(existingCountToday + 1).padStart(2, '0');
  return `BAT-${prefix}-${yy}${mm}-${seq}`;
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getBatchExpiryStatus(expiresAt: string): 'none' | 'expired' | 'expiring_soon' | 'fresh' {
  if (!expiresAt) return 'none';
  const exp = new Date(expiresAt);
  if (Number.isNaN(exp.getTime())) return 'none';
  const now = new Date();
  const diffDays = (exp.getTime() - now.getTime()) / 86400000;
  if (diffDays < 0) return 'expired';
  if (diffDays <= 7) return 'expiring_soon';
  return 'fresh';
}

export function formatTtd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `TT$${safe.toFixed(2)}`;
}

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isPromotionCurrentlyValid(promo: Promotion, now: Date = new Date()): boolean {
  if (!promo.isActive) return false;
  const todayStr = now.toISOString().slice(0, 10);
  if (promo.startDate && promo.startDate.length >= 10 && todayStr < promo.startDate.slice(0, 10)) {
    return false;
  }
  if (promo.endDate && promo.endDate.length >= 10 && todayStr > promo.endDate.slice(0, 10)) {
    return false;
  }
  return true;
}

export function computePromotionDiscount(subtotal: number, promo: Promotion | null): number {
  if (!promo || !isPromotionCurrentlyValid(promo) || subtotal <= 0) {
    return 0;
  }
  if (promo.discountType === 'percentage') {
    const pct = Math.min(100, Math.max(0, promo.discountValue));
    return roundMoney((subtotal * pct) / 100);
  }
  return roundMoney(Math.min(subtotal, Math.max(0, promo.discountValue)));
}

export function normalizeWhatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits || '18687732738';
}

export function buildWhatsAppOrderMessage(params: {
  customerName: string;
  customerPhone: string;
  orderRef: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  promotionCode: string;
  deliveryFee: number;
  total: number;
  deliveryMethod: DeliveryMethod;
  deliveryArea?: string;
  deliveryAddress: string;
  preferredDate: string;
  preferredTime: string;
  paymentMethod?: string;
  paymentReference?: string;
  specialInstructions: string;
}): string {
  const itemLines = params.items
    .map(
      (item) =>
        `• ${item.productName}${item.sizeLabel ? ` (${item.sizeLabel})` : ''}\n  Qty: ${item.quantity} × ${formatTtd(item.unitPrice)} = ${formatTtd(item.lineTotal)}`
    )
    .join('\n');

  const lines: string[] = [
    "AUNTIE'S SECRET – NEW ORDER",
    '',
    `Customer Name: ${params.customerName}`,
    `Contact Number: ${params.customerPhone}`,
    `Order Reference: ${params.orderRef}`,
    '',
    'ORDER ITEMS:',
    itemLines,
    '',
    `Subtotal: ${formatTtd(params.subtotal)}`,
  ];

  if (params.discountAmount > 0) {
    lines.push(
      `Discount${params.promotionCode ? ` (${params.promotionCode})` : ''}: -${formatTtd(params.discountAmount)}`
    );
  }

  lines.push(
    `Delivery fee: ${params.deliveryMethod === 'delivery' ? formatTtd(params.deliveryFee) : 'TT$0.00 (Pickup)'}`,
    `Total: ${formatTtd(params.total)}`,
    '',
    `Order Type: ${params.deliveryMethod === 'delivery' ? 'Delivery' : 'Pickup'}`,
    ...(params.deliveryMethod === 'delivery' && params.deliveryArea
      ? [`Delivery Zone: ${params.deliveryArea}`]
      : []),
    `Delivery Address: ${params.deliveryMethod === 'delivery' ? params.deliveryAddress || 'Not provided' : 'Customer Pickup (Belmont)'}`,
    `Preferred Date: ${params.preferredDate || 'Flexible'}`,
    `Preferred Time: ${params.preferredTime || 'Flexible'}`,
    ...(params.paymentMethod ? [`Payment Method: ${params.paymentMethod}`] : []),
    ...(params.paymentReference ? [`Payment Reference: ${params.paymentReference}`] : []),
    `Special Instructions: ${params.specialInstructions || 'None'}`
  );

  return lines.join('\n');
}

export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  const digits = normalizeWhatsappDigits(whatsappNumber);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return '—';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleDateString('en-TT', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (ts instanceof Date) {
    return ts.toLocaleDateString('en-TT', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  return String(ts);
}

export function toDateFromTimestamp(ts: unknown): Date | null {
  if (!ts) return null;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (ts instanceof Date) return ts;
  if (typeof ts === 'string' || typeof ts === 'number') {
    const parsed = new Date(ts);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}
