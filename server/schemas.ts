import { z } from 'zod';
import { BATCH_CODE_PATTERN, FIELD_LIMITS, ID_PATTERN } from '../src/lib/validation.ts';

const safeIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(FIELD_LIMITS.idMax)
  .regex(ID_PATTERN, 'Invalid document identifier');

const safeUrlSchema = z
  .string()
  .trim()
  .max(FIELD_LIMITS.urlMax)
  .refine((val) => {
    if (!val) return true;
    if (val.startsWith('/')) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'URL must start with /, http://, or https://');

export const productSizeSchema = z.object({
  label: z.string().trim().min(1).max(80),
  priceTtd: z.number().min(0),
  stock: z.number().min(0),
  sku: z.string().trim().max(40).optional(),
  netWeightValue: z.number().min(0).optional(),
  netWeightUnit: z.enum(['ml', 'L', 'g', 'kg', 'oz', 'pack']).optional(),
  lowStockThreshold: z.number().min(0).optional(),
  isAvailable: z.boolean().optional(),
});

export const createProductSchema = z.object({
  id: safeIdSchema.optional(),
  name: z.string().trim().min(1).max(FIELD_LIMITS.productNameMax),
  description: z.string().trim().max(FIELD_LIMITS.productDescMax).default(''),
  categoryId: safeIdSchema,
  categoryName: z.string().trim().min(1).max(FIELD_LIMITS.categoryNameMax).optional(),
  imageUrl: safeUrlSchema.default(''),
  priceTtd: z.number().min(0),
  sizes: z.array(productSizeSchema).max(FIELD_LIMITS.maxProductSizes).default([]),
  stockQuantity: z.number().min(0).default(0),
  trackStock: z.boolean().default(true),
  lowStockThreshold: z.number().min(0).default(5),
  ingredients: z.string().trim().max(FIELD_LIMITS.ingredientsMax).default(''),
  allergens: z.string().trim().max(FIELD_LIMITS.allergensMax).default(''),
  storageInstructions: z.string().trim().max(FIELD_LIMITS.storageMax).default(''),
  isPerishable: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  isPublished: z.boolean().default(true),
});

export const updateProductSchema = createProductSchema.partial();

export const orderItemInputSchema = z.object({
  productId: safeIdSchema,
  sizeLabel: z.string().trim().max(80).default('Standard'),
  quantity: z.number().int().min(1).max(500),
  batchCode: z.string().trim().max(FIELD_LIMITS.batchCodeMax).optional(),
});

export const createOrderSchema = z.object({
  customerName: z.string().trim().min(1).max(FIELD_LIMITS.customerNameMax),
  customerPhone: z.string().trim().min(5).max(FIELD_LIMITS.customerPhoneMax),
  deliveryMethod: z.enum(['delivery', 'pickup']),
  deliveryArea: z.string().trim().max(FIELD_LIMITS.deliveryAreaMax).optional().default(''),
  deliveryAddress: z.string().trim().max(FIELD_LIMITS.addressMax).optional().default(''),
  preferredDate: z.string().trim().max(30).optional().default(''),
  preferredTime: z.string().trim().max(40).optional().default(''),
  specialInstructions: z.string().trim().max(FIELD_LIMITS.instructionsMax).optional().default(''),
  paymentMethod: z.string().trim().max(80).default('Cash on Delivery / Pickup'),
  paymentReference: z.string().trim().max(FIELD_LIMITS.paymentRefMax).optional().default(''),
  receiptUrl: safeUrlSchema.optional().default(''),
  promotionCode: z.string().trim().max(60).optional().default(''),
  items: z.array(orderItemInputSchema).min(1).max(FIELD_LIMITS.maxOrderItems),
  source: z.enum(['storefront', 'manual_admin']).optional(),
  status: z
    .enum([
      'New',
      'Pending Confirmation',
      'Confirmed',
      'Preparing',
      'Ready for Pickup',
      'Out for Delivery',
      'Completed',
      'Cancelled',
    ])
    .optional(),
  paymentStatus: z.enum(['Unpaid', 'Pending Verification', 'Paid', 'Refunded']).optional(),
  internalNotes: z.string().trim().max(1500).optional(),
});

export const updateOrderSchema = z.object({
  status: z
    .enum([
      'New',
      'Pending Confirmation',
      'Confirmed',
      'Preparing',
      'Ready for Pickup',
      'Out for Delivery',
      'Completed',
      'Cancelled',
    ])
    .optional(),
  paymentStatus: z.enum(['Unpaid', 'Pending Verification', 'Paid', 'Refunded']).optional(),
  paymentMethod: z.string().trim().max(80).optional(),
  deliveryFee: z.number().min(0).optional(),
  deliveryArea: z.string().trim().max(FIELD_LIMITS.deliveryAreaMax).optional(),
  deliveryAddress: z.string().trim().max(FIELD_LIMITS.addressMax).optional(),
  preferredDate: z.string().trim().max(30).optional(),
  preferredTime: z.string().trim().max(40).optional(),
  internalNotes: z.string().trim().max(1500).optional(),
  paymentReference: z.string().trim().max(FIELD_LIMITS.paymentRefMax).optional(),
  receiptUrl: safeUrlSchema.optional(),
});

export const createBatchSchema = z.object({
  productId: safeIdSchema,
  sizeLabel: z.string().trim().max(80).default('Standard'),
  batchCode: z
    .string()
    .trim()
    .min(4)
    .max(FIELD_LIMITS.batchCodeMax)
    .regex(BATCH_CODE_PATTERN, 'Batch code may only contain letters, numbers, and hyphens')
    .optional(),
  quantityProduced: z.number().min(1).max(100000),
  manufacturedAt: z.string().trim().max(30),
  expiresAt: z.string().trim().max(30).default(''),
  notes: z.string().trim().max(FIELD_LIMITS.batchNotesMax).default(''),
});

export const verifyPaymentSchema = z.object({
  action: z.enum(['verify', 'reject']),
  notes: z.string().trim().max(500).optional().default(''),
});

export const deliveryZoneSchema = z.object({
  id: safeIdSchema,
  name: z.string().trim().min(1).max(80),
  areaNotes: z.string().trim().max(240).default(''),
  feeTtd: z.number().min(0),
  isActive: z.boolean().default(true),
});

export const updateSettingsSchema = z.object({
  heroHeadline: z.string().trim().min(1).max(160).optional(),
  heroSubheadline: z.string().trim().max(400).optional(),
  promoBannerText: z.string().trim().max(240).optional(),
  promoBannerEnabled: z.boolean().optional(),
  businessStory: z.string().trim().max(4000).optional(),
  brandMission: z.string().trim().max(1500).optional(),
  businessHistory: z.string().trim().max(3000).optional(),
  prepPhilosophy: z.string().trim().max(2000).optional(),
  aboutImageUrl: safeUrlSchema.optional(),
  whatsappNumber: z.string().trim().max(40).optional(),
  locationText: z.string().trim().max(400).optional(),
  openingHours: z.string().trim().max(500).optional(),
  pickupHours: z.string().trim().max(300).optional(),
  contactEmail: z.string().trim().max(200).optional(),
  facebookUrl: safeUrlSchema.optional(),
  instagramUrl: safeUrlSchema.optional(),
  deliveryInfo: z.string().trim().max(1500).optional(),
  pickupInfo: z.string().trim().max(1500).optional(),
  defaultDeliveryFeeTtd: z.number().min(0).optional(),
  freeDeliveryThresholdTtd: z.number().min(0).optional(),
  minimumOrderTtd: z.number().min(0).optional(),
  deliveryZones: z.array(deliveryZoneSchema).max(FIELD_LIMITS.maxDeliveryZones).optional(),
  bankTransferDetails: z.string().trim().max(600).optional(),
  acceptedPaymentMethods: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
  inventoryDeductionPolicy: z.enum(['on_confirm', 'manual']).optional(),
});
