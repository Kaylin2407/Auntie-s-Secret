import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  MapPin,
  MessageCircle,
  Receipt,
  ShoppingBag,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DEFAULT_DELIVERY_ZONES } from '../lib/defaults';
import { db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  computePromotionDiscount,
  FIELD_LIMITS,
  formatTtd,
  generateDocId,
  generateOrderRef,
  roundMoney,
  sanitizeString,
} from '../lib/validation';
import type { DeliveryMethod, OrderItem, Product } from '../types';
import { FallbackImage } from '../components/FallbackImage';

interface SubmittedReceipt {
  orderRef: string;
  whatsappUrl: string;
  formattedMessage: string;
  total: number;
  hasBankProof: boolean;
}

export const OrderCheckoutPage: React.FC = () => {
  const {
    cart,
    products,
    settings,
    user,
    removeFromCart,
    updateCartQuantity,
    clearCart,
    cartSubtotal,
    cartDiscount,
    appliedPromoCode,
    setAppliedPromoCode,
    appliedPromotion,
  } = useStore();

  const activeZones = useMemo(() => {
    const zones =
      settings.deliveryZones && settings.deliveryZones.length > 0
        ? settings.deliveryZones
        : DEFAULT_DELIVERY_ZONES;
    return zones.filter((z) => z.isActive);
  }, [settings.deliveryZones]);

  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('pickup');
  const [deliveryArea, setDeliveryArea] = useState(activeZones[0]?.name || '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(
    settings.acceptedPaymentMethods[0] || 'Cash on Delivery / Pickup'
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [specialInstructions, setSpecialInstructions] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedZone = useMemo(
    () => activeZones.find((z) => z.name === deliveryArea) || activeZones[0] || null,
    [activeZones, deliveryArea]
  );

  const zoneBaseFee =
    deliveryMethod === 'delivery'
      ? selectedZone
        ? selectedZone.feeTtd
        : settings.defaultDeliveryFeeTtd
      : 0;

  const deliveryFee =
    deliveryMethod === 'delivery'
      ? settings.freeDeliveryThresholdTtd > 0 && cartSubtotal >= settings.freeDeliveryThresholdTtd
        ? 0
        : zoneBaseFee
      : 0;

  const estimatedTotal = roundMoney(Math.max(0, cartSubtotal - cartDiscount + deliveryFee));
  const isBankTransfer = paymentMethod.toLowerCase().includes('bank');

  const handleReceiptUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setFormError('Receipt upload must be an image file (JPG, PNG, WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Receipt image must be 5 MB or smaller.');
      return;
    }
    setUploadingReceipt(true);
    setFormError(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '');
      const storageRef = ref(storage, `receipts/${Date.now()}-${safeName}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setReceiptUrl(url);
    } catch {
      setFormError('Could not upload receipt image right now. You can enter the bank reference code and send the screenshot directly in WhatsApp.');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (cart.length === 0) {
      setFormError('Your cart is empty. Add products before submitting an order.');
      return;
    }

    const cleanName = sanitizeString(customerName, FIELD_LIMITS.customerNameMax);
    const cleanPhone = sanitizeString(customerPhone, FIELD_LIMITS.customerPhoneMax);
    const cleanArea = sanitizeString(deliveryArea, FIELD_LIMITS.deliveryAreaMax);
    const cleanAddress = sanitizeString(deliveryAddress, FIELD_LIMITS.addressMax);
    const cleanInstructions = sanitizeString(specialInstructions, FIELD_LIMITS.instructionsMax);
    const cleanRef = sanitizeString(paymentReference, FIELD_LIMITS.paymentRefMax);
    const cleanReceiptUrl = sanitizeString(receiptUrl, FIELD_LIMITS.urlMax);

    if (!cleanName) {
      setFormError('Please enter your full name.');
      return;
    }
    if (cleanPhone.length < 7) {
      setFormError('Please enter a valid contact phone or WhatsApp number.');
      return;
    }
    if (deliveryMethod === 'delivery' && cleanAddress.length < 5) {
      setFormError('Please enter your delivery address.');
      return;
    }

    setSubmitting(true);
    try {
      const verifiedItems: OrderItem[] = [];
      for (const item of cart) {
        const prodSnap = await getDoc(doc(db, 'products', item.productId)).catch((err) =>
          handleFirestoreError(err, OperationType.GET, `products/${item.productId}`)
        );
        if (!prodSnap.exists()) {
          setFormError(`"${item.productName}" is no longer available in the catalogue.`);
          setSubmitting(false);
          return;
        }
        const liveProd = { id: prodSnap.id, ...prodSnap.data() } as Product;
        if (!liveProd.isPublished || !liveProd.isAvailable) {
          setFormError(`"${liveProd.name}" is currently unavailable. Please remove it from your bag.`);
          setSubmitting(false);
          return;
        }
        const matchedSize = liveProd.sizes.find((s) => s.label === item.sizeLabel);
        if (matchedSize && matchedSize.isAvailable === false) {
          setFormError(`"${liveProd.name}" (${matchedSize.label}) is currently sold out.`);
          setSubmitting(false);
          return;
        }
        const authoritativePrice = matchedSize ? matchedSize.priceTtd : liveProd.priceTtd;
        const availStock = matchedSize ? matchedSize.stock : liveProd.stockQuantity;
        if (liveProd.trackStock && availStock < item.quantity) {
          setFormError(
            `Only ${availStock} left of "${liveProd.name}" (${item.sizeLabel || 'Standard'}).`
          );
          setSubmitting(false);
          return;
        }
        verifiedItems.push({
          productId: liveProd.id,
          productName: sanitizeString(liveProd.name, FIELD_LIMITS.productNameMax),
          sizeLabel: sanitizeString(item.sizeLabel || 'Standard', 80),
          quantity: item.quantity,
          unitPrice: authoritativePrice,
          lineTotal: roundMoney(authoritativePrice * item.quantity),
          ...(matchedSize?.sku ? { sku: sanitizeString(matchedSize.sku, 40) } : {}),
        });
      }

      const authSubtotal = roundMoney(
        verifiedItems.reduce((sum, i) => sum + i.lineTotal, 0)
      );

      if (settings.minimumOrderTtd > 0 && authSubtotal < settings.minimumOrderTtd) {
        setFormError(
          `Minimum order subtotal is ${formatTtd(settings.minimumOrderTtd)}.`
        );
        setSubmitting(false);
        return;
      }

      const authDiscount = computePromotionDiscount(authSubtotal, appliedPromotion);
      const liveZone = activeZones.find((z) => z.name === cleanArea) || selectedZone;
      const authZoneFee = liveZone ? liveZone.feeTtd : settings.defaultDeliveryFeeTtd;
      const authDeliveryFee =
        deliveryMethod === 'delivery'
          ? settings.freeDeliveryThresholdTtd > 0 && authSubtotal >= settings.freeDeliveryThresholdTtd
            ? 0
            : authZoneFee
          : 0;
      const authTotal = roundMoney(Math.max(0, authSubtotal - authDiscount + authDeliveryFee));

      const orderRef = generateOrderRef();
      const orderId = generateDocId('ord');
      const hasBankProof = Boolean(cleanRef || cleanReceiptUrl);
      const customerUid = user?.uid && user.emailVerified ? user.uid : null;

      const orderPayload = {
        orderRef,
        customerUid,
        customerName: cleanName,
        customerPhone: cleanPhone,
        deliveryMethod,
        deliveryArea: deliveryMethod === 'delivery' ? cleanArea : 'Belmont Pickup',
        deliveryAddress: deliveryMethod === 'delivery' ? cleanAddress : '',
        preferredDate: sanitizeString(preferredDate, 30),
        preferredTime: sanitizeString(preferredTime, 40),
        specialInstructions: cleanInstructions,
        items: verifiedItems,
        subtotal: authSubtotal,
        discountAmount: authDiscount,
        promotionCode: appliedPromotion ? appliedPromotion.code : '',
        deliveryFee: authDeliveryFee,
        total: authTotal,
        status: 'Pending Confirmation',
        paymentStatus: hasBankProof ? 'Pending Verification' : 'Unpaid',
        paymentMethod: sanitizeString(paymentMethod, 80),
        paymentReference: cleanRef,
        receiptUrl: cleanReceiptUrl,
        paymentVerifiedBy: '',
        source: 'storefront',
        internalNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderPayload);

      if (hasBankProof) {
        const payId = generateDocId('pay');
        batch.set(doc(db, 'paymentRecords', payId), {
          orderId,
          orderRef,
          customerUid,
          method: sanitizeString(paymentMethod, 80) || 'Commercial Bank Transfer',
          referenceCode: cleanRef,
          receiptUrl: cleanReceiptUrl,
          amountTtd: authTotal,
          status: 'pending_verification',
          verifiedByUid: '',
          notes: 'Submitted by customer at checkout',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`)
      );

      const formattedMessage = buildWhatsAppOrderMessage({
        customerName: cleanName,
        customerPhone: cleanPhone,
        orderRef,
        items: verifiedItems,
        subtotal: authSubtotal,
        discountAmount: authDiscount,
        promotionCode: appliedPromotion ? appliedPromotion.code : '',
        deliveryFee: authDeliveryFee,
        total: authTotal,
        deliveryMethod,
        deliveryArea: deliveryMethod === 'delivery' ? cleanArea : undefined,
        deliveryAddress: cleanAddress,
        preferredDate,
        preferredTime,
        paymentMethod,
        paymentReference: cleanRef || undefined,
        specialInstructions: cleanInstructions,
      });

      const whatsappUrl = buildWhatsAppUrl(settings.whatsappNumber, formattedMessage);
      clearCart();
      setReceipt({
        orderRef,
        whatsappUrl,
        formattedMessage,
        total: authTotal,
        hasBankProof,
      });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not submit your order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12 lg:py-16">
        <div className="rounded-2xl bg-white border border-[#173B20]/15 p-6 sm:p-10 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#FFF5D6] border border-[#06451E]/15 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-[#06451E]" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8A5A00]">
                Order Submitted · Status: Pending Confirmation
                {receipt.hasBankProof ? ' · Payment Pending Verification' : ''}
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold text-[#06451E]">
                Reference {receipt.orderRef}
              </h1>
              <p className="mt-2 text-sm text-[#173B20]/85 leading-relaxed">
                Your order has been logged for review, and is currently{' '}
                <strong>Pending Confirmation</strong>. Opening WhatsApp does not automatically confirm your order — Auntie&apos;s Secret will confirm availability, delivery arrangements, and payment directly in chat.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#FFFDF7] border border-[#06451E]/15 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#173B20]/75">
                WhatsApp Order Summary
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(receipt.formattedMessage);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    // Clipboard unavailable
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#06451E] hover:text-[#8A5A00]"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copied ? 'Copied' : 'Copy Text'}</span>
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-mono text-xs text-[#173B20]/90 leading-relaxed">
              {receipt.formattedMessage}
            </pre>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <a
              href={receipt.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#06451E] px-6 py-3.5 text-sm font-bold text-white hover:bg-[#173B20] transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
              <span>Send Order via WhatsApp ({formatTtd(receipt.total)})</span>
            </a>
            <Link
              to="/products"
              className="inline-flex items-center justify-center rounded-lg border border-[#06451E]/25 px-5 py-3.5 text-sm font-semibold text-[#06451E] hover:bg-[#FFF5D6]"
            >
              Continue Browsing
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-[#06451E] text-white border-b border-[#F5B916]/30">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B916]">
              WhatsApp Checkout
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold text-white">
              Complete Your Order
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#FFF5D6]/90 leading-relaxed">
              Review your items, choose Trinidad delivery or Belmont pickup, and send your formatted order directly to WhatsApp{' '}
              <span className="font-mono-tabular font-semibold text-[#F5B916]">
                {settings.whatsappNumber}
              </span>.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        {cart.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#06451E]/15 p-10 text-center max-w-xl mx-auto">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FFF5D6] border border-[#06451E]/15 flex items-center justify-center mb-4">
              <ShoppingBag className="w-6 h-6 text-[#8A5A00]" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#06451E]">
              Your Order Bag is Empty
            </h2>
            <p className="mt-2 text-sm text-[#173B20]/80">
              Select homemade seasonings, pepper sauces, juices, or traditional foods from our catalogue to prepare a WhatsApp order.
            </p>
            <Link
              to="/products"
              className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#06451E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#173B20]"
            >
              Browse Our Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Checkout Form */}
            <form
              onSubmit={handleSubmitOrder}
              className="lg:col-span-7 rounded-2xl bg-white border border-[#06451E]/15 p-6 sm:p-8 space-y-6"
            >
              <h2 className="font-display text-2xl font-semibold text-[#06451E]">
                Customer &amp; Fulfilment Details
              </h2>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.customerNameMax}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    WhatsApp / Contact Number *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={FIELD_LIMITS.customerPhoneMax}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+1 (868) ..."
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-2">
                  Order Type *
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod('pickup')}
                    className={`py-3 px-4 rounded-lg text-sm font-semibold border transition-colors ${
                      deliveryMethod === 'pickup'
                        ? 'bg-[#06451E] text-white border-[#06451E]'
                        : 'bg-[#FFFDF7] text-[#06451E] border-[#173B20]/20 hover:bg-[#FFF5D6]'
                    }`}
                  >
                    Kitchen Pickup (Free)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod('delivery')}
                    className={`py-3 px-4 rounded-lg text-sm font-semibold border transition-colors ${
                      deliveryMethod === 'delivery'
                        ? 'bg-[#06451E] text-white border-[#06451E]'
                        : 'bg-[#FFFDF7] text-[#06451E] border-[#173B20]/20 hover:bg-[#FFF5D6]'
                    }`}
                  >
                    Island-Wide Delivery
                  </button>
                </div>
                {deliveryMethod === 'pickup' && (settings.pickupHours || settings.pickupInfo) && (
                  <p className="mt-2 text-xs text-[#173B20]/75">
                    {settings.pickupHours ? `Pickup Hours: ${settings.pickupHours}. ` : ''}
                    {settings.pickupInfo}
                  </p>
                )}
                {deliveryMethod === 'delivery' && settings.deliveryInfo && (
                  <p className="mt-2 text-xs text-[#173B20]/75">{settings.deliveryInfo}</p>
                )}
              </div>

              {deliveryMethod === 'delivery' && (
                <div className="space-y-4">
                  {activeZones.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#8A5A00]" aria-hidden="true" />
                          Delivery Zone (Trinidad) *
                        </span>
                      </label>
                      <select
                        value={deliveryArea}
                        onChange={(e) => setDeliveryArea(e.target.value)}
                        className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                      >
                        {activeZones.map((zone) => (
                          <option key={zone.id} value={zone.name}>
                            {zone.name} — {formatTtd(zone.feeTtd)}
                            {zone.areaNotes ? ` (${zone.areaNotes})` : ''}
                          </option>
                        ))}
                      </select>
                      {settings.freeDeliveryThresholdTtd > 0 && (
                        <p className="mt-1 text-xs text-[#06451E]">
                          Free delivery on orders over {formatTtd(settings.freeDeliveryThresholdTtd)}.
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                      Delivery Address *
                    </label>
                    <textarea
                      rows={2}
                      required
                      maxLength={FIELD_LIMITS.addressMax}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Street address, landmark, gate instructions"
                      className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    Preferred Date
                  </label>
                  <input
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    Preferred Time
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    placeholder="e.g. Afternoon 2:00 PM"
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75">
                  Preferred Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                >
                  {(settings.acceptedPaymentMethods.length > 0
                    ? settings.acceptedPaymentMethods
                    : ['Cash on Delivery / Pickup', 'Linx / Card on Delivery', 'Commercial Bank Transfer']
                  ).map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>

                {isBankTransfer && (
                  <div className="rounded-xl border border-[#06451E]/20 bg-[#FFF5D6]/50 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#06451E]">
                      <Receipt className="w-4 h-4 text-[#8A5A00]" aria-hidden="true" />
                      <span>Bank Transfer Receipt &amp; Reference (Optional)</span>
                    </div>
                    {settings.bankTransferDetails && (
                      <p className="text-xs text-[#173B20]/90 whitespace-pre-line bg-white/80 rounded-lg p-2.5 border border-[#06451E]/10">
                        {settings.bankTransferDetails}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.paymentRefMax}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="Bank transaction reference #"
                        className="w-full rounded-lg border border-[#173B20]/20 bg-white px-3 py-2 text-xs font-mono text-[#173B20]"
                      />
                      <label className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#06451E]/25 bg-white px-3 py-2 text-xs font-semibold text-[#06451E] cursor-pointer hover:bg-[#FFFDF7]">
                        <Upload className="w-3.5 h-3.5 text-[#8A5A00]" aria-hidden="true" />
                        <span>
                          {uploadingReceipt
                            ? 'Uploading receipt...'
                            : receiptUrl
                            ? 'Receipt Attached ✓'
                            : 'Upload Transfer Slip'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleReceiptUpload(f);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                  Special Instructions
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.instructionsMax}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Spice preferences, gate code, or dietary notes"
                  className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || uploadingReceipt}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#06451E] px-6 py-3.5 min-h-[48px] text-sm font-bold text-white hover:bg-[#173B20] disabled:opacity-60 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Preparing WhatsApp Order...'
                    : `Submit Order & Prepare WhatsApp (${formatTtd(estimatedTotal)})`}
                </span>
              </button>
            </form>

            {/* Order Summary Sidebar */}
            <div className="lg:col-span-5 rounded-2xl bg-white border border-[#173B20]/10 p-6 sm:p-7 space-y-5">
              <h2 className="font-display text-2xl font-semibold text-[#06451E]">
                Order Summary
              </h2>

              <ul className="divide-y divide-[#173B20]/10">
                {cart.map((item) => {
                  const liveProd = products.find((p) => p.id === item.productId);
                  const unavailable = liveProd && (!liveProd.isAvailable || !liveProd.isPublished);
                  return (
                    <li key={`${item.productId}-${item.sizeLabel}`} className="py-3.5 flex gap-3">
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#FFF5D6] shrink-0">
                        <FallbackImage
                          src={item.imageUrl}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between gap-2">
                          <p className="text-sm font-semibold text-[#06451E] truncate">
                            {item.productName}
                          </p>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.productId, item.sizeLabel)}
                            aria-label={`Remove ${item.productName}`}
                            className="text-[#173B20]/45 hover:text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-[#173B20]/65">
                          {item.sizeLabel || 'Standard'} · {formatTtd(item.unitPrice)}
                        </p>
                        {unavailable && (
                          <p className="text-xs font-medium text-amber-700 mt-0.5">
                            Unavailable — remove to continue
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between">
                          <div className="inline-flex items-center border border-[#173B20]/15 rounded-md">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(item.productId, item.sizeLabel, item.quantity - 1)
                              }
                              className="px-2 py-1 text-xs font-semibold text-[#06451E]"
                            >
                              -
                            </button>
                            <span className="px-2 text-xs font-mono-tabular">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(item.productId, item.sizeLabel, item.quantity + 1)
                              }
                              className="px-2 py-1 text-xs font-semibold text-[#06451E]"
                            >
                              +
                            </button>
                          </div>
                          <span className="text-sm font-semibold font-mono-tabular text-[#06451E]">
                            {formatTtd(item.unitPrice * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="pt-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/70 mb-1.5">
                  Promo Code
                </label>
                <input
                  type="text"
                  value={appliedPromoCode}
                  onChange={(e) => setAppliedPromoCode(e.target.value)}
                  placeholder="Enter promo code (if any)"
                  className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3 py-2 text-xs text-[#173B20] focus:border-[#06451E] focus:outline-none"
                />
                {appliedPromotion && (
                  <p className="mt-1 text-xs font-medium text-[#06451E]">
                    Active: {appliedPromotion.title}
                  </p>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-[#173B20]/10 text-sm">
                <div className="flex justify-between text-[#173B20]/75">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular">{formatTtd(cartSubtotal)}</span>
                </div>
                {cartDiscount > 0 && (
                  <div className="flex justify-between text-[#06451E] font-medium">
                    <span>Discount</span>
                    <span className="font-mono-tabular">-{formatTtd(cartDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#173B20]/75">
                  <span>
                    {deliveryMethod === 'delivery' && selectedZone
                      ? `Delivery (${selectedZone.name})`
                      : 'Delivery Fee'}
                  </span>
                  <span className="font-mono-tabular">
                    {deliveryMethod === 'delivery' ? formatTtd(deliveryFee) : 'TT$0.00'}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#06451E] pt-2 border-t border-[#173B20]/10">
                  <span>Total (TTD)</span>
                  <span className="font-mono-tabular">{formatTtd(estimatedTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
