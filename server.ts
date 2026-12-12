import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  adminAuth,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from './server/firebase-admin.ts';
import {
  commitFirestoreWrites,
  getFirestoreDoc,
  listFirestoreDocs,
  type CommitWriteOperation,
} from './server/firestore-rest.ts';
import {
  createBatchSchema,
  createOrderSchema,
  createProductSchema,
  updateOrderSchema,
  updateProductSchema,
  updateSettingsSchema,
  verifyPaymentSchema,
} from './server/schemas.ts';
import { DEFAULT_BUSINESS_SETTINGS } from './src/lib/defaults.ts';
import {
  computePromotionDiscount,
  generateBatchCode,
  generateDocId,
  generateOrderRef,
  getBatchExpiryStatus,
  roundMoney,
  toSlug,
} from './src/lib/validation.ts';
import type {
  BusinessSettings,
  Category,
  CustomerRecord,
  Order,
  OrderItem,
  PaymentRecord,
  Product,
  ProductionBatch,
  Promotion,
} from './src/types.ts';

interface AuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  idToken: string;
}

interface AuthenticatedRequest extends Request {
  auth?: AuthContext;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

async function resolveAuth(req: Request): Promise<AuthContext | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email || '').toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  let isAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL && emailVerified;
  if (!isAdmin) {
    const adminDoc = await getFirestoreDoc('admins', decoded.uid, token).catch(() => null);
    if (adminDoc) {
      isAdmin = true;
    }
  }
  return {
    uid: decoded.uid,
    email: decoded.email || '',
    emailVerified,
    isAdmin,
    idToken: token,
  };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  resolveAuth(req)
    .then((ctx) => {
      if (!ctx) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      req.auth = ctx;
      next();
    })
    .catch(() => {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
    });
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  resolveAuth(req)
    .then((ctx) => {
      if (!ctx) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (!ctx.isAdmin) {
        res.status(403).json({ error: 'Owner or staff permissions required.' });
        return;
      }
      req.auth = ctx;
      next();
    })
    .catch(() => {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
    });
}

function parseOptionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  resolveAuth(req)
    .then((ctx) => {
      if (ctx) req.auth = ctx;
      next();
    })
    .catch(() => next());
}

function isSafeDocId(id: string): boolean {
  return /^[a-zA-Z0-9_\-]{1,128}$/.test(id);
}

async function createServerApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---------------------------------------------------------------------------
  // REST API v1
  // ---------------------------------------------------------------------------
  app.get('/api/v1/health', (_req, res) => {
    res.json({ ok: true, service: 'aunties-secret-api', version: 'v1' });
  });

  // Products
  app.get('/api/v1/products', parseOptionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const products = req.auth?.isAdmin
        ? await listFirestoreDocs<Product>('products', { limit: 150 }, req.auth.idToken)
        : await listFirestoreDocs<Product>('products', {
            where: { field: 'isPublished', value: true },
            limit: 150,
          });
      res.json({ data: products });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load products.' });
    }
  });

  app.post('/api/v1/products', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    try {
      const data = parsed.data;
      const category = await getFirestoreDoc<Category>('categories', data.categoryId, req.auth!.idToken);
      if (!category) {
        res.status(400).json({ error: 'Referenced category does not exist.' });
        return;
      }

      const productId = data.id || generateDocId('prod');
      const sizes = data.sizes;
      const basePrice = sizes.length > 0 ? sizes[0].priceTtd : data.priceTtd;

      const docData: Record<string, unknown> = {
        name: data.name,
        slug: toSlug(data.name),
        description: data.description,
        categoryId: category.id,
        categoryName: data.categoryName || category.name,
        imageUrl: data.imageUrl,
        priceTtd: basePrice,
        sizes,
        stockQuantity: data.stockQuantity,
        trackStock: data.trackStock,
        lowStockThreshold: data.lowStockThreshold,
        ingredients: data.ingredients,
        allergens: data.allergens,
        storageInstructions: data.storageInstructions,
        isPerishable: data.isPerishable,
        isFeatured: data.isFeatured,
        isAvailable: data.isAvailable,
        isPublished: data.isPublished,
      };

      await commitFirestoreWrites(
        [
          {
            type: 'create',
            collection: 'products',
            docId: productId,
            data: docData,
            serverTimestampFields: ['createdAt', 'updatedAt'],
          },
        ],
        req.auth!.idToken
      );

      res.status(201).json({ data: { id: productId, ...docData } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create product.' });
    }
  });

  app.patch('/api/v1/products/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    if (!isSafeDocId(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = updateProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    try {
      const existing = await getFirestoreDoc<Product>('products', id, req.auth!.idToken);
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const patch: Record<string, unknown> = { ...parsed.data };
      if (typeof patch.name === 'string') {
        patch.slug = toSlug(patch.name);
      }
      if (typeof patch.categoryId === 'string') {
        const cat = await getFirestoreDoc<Category>('categories', patch.categoryId, req.auth!.idToken);
        if (!cat) {
          res.status(400).json({ error: 'Referenced category does not exist.' });
          return;
        }
        patch.categoryName = patch.categoryName || cat.name;
      }

      const updateMaskFields = Object.keys(patch).filter((k) => k !== 'id');
      if (updateMaskFields.length === 0) {
        res.status(400).json({ error: 'No updatable fields provided.' });
        return;
      }

      await commitFirestoreWrites(
        [
          {
            type: 'update',
            collection: 'products',
            docId: id,
            data: patch,
            updateMaskFields,
            serverTimestampFields: ['updatedAt'],
          },
        ],
        req.auth!.idToken
      );

      res.json({ data: { ...existing, ...patch, id } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update product.' });
    }
  });

  // Orders
  app.get('/api/v1/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const orders = req.auth!.isAdmin
        ? await listFirestoreDocs<Order>('orders', { limit: 250 }, req.auth!.idToken)
        : await listFirestoreDocs<Order>(
            'orders',
            { where: { field: 'customerUid', value: req.auth!.uid }, limit: 100 },
            req.auth!.idToken
          );
      res.json({ data: orders });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch orders.' });
    }
  });

  app.post('/api/v1/orders', parseOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    try {
      const input = parsed.data;
      const isAdminCaller = Boolean(req.auth?.isAdmin);

      if (input.deliveryMethod === 'delivery' && input.deliveryAddress.length < 5) {
        res.status(400).json({ error: 'Delivery address is required for delivery orders.' });
        return;
      }

      // Authoritative catalog price & availability check
      const verifiedItems: OrderItem[] = [];
      for (const item of input.items) {
        const liveProd = await getFirestoreDoc<Product>(
          'products',
          item.productId,
          req.auth?.idToken
        );
        if (!liveProd) {
          res.status(400).json({ error: `Product ${item.productId} not found.` });
          return;
        }
        if (!liveProd.isPublished && !isAdminCaller) {
          res.status(400).json({ error: `"${liveProd.name}" is not available.` });
          return;
        }
        if (!liveProd.isAvailable && !isAdminCaller) {
          res.status(400).json({ error: `"${liveProd.name}" is currently sold out.` });
          return;
        }

        const matchedSize = (liveProd.sizes || []).find((s) => s.label === item.sizeLabel);
        if (matchedSize && matchedSize.isAvailable === false && !isAdminCaller) {
          res.status(400).json({ error: `"${liveProd.name}" (${matchedSize.label}) is sold out.` });
          return;
        }

        const unitPrice = matchedSize ? matchedSize.priceTtd : liveProd.priceTtd;
        const availStock = matchedSize ? matchedSize.stock : liveProd.stockQuantity;
        if (liveProd.trackStock && availStock < item.quantity && !isAdminCaller) {
          res.status(409).json({
            error: `Insufficient stock for "${liveProd.name}" (${item.sizeLabel || 'Standard'}). Remaining: ${availStock}`,
          });
          return;
        }

        verifiedItems.push({
          productId: liveProd.id,
          productName: liveProd.name.slice(0, 140),
          sizeLabel: (item.sizeLabel || 'Standard').slice(0, 80),
          quantity: item.quantity,
          unitPrice,
          lineTotal: roundMoney(unitPrice * item.quantity),
          ...(matchedSize?.sku ? { sku: matchedSize.sku } : {}),
          ...(item.batchCode ? { batchCode: item.batchCode } : {}),
        });
      }

      const settingsDoc = await getFirestoreDoc<BusinessSettings>(
        'businessSettings',
        'main',
        req.auth?.idToken
      );
      const settings: BusinessSettings = { ...DEFAULT_BUSINESS_SETTINGS, ...(settingsDoc || {}) };

      const subtotal = roundMoney(verifiedItems.reduce((sum, i) => sum + i.lineTotal, 0));
      if (settings.minimumOrderTtd > 0 && subtotal < settings.minimumOrderTtd && !isAdminCaller) {
        res.status(400).json({ error: `Minimum order is TT$${settings.minimumOrderTtd.toFixed(2)}.` });
        return;
      }

      // Promo code check
      let discountAmount = 0;
      let appliedCode = '';
      if (input.promotionCode) {
        const promos = await listFirestoreDocs<Promotion>(
          'promotions',
          { where: { field: 'isActive', value: true }, limit: 30 },
          req.auth?.idToken
        );
        const match = promos.find(
          (p) => p.code.trim().toLowerCase() === input.promotionCode.trim().toLowerCase()
        );
        if (match) {
          discountAmount = computePromotionDiscount(subtotal, match);
          appliedCode = match.code;
        }
      }

      // Delivery fee by selected zone or default fee
      let deliveryFee = 0;
      if (input.deliveryMethod === 'delivery') {
        const zones = settings.deliveryZones || [];
        const matchedZone = zones.find(
          (z) => z.isActive && z.name.toLowerCase() === input.deliveryArea.trim().toLowerCase()
        );
        const baseZoneFee = matchedZone ? matchedZone.feeTtd : settings.defaultDeliveryFeeTtd;
        deliveryFee =
          settings.freeDeliveryThresholdTtd > 0 && subtotal >= settings.freeDeliveryThresholdTtd
            ? 0
            : baseZoneFee;
      }

      const total = roundMoney(Math.max(0, subtotal - discountAmount + deliveryFee));
      const orderId = generateDocId('ord');
      const orderRef = generateOrderRef();

      const hasTransferProof = Boolean(input.receiptUrl || input.paymentReference);
      const orderStatus = isAdminCaller && input.status ? input.status : 'Pending Confirmation';
      const paymentStatus =
        isAdminCaller && input.paymentStatus
          ? input.paymentStatus
          : hasTransferProof
          ? 'Pending Verification'
          : 'Unpaid';

      const orderDoc: Record<string, unknown> = {
        orderRef,
        customerUid: req.auth?.uid && req.auth.emailVerified ? req.auth.uid : null,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        deliveryMethod: input.deliveryMethod,
        deliveryArea: input.deliveryArea || '',
        deliveryAddress: input.deliveryMethod === 'delivery' ? input.deliveryAddress : '',
        preferredDate: input.preferredDate || '',
        preferredTime: input.preferredTime || '',
        specialInstructions: input.specialInstructions || '',
        items: verifiedItems,
        subtotal,
        discountAmount,
        promotionCode: appliedCode,
        deliveryFee,
        total,
        status: orderStatus,
        paymentStatus,
        paymentMethod: input.paymentMethod,
        paymentReference: input.paymentReference || '',
        receiptUrl: input.receiptUrl || '',
        paymentVerifiedBy: '',
        source: isAdminCaller && input.source ? input.source : 'storefront',
        internalNotes: isAdminCaller && input.internalNotes ? input.internalNotes : '',
      };

      const writes: CommitWriteOperation[] = [
        {
          type: 'create',
          collection: 'orders',
          docId: orderId,
          data: orderDoc,
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
      ];

      if (hasTransferProof) {
        const payId = generateDocId('pay');
        writes.push({
          type: 'create',
          collection: 'paymentRecords',
          docId: payId,
          data: {
            orderId,
            orderRef,
            customerUid: req.auth?.uid && req.auth.emailVerified ? req.auth.uid : null,
            method: input.paymentMethod,
            referenceCode: input.paymentReference || '',
            receiptUrl: input.receiptUrl || '',
            amountTtd: total,
            status: 'pending_verification',
            verifiedByUid: '',
            notes: 'Submitted at checkout',
          },
          serverTimestampFields: ['createdAt', 'updatedAt'],
        });
      }

      await commitFirestoreWrites(writes, req.auth?.idToken);
      res.status(201).json({ data: { id: orderId, ...orderDoc } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to submit order.' });
    }
  });

  app.patch('/api/v1/orders/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    if (!isSafeDocId(id)) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }
    const parsed = updateOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    try {
      const existing = await getFirestoreDoc<Order>('orders', id, req.auth!.idToken);
      if (!existing) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const patch: Record<string, unknown> = { ...parsed.data };
      if (patch.deliveryFee !== undefined) {
        const fee = Math.max(0, Number(patch.deliveryFee) || 0);
        patch.deliveryFee = fee;
        patch.total = roundMoney(Math.max(0, existing.subtotal - existing.discountAmount + fee));
      }

      const wasUnconfirmed =
        existing.status === 'New' || existing.status === 'Pending Confirmation';
      const isNowConfirming = patch.status === 'Confirmed' && wasUnconfirmed;

      const writes: CommitWriteOperation[] = [
        {
          type: 'update',
          collection: 'orders',
          docId: id,
          data: patch,
          updateMaskFields: Object.keys(patch),
          serverTimestampFields: ['updatedAt'],
        },
      ];

      if (isNowConfirming) {
        const settings = await getFirestoreDoc<BusinessSettings>(
          'businessSettings',
          'main',
          req.auth!.idToken
        );
        const policy = settings?.inventoryDeductionPolicy || 'on_confirm';
        if (policy === 'on_confirm') {
          for (const item of existing.items) {
            const prod = await getFirestoreDoc<Product>('products', item.productId, req.auth!.idToken);
            if (!prod || !prod.trackStock) continue;
            const prevStock = Number(prod.stockQuantity || 0);
            const nextStock = Math.max(0, prevStock - item.quantity);
            const updatedSizes = (prod.sizes || []).map((sz) =>
              sz.label === item.sizeLabel
                ? { ...sz, stock: Math.max(0, Number(sz.stock || 0) - item.quantity) }
                : sz
            );
            writes.push({
              type: 'update',
              collection: 'products',
              docId: prod.id,
              data: { stockQuantity: nextStock, sizes: updatedSizes },
              updateMaskFields: ['stockQuantity', 'sizes'],
              serverTimestampFields: ['updatedAt'],
            });
            writes.push({
              type: 'create',
              collection: 'inventoryMovements',
              docId: generateDocId('mov'),
              data: {
                productId: prod.id,
                productName: item.productName,
                sizeLabel: item.sizeLabel || 'Standard',
                movementType: 'order_confirmed',
                quantityDelta: -item.quantity,
                previousStock: prevStock,
                newStock: nextStock,
                reason: `Order ${existing.orderRef} confirmed`,
                orderRef: existing.orderRef,
                performedByUid: req.auth!.uid,
              },
              serverTimestampFields: ['createdAt'],
            });
          }
        }
      }

      await commitFirestoreWrites(writes, req.auth!.idToken);
      res.json({ data: { ...existing, ...patch, id } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update order.' });
    }
  });

  // Payment Verification
  app.post('/api/v1/payments/:orderId/verify', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const orderId = String(req.params.orderId || '');
    if (!isSafeDocId(orderId)) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }
    const parsed = verifyPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    try {
      const order = await getFirestoreDoc<Order>('orders', orderId, req.auth!.idToken);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const verified = parsed.data.action === 'verify';
      const nextPaymentStatus = verified ? 'Paid' : 'Unpaid';
      const writes: CommitWriteOperation[] = [
        {
          type: 'update',
          collection: 'orders',
          docId: orderId,
          data: {
            paymentStatus: nextPaymentStatus,
            paymentVerifiedBy: req.auth!.uid,
          },
          updateMaskFields: ['paymentStatus', 'paymentVerifiedBy'],
          serverTimestampFields: ['paymentVerifiedAt', 'updatedAt'],
        },
      ];

      const relatedPayments = await listFirestoreDocs<PaymentRecord>(
        'paymentRecords',
        { where: { field: 'orderId', value: orderId }, limit: 10 },
        req.auth!.idToken
      );

      if (relatedPayments.length > 0) {
        for (const rec of relatedPayments) {
          writes.push({
            type: 'update',
            collection: 'paymentRecords',
            docId: rec.id,
            data: {
              status: verified ? 'verified' : 'rejected',
              verifiedByUid: req.auth!.uid,
              notes: parsed.data.notes || (verified ? 'Receipt verified' : 'Receipt rejected'),
            },
            updateMaskFields: ['status', 'verifiedByUid', 'notes'],
            serverTimestampFields: ['updatedAt'],
          });
        }
      } else {
        writes.push({
          type: 'create',
          collection: 'paymentRecords',
          docId: generateDocId('pay'),
          data: {
            orderId,
            orderRef: order.orderRef,
            customerUid: order.customerUid || null,
            method: order.paymentMethod || 'Commercial Bank Transfer',
            referenceCode: order.paymentReference || '',
            receiptUrl: order.receiptUrl || '',
            amountTtd: order.total,
            status: verified ? 'verified' : 'rejected',
            verifiedByUid: req.auth!.uid,
            notes: parsed.data.notes || (verified ? 'Payment verified' : 'Payment rejected'),
          },
          serverTimestampFields: ['createdAt', 'updatedAt'],
        });
      }

      await commitFirestoreWrites(writes, req.auth!.idToken);
      res.json({ data: { orderId, paymentStatus: nextPaymentStatus, verified } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to verify payment.' });
    }
  });

  // Production Batches
  app.get('/api/v1/batches', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const batches = await listFirestoreDocs<ProductionBatch>(
        'productionBatches',
        { limit: 200 },
        req.auth!.idToken
      );
      res.json({ data: batches });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load batches.' });
    }
  });

  app.post('/api/v1/batches', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = createBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    try {
      const input = parsed.data;
      const product = await getFirestoreDoc<Product>('products', input.productId, req.auth!.idToken);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const existingBatches = await listFirestoreDocs<ProductionBatch>(
        'productionBatches',
        { limit: 100 },
        req.auth!.idToken
      );
      const batchCode = input.batchCode || generateBatchCode(product.name, existingBatches.length);
      const batchId = generateDocId('bat');

      const prevStock = Number(product.stockQuantity || 0);
      const nextStock = prevStock + input.quantityProduced;
      const updatedSizes = (product.sizes || []).map((sz) =>
        sz.label === input.sizeLabel
          ? { ...sz, stock: Number(sz.stock || 0) + input.quantityProduced }
          : sz
      );

      const batchData: Record<string, unknown> = {
        batchCode,
        productId: product.id,
        productName: product.name,
        sizeLabel: input.sizeLabel || 'Standard',
        quantityProduced: input.quantityProduced,
        quantityRemaining: input.quantityProduced,
        manufacturedAt: input.manufacturedAt,
        expiresAt: input.expiresAt || '',
        status: 'active',
        notes: input.notes || '',
        performedByUid: req.auth!.uid,
      };

      const writes: CommitWriteOperation[] = [
        {
          type: 'create',
          collection: 'productionBatches',
          docId: batchId,
          data: batchData,
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
        {
          type: 'update',
          collection: 'products',
          docId: product.id,
          data: { stockQuantity: nextStock, sizes: updatedSizes },
          updateMaskFields: ['stockQuantity', 'sizes'],
          serverTimestampFields: ['updatedAt'],
        },
        {
          type: 'create',
          collection: 'inventoryMovements',
          docId: generateDocId('mov'),
          data: {
            productId: product.id,
            productName: product.name,
            sizeLabel: input.sizeLabel || 'Standard',
            movementType: 'batch_production',
            quantityDelta: input.quantityProduced,
            previousStock: prevStock,
            newStock: nextStock,
            reason: `Batch ${batchCode} logged`,
            orderRef: '',
            batchCode,
            performedByUid: req.auth!.uid,
          },
          serverTimestampFields: ['createdAt'],
        },
      ];

      await commitFirestoreWrites(writes, req.auth!.idToken);
      res.status(201).json({ data: { id: batchId, ...batchData } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to log production batch.' });
    }
  });

  // Dashboard Metrics
  app.get('/api/v1/dashboard/metrics', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const [orders, products, batches] = await Promise.all([
        listFirestoreDocs<Order>('orders', { limit: 300 }, req.auth!.idToken),
        listFirestoreDocs<Product>('products', { limit: 150 }, req.auth!.idToken),
        listFirestoreDocs<ProductionBatch>('productionBatches', { limit: 200 }, req.auth!.idToken),
      ]);

      const recorded = new Set([
        'Confirmed',
        'Preparing',
        'Ready for Pickup',
        'Out for Delivery',
        'Completed',
      ]);
      const todayIso = new Date().toISOString().slice(0, 10);

      let todayRevenueTtd = 0;
      let totalRevenueTtd = 0;
      let pendingOrdersCount = 0;
      let readyForFulfillmentCount = 0;

      for (const o of orders) {
        if (o.status === 'New' || o.status === 'Pending Confirmation') {
          pendingOrdersCount++;
        }
        if (o.status === 'Ready for Pickup' || o.status === 'Out for Delivery') {
          readyForFulfillmentCount++;
        }
        if (recorded.has(o.status)) {
          totalRevenueTtd = roundMoney(totalRevenueTtd + Number(o.total || 0));
          const created = typeof o.createdAt === 'string' ? o.createdAt.slice(0, 10) : '';
          if (created === todayIso) {
            todayRevenueTtd = roundMoney(todayRevenueTtd + Number(o.total || 0));
          }
        }
      }

      const lowStockCount = products.filter(
        (p) => p.trackStock && p.stockQuantity <= p.lowStockThreshold
      ).length;

      const expiringBatchCount = batches.filter((b) => {
        if (b.status !== 'active' || !b.expiresAt) return false;
        const st = getBatchExpiryStatus(b.expiresAt);
        return st === 'expired' || st === 'expiring_soon';
      }).length;

      res.json({
        data: {
          todayRevenueTtd,
          totalRevenueTtd,
          pendingOrdersCount,
          readyForFulfillmentCount,
          lowStockCount,
          expiringBatchCount,
          totalOrders: orders.length,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to compute metrics.' });
    }
  });

  // Customers
  app.get('/api/v1/customers', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const customers = await listFirestoreDocs<CustomerRecord>(
        'customers',
        { limit: 250 },
        req.auth!.idToken
      );
      res.json({ data: customers });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load customers.' });
    }
  });

  // Settings
  app.get('/api/v1/settings', parseOptionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const doc = await getFirestoreDoc<BusinessSettings>(
        'businessSettings',
        'main',
        req.auth?.idToken
      );
      res.json({ data: { ...DEFAULT_BUSINESS_SETTINGS, ...(doc || {}) } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load settings.' });
    }
  });

  app.patch('/api/v1/settings', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    try {
      const existing = await getFirestoreDoc<BusinessSettings>(
        'businessSettings',
        'main',
        req.auth!.idToken
      );
      const merged = {
        ...DEFAULT_BUSINESS_SETTINGS,
        ...(existing || {}),
        ...parsed.data,
      };
      delete (merged as Record<string, unknown>).id;
      delete (merged as Record<string, unknown>).updatedAt;

      await commitFirestoreWrites(
        [
          {
            type: 'upsert',
            collection: 'businessSettings',
            docId: 'main',
            data: merged,
            serverTimestampFields: ['updatedAt'],
          },
        ],
        req.auth!.idToken
      );
      res.json({ data: merged });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  });

  // Fallback 404 for unknown API paths so they never hit SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // ---------------------------------------------------------------------------
  // Vite Dev Middleware / Production Static Asset Server
  // ---------------------------------------------------------------------------
  const NOOP_VITE_CLIENT_JS = `import "/@vite/env";
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
class ErrorOverlay extends HTMLElement {}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`;

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(NOOP_VITE_CLIENT_JS);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Auntie's Secret server listening on http://0.0.0.0:${port}`);
  });
}

void createServerApp();
