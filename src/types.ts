export type OrderStatus =
  | 'New'
  | 'Pending Confirmation'
  | 'Confirmed'
  | 'Preparing'
  | 'Ready for Pickup'
  | 'Out for Delivery'
  | 'Completed'
  | 'Cancelled';

export type PaymentStatus = 'Unpaid' | 'Pending Verification' | 'Paid' | 'Refunded';

export type DeliveryMethod = 'delivery' | 'pickup';

export type NetWeightUnit = 'ml' | 'L' | 'g' | 'kg' | 'oz' | 'pack';

export interface ProductSize {
  label: string;
  priceTtd: number;
  stock: number;
  sku?: string;
  netWeightValue?: number;
  netWeightUnit?: NetWeightUnit;
  lowStockThreshold?: number;
  isAvailable?: boolean;
}

export interface DeliveryZone {
  id: string;
  name: string;
  areaNotes: string;
  feeTtd: number;
  isActive: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  categoryName: string;
  imageUrl: string;
  priceTtd: number;
  sizes: ProductSize[];
  stockQuantity: number;
  trackStock: boolean;
  lowStockThreshold: number;
  ingredients: string;
  allergens: string;
  storageInstructions: string;
  isPerishable?: boolean;
  isFeatured: boolean;
  isAvailable: boolean;
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  productName: string;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
  imageUrl: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sizeLabel: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  sku?: string;
  batchCode?: string;
}

export interface Order {
  id: string;
  orderRef: string;
  customerUid: string | null;
  customerName: string;
  customerPhone: string;
  deliveryMethod: DeliveryMethod;
  deliveryArea?: string;
  deliveryAddress: string;
  preferredDate: string;
  preferredTime: string;
  specialInstructions: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  promotionCode: string;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  paymentReference?: string;
  receiptUrl?: string;
  paymentVerifiedBy?: string;
  paymentVerifiedAt?: unknown;
  source?: 'storefront' | 'manual_admin';
  internalNotes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductionBatch {
  id: string;
  batchCode: string;
  productId: string;
  productName: string;
  sizeLabel: string;
  quantityProduced: number;
  quantityRemaining: number;
  manufacturedAt: string;
  expiresAt: string;
  status: 'active' | 'depleted' | 'expired' | 'recalled';
  notes: string;
  performedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderRef: string;
  customerUid?: string | null;
  method: string;
  referenceCode: string;
  receiptUrl: string;
  amountTtd: number;
  status: 'pending_verification' | 'verified' | 'rejected' | 'paid' | 'refunded';
  verifiedByUid: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  totalOrders: number;
  totalSpentTtd: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Recipe {
  id: string;
  title: string;
  slug: string;
  description: string;
  imageUrl: string;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  servings: string;
  ingredients: string[];
  instructions: string[];
  relatedProductIds: string[];
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Promotion {
  id: string;
  title: string;
  description: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  startDate: string;
  endDate: string;
  featuredProductIds: string[];
  showBanner: boolean;
  bannerText: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Testimonial {
  id: string;
  customerName: string;
  customerLocation: string;
  quote: string;
  rating: number;
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusinessSettings {
  heroHeadline: string;
  heroSubheadline: string;
  promoBannerText: string;
  promoBannerEnabled: boolean;
  businessStory: string;
  brandMission: string;
  businessHistory: string;
  prepPhilosophy: string;
  aboutImageUrl: string;
  whatsappNumber: string;
  locationText: string;
  openingHours: string;
  pickupHours?: string;
  contactEmail: string;
  facebookUrl: string;
  instagramUrl: string;
  deliveryInfo: string;
  pickupInfo: string;
  defaultDeliveryFeeTtd: number;
  freeDeliveryThresholdTtd: number;
  minimumOrderTtd: number;
  deliveryZones?: DeliveryZone[];
  bankTransferDetails?: string;
  acceptedPaymentMethods: string[];
  inventoryDeductionPolicy: 'on_confirm' | 'manual';
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  productName: string;
  sizeLabel: string;
  movementType: 'stock_in' | 'stock_out' | 'order_confirmed' | 'adjustment' | 'batch_production';
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  orderRef: string;
  batchCode?: string;
  performedByUid: string;
  createdAt?: unknown;
}

export interface ContactMessage {
  id: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied';
  createdAt?: unknown;
}
