import React, { useEffect, useMemo, useState } from 'react';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  CheckCircle2,
  MessageCircle,
  Plus,
  Printer,
  Receipt,
  Search,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { DEFAULT_DELIVERY_ZONES } from '../../lib/defaults';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  buildWhatsAppUrl,
  FIELD_LIMITS,
  formatFirestoreTimestamp,
  formatTtd,
  generateDocId,
  generateOrderRef,
  isSafeHttpUrl,
  roundMoney,
  sanitizeString,
  toDateFromTimestamp,
} from '../../lib/validation';
import type {
  DeliveryMethod,
  Order,
  OrderItem,
  OrderStatus,
  PaymentRecord,
  PaymentStatus,
  Product,
} from '../../types';

const ORDER_STATUSES: OrderStatus[] = [
  'New',
  'Pending Confirmation',
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Out for Delivery',
  'Completed',
  'Cancelled',
];

const QUEUE_TABS: { key: string; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'Pending Confirmation', label: 'New / Pending' },
  { key: 'Confirmed', label: 'Confirmed' },
  { key: 'Preparing', label: 'Preparing' },
  { key: 'Ready for Pickup', label: 'Ready' },
  { key: 'Out for Delivery', label: 'Out for Delivery' },
  { key: 'Completed', label: 'Completed' },
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Unpaid',
  'Pending Verification',
  'Paid',
  'Refunded',
];

interface AdminOrdersProps {
  orders: Order[];
  paymentRecords?: PaymentRecord[];
  onRefreshOrders: () => Promise<void>;
  quickOpenOrderSignal?: number;
}

export const AdminOrders: React.FC<AdminOrdersProps> = ({
  orders,
  paymentRecords = [],
  onRefreshOrders,
  quickOpenOrderSignal = 0,
}) => {
  const { user, settings, products, refreshStoreData } = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [receiptModalOrder, setReceiptModalOrder] = useState<Order | null>(null);
  const [kitchenSlipOrder, setKitchenSlipOrder] = useState<Order | null>(null);

  const [editStatus, setEditStatus] = useState<OrderStatus>('Pending Confirmation');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('Unpaid');
  const [editPaymentMethod, setEditPaymentMethod] = useState('');
  const [editDeliveryFee, setEditDeliveryFee] = useState(0);
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Manual Order Modal State
  const [manualOpen, setManualOpen] = useState(false);
  const [mName, setMName] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mDeliveryMethod, setMDeliveryMethod] = useState<DeliveryMethod>('pickup');
  const [mDeliveryArea, setMDeliveryArea] = useState('');
  const [mAddress, setMAddress] = useState('');
  const [mPaymentMethod, setMPaymentMethod] = useState(
    settings.acceptedPaymentMethods[0] || 'Cash on Delivery / Pickup'
  );
  const [mStatus, setMStatus] = useState<OrderStatus>('Confirmed');
  const [mPaymentStatus, setMPaymentStatus] = useState<PaymentStatus>('Unpaid');
  const [mNotes, setMNotes] = useState('');
  const [mProductId, setMProductId] = useState('');
  const [mSizeLabel, setMSizeLabel] = useState('Standard');
  const [mQty, setMQty] = useState(1);
  const [mItems, setMItems] = useState<OrderItem[]>([]);

  const activeZones = useMemo(() => {
    const zones =
      settings.deliveryZones && settings.deliveryZones.length > 0
        ? settings.deliveryZones
        : DEFAULT_DELIVERY_ZONES;
    return zones.filter((z) => z.isActive);
  }, [settings.deliveryZones]);

  const openManualModal = () => {
    const first = products[0];
    setMName('');
    setMPhone('');
    setMDeliveryMethod('pickup');
    setMDeliveryArea(activeZones[0]?.name || '');
    setMAddress('');
    setMPaymentMethod(settings.acceptedPaymentMethods[0] || 'Cash on Delivery / Pickup');
    setMStatus('Confirmed');
    setMPaymentStatus('Unpaid');
    setMNotes('');
    setMProductId(first?.id || '');
    setMSizeLabel(first?.sizes?.[0]?.label || 'Standard');
    setMQty(1);
    setMItems([]);
    setFeedback(null);
    setManualOpen(true);
  };

  useEffect(() => {
    if (quickOpenOrderSignal > 0) {
      openManualModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickOpenOrderSignal]);

  const openOrder = (order: Order) => {
    setSelectedOrder(order);
    setEditStatus(order.status);
    setEditPaymentStatus(order.paymentStatus);
    setEditPaymentMethod(order.paymentMethod || '');
    setEditDeliveryFee(order.deliveryFee || 0);
    setEditNotes(order.internalNotes || '');
    setFeedback(null);
  };

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      if (o.status === 'New' || o.status === 'Pending Confirmation') {
        map['Pending Confirmation'] = (map['Pending Confirmation'] || 0) + 1;
      } else {
        map[o.status] = (map[o.status] || 0) + 1;
      }
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'Pending Confirmation') {
        if (o.status !== 'New' && o.status !== 'Pending Confirmation') return false;
      } else if (statusFilter !== 'all' && o.status !== statusFilter) {
        return false;
      }
      if (dateFilter) {
        const d = toDateFromTimestamp(o.createdAt);
        const iso = d ? d.toISOString().slice(0, 10) : '';
        if (iso !== dateFilter) return false;
      }
      if (!term) return true;
      return (
        o.orderRef.toLowerCase().includes(term) ||
        o.customerName.toLowerCase().includes(term) ||
        o.customerPhone.toLowerCase().includes(term)
      );
    });
  }, [orders, statusFilter, dateFilter, search]);

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !user) return;
    setSaving(true);
    setFeedback(null);

    try {
      const fee = Math.max(0, Number(editDeliveryFee) || 0);
      const recalculatedTotal = roundMoney(
        Math.max(0, selectedOrder.subtotal - selectedOrder.discountAmount + fee)
      );

      const wasUnconfirmed =
        selectedOrder.status === 'New' || selectedOrder.status === 'Pending Confirmation';
      const isNowConfirming = editStatus === 'Confirmed' && wasUnconfirmed;
      const shouldDeduct =
        isNowConfirming && settings.inventoryDeductionPolicy === 'on_confirm';

      await runTransaction(db, async (tx) => {
        const orderRefDoc = doc(db, 'orders', selectedOrder.id);

        if (shouldDeduct) {
          // Read all tracked product docs first (Firestore transaction requirement: reads before writes)
          const prodSnapshots = await Promise.all(
            selectedOrder.items.map(async (item) => ({
              item,
              ref: doc(db, 'products', item.productId),
              snap: await tx.get(doc(db, 'products', item.productId)),
            }))
          );

          for (const entry of prodSnapshots) {
            if (!entry.snap.exists()) continue;
            const prod = entry.snap.data() as Product;
            if (!prod.trackStock) continue;
            const prevStock = Number(prod.stockQuantity || 0);
            const nextStock = Math.max(0, prevStock - entry.item.quantity);
            const updatedSizes = (prod.sizes || []).map((sz) =>
              sz.label === entry.item.sizeLabel
                ? { ...sz, stock: Math.max(0, Number(sz.stock || 0) - entry.item.quantity) }
                : sz
            );

            tx.update(entry.ref, {
              stockQuantity: nextStock,
              sizes: updatedSizes,
              updatedAt: serverTimestamp(),
            });

            const movId = generateDocId('mov');
            tx.set(doc(db, 'inventoryMovements', movId), {
              productId: entry.item.productId,
              productName: entry.item.productName,
              sizeLabel: entry.item.sizeLabel || 'Standard',
              movementType: 'order_confirmed',
              quantityDelta: -entry.item.quantity,
              previousStock: prevStock,
              newStock: nextStock,
              reason: `Order ${selectedOrder.orderRef} confirmed`,
              orderRef: selectedOrder.orderRef,
              performedByUid: user.uid,
              createdAt: serverTimestamp(),
            });
          }
        }

        tx.update(orderRefDoc, {
          status: editStatus,
          paymentStatus: editPaymentStatus,
          paymentMethod: editPaymentMethod.slice(0, 80),
          deliveryFee: fee,
          total: recalculatedTotal,
          internalNotes: editNotes.slice(0, 1500),
          updatedAt: serverTimestamp(),
        });
      }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `orders/${selectedOrder.id}`)
      );

      if (shouldDeduct) {
        await refreshStoreData();
      }
      await onRefreshOrders();
      setSelectedOrder({
        ...selectedOrder,
        status: editStatus,
        paymentStatus: editPaymentStatus,
        paymentMethod: editPaymentMethod,
        deliveryFee: fee,
        total: recalculatedTotal,
        internalNotes: editNotes,
      });
      setFeedback(
        shouldDeduct
          ? 'Order confirmed and stock deducted atomically.'
          : 'Order updated.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyPayment = async (order: Order, action: 'verify' | 'reject') => {
    if (!user) return;
    setSaving(true);
    setFeedback(null);
    try {
      const nextPaymentStatus: PaymentStatus = action === 'verify' ? 'Paid' : 'Unpaid';
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        paymentStatus: nextPaymentStatus,
        paymentVerifiedBy: user.uid,
        paymentVerifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const linkedRecords = paymentRecords.filter((r) => r.orderId === order.id);
      if (linkedRecords.length > 0) {
        for (const rec of linkedRecords) {
          batch.update(doc(db, 'paymentRecords', rec.id), {
            status: action === 'verify' ? 'verified' : 'rejected',
            verifiedByUid: user.uid,
            notes: action === 'verify' ? 'Verified by owner' : 'Rejected by owner',
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const payId = generateDocId('pay');
        batch.set(doc(db, 'paymentRecords', payId), {
          orderId: order.id,
          orderRef: order.orderRef,
          customerUid: order.customerUid || null,
          method: order.paymentMethod || 'Commercial Bank Transfer',
          referenceCode: order.paymentReference || '',
          receiptUrl: order.receiptUrl || '',
          amountTtd: order.total,
          status: action === 'verify' ? 'verified' : 'rejected',
          verifiedByUid: user.uid,
          notes: action === 'verify' ? 'Verified by owner' : 'Rejected by owner',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`)
      );

      setEditPaymentStatus(nextPaymentStatus);
      setSelectedOrder((prev) =>
        prev && prev.id === order.id
          ? { ...prev, paymentStatus: nextPaymentStatus, paymentVerifiedBy: user.uid }
          : prev
      );
      setReceiptModalOrder(null);
      await onRefreshOrders();
      setFeedback(action === 'verify' ? 'Payment verified and marked Paid.' : 'Receipt rejected and marked Unpaid.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update payment verification.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddManualItem = () => {
    const prod = products.find((p) => p.id === mProductId);
    if (!prod || mQty < 1) return;
    const matchedSize = prod.sizes.find((s) => s.label === mSizeLabel);
    const unitPrice = matchedSize ? matchedSize.priceTtd : prod.priceTtd;
    const label = matchedSize ? matchedSize.label : mSizeLabel || 'Standard';

    setMItems((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        sizeLabel: label,
        quantity: mQty,
        unitPrice,
        lineTotal: roundMoney(unitPrice * mQty),
        ...(matchedSize?.sku ? { sku: matchedSize.sku } : {}),
      },
    ]);
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || mItems.length === 0) return;
    setSaving(true);
    try {
      const subtotal = roundMoney(mItems.reduce((s, i) => s + i.lineTotal, 0));
      const matchedZone = activeZones.find((z) => z.name === mDeliveryArea);
      const deliveryFee =
        mDeliveryMethod === 'delivery'
          ? matchedZone
            ? matchedZone.feeTtd
            : settings.defaultDeliveryFeeTtd
          : 0;
      const total = roundMoney(subtotal + deliveryFee);
      const orderId = generateDocId('ord');
      const orderRef = generateOrderRef();

      await setDoc(doc(db, 'orders', orderId), {
        orderRef,
        customerUid: null,
        customerName: sanitizeString(mName, FIELD_LIMITS.customerNameMax),
        customerPhone: sanitizeString(mPhone, FIELD_LIMITS.customerPhoneMax),
        deliveryMethod: mDeliveryMethod,
        deliveryArea: mDeliveryMethod === 'delivery' ? mDeliveryArea : 'Belmont Pickup',
        deliveryAddress: mDeliveryMethod === 'delivery' ? sanitizeString(mAddress, FIELD_LIMITS.addressMax) : '',
        preferredDate: new Date().toISOString().slice(0, 10),
        preferredTime: '',
        specialInstructions: '',
        items: mItems,
        subtotal,
        discountAmount: 0,
        promotionCode: '',
        deliveryFee,
        total,
        status: mStatus,
        paymentStatus: mPaymentStatus,
        paymentMethod: mPaymentMethod,
        paymentReference: '',
        receiptUrl: '',
        paymentVerifiedBy: mPaymentStatus === 'Paid' ? user.uid : '',
        source: 'manual_admin',
        internalNotes: sanitizeString(mNotes, 1500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`));

      setManualOpen(false);
      await onRefreshOrders();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustomerToCrm = async (order: Order) => {
    setSaving(true);
    try {
      const custId = 'cust-' + order.customerPhone.replace(/\D/g, '').slice(-10) || generateDocId('cust');
      const existingSnap = await getDoc(doc(db, 'customers', custId));
      if (existingSnap.exists()) {
        const cur = existingSnap.data();
        await updateDoc(doc(db, 'customers', custId), {
          name: order.customerName,
          address: order.deliveryAddress || cur.address || '',
          totalOrders: Number(cur.totalOrders || 0) + 1,
          totalSpentTtd: roundMoney(Number(cur.totalSpentTtd || 0) + order.total),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'customers', custId), {
          name: order.customerName,
          phone: order.customerPhone,
          email: '',
          address: order.deliveryAddress || '',
          notes: `Added from order ${order.orderRef}`,
          totalOrders: 1,
          totalSpentTtd: order.total,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback('Customer saved to directory.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const buildStatusWhatsappMessage = (o: Order) =>
    `Hello ${o.customerName}, your Auntie's Secret order ${o.orderRef} (${formatTtd(o.total)}) is now "${o.status}". Let us know if you need anything else!`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#06451E]">Order Queue &amp; Fulfillment</h2>
          <p className="text-sm text-[#173B20]/75">
            Verify bank transfer receipts, confirm stock atomically, print kitchen slips, and message customers.
          </p>
        </div>
        <button
          type="button"
          onClick={openManualModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#06451E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#173B20]"
        >
          <Plus className="w-4 h-4 text-[#F5B916]" />
          <span>New Manual Order</span>
        </button>
      </div>

      {/* Operational Queue Tabs */}
      <div className="flex flex-wrap gap-2">
        {QUEUE_TABS.map((tab) => {
          const active = statusFilter === tab.key;
          const count = statusCounts[tab.key] || 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-[#06451E] text-white border-[#06451E]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono-tabular px-1.5 py-0.5 rounded text-[11px] ${
                  active ? 'bg-[#F5B916] text-[#06451E]' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference, customer, phone..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Clear Date
            </button>
          )}
        </div>
      </div>

      {/* Orders Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No orders match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Ref</th>
                  <th className="py-3 px-4 text-left font-medium">Customer</th>
                  <th className="py-3 px-4 text-left font-medium">Fulfillment</th>
                  <th className="py-3 px-4 text-left font-medium">Status</th>
                  <th className="py-3 px-4 text-left font-medium">Payment</th>
                  <th className="py-3 px-4 text-right font-medium">Total</th>
                  <th className="py-3 px-4 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => openOrder(o)}
                    className="cursor-pointer hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#06451E]">
                      {o.orderRef}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{o.customerName}</p>
                      <p className="text-xs text-slate-500 font-mono-tabular">{o.customerPhone}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <span className="capitalize">{o.deliveryMethod}</span>
                      {o.deliveryArea ? (
                        <span className="block text-xs text-slate-500">{o.deliveryArea}</span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{o.status}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          o.paymentStatus === 'Paid'
                            ? 'text-emerald-700'
                            : o.paymentStatus === 'Pending Verification'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {o.paymentStatus}
                      </span>
                      {(o.receiptUrl || o.paymentReference) && (
                        <span className="block text-[11px] text-[#06451E] font-medium">
                          Receipt / Ref attached
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                      {formatTtd(o.total)}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500">
                      {formatFirestoreTimestamp(o.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 print:hidden">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8A5A00]">
                  Order Details
                </p>
                <h3 className="text-xl font-bold font-mono-tabular text-slate-900">
                  {selectedOrder.orderRef}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setKitchenSlipOrder(selectedOrder)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Kitchen Slip</span>
                </button>
                <button type="button" onClick={() => setSelectedOrder(null)}>
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
            </div>

            {feedback && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                {feedback}
              </div>
            )}

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">{selectedOrder.customerName}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveCustomerToCrm(selectedOrder)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#06451E]"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Save Customer</span>
                  </button>
                  <a
                    href={buildWhatsAppUrl(
                      selectedOrder.customerPhone,
                      buildStatusWhatsappMessage(selectedOrder)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md bg-[#06451E] px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#F5B916]" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
              <p className="text-xs font-mono-tabular text-slate-600">{selectedOrder.customerPhone}</p>
              <p className="text-xs text-slate-600 capitalize">
                {selectedOrder.deliveryMethod}
                {selectedOrder.deliveryArea ? ` (${selectedOrder.deliveryArea})` : ''}
                {selectedOrder.deliveryAddress ? ` · ${selectedOrder.deliveryAddress}` : ''}
              </p>
              {(selectedOrder.preferredDate || selectedOrder.preferredTime) && (
                <p className="text-xs text-slate-600">
                  Requested: {selectedOrder.preferredDate} {selectedOrder.preferredTime}
                </p>
              )}
              {selectedOrder.specialInstructions && (
                <p className="text-xs text-slate-700 pt-1">
                  Note: {selectedOrder.specialInstructions}
                </p>
              )}
            </div>

            {/* Bank Receipt & Payment Verification Banner */}
            {(selectedOrder.receiptUrl ||
              selectedOrder.paymentReference ||
              selectedOrder.paymentStatus === 'Pending Verification') && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <Receipt className="w-4 h-4" />
                    <span>Transfer / Receipt Proof</span>
                  </span>
                  <span className="text-xs font-mono-tabular font-semibold text-slate-800">
                    {selectedOrder.paymentReference || 'No ref code'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedOrder.receiptUrl && isSafeHttpUrl(selectedOrder.receiptUrl) && (
                    <button
                      type="button"
                      onClick={() => setReceiptModalOrder(selectedOrder)}
                      className="rounded-md bg-white border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      View Receipt Slip
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleVerifyPayment(selectedOrder, 'verify')}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verify &amp; Mark Paid</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleVerifyPayment(selectedOrder, 'reject')}
                    className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Items
              </h4>
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {selectedOrder.items.map((item, idx) => (
                  <li key={idx} className="px-4 py-2.5 flex justify-between text-sm">
                    <div>
                      <p className="font-medium text-slate-900">
                        {item.productName} ({item.sizeLabel})
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        {item.quantity} × {formatTtd(item.unitPrice)}
                        {item.sku ? ` · ${item.sku}` : ''}
                      </p>
                    </div>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {formatTtd(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <form onSubmit={handleSaveOrder} className="space-y-4 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Order Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Status
                  </label>
                  <select
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {PAYMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Method
                  </label>
                  <input
                    type="text"
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Delivery Fee (TTD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editDeliveryFee}
                    onChange={(e) => setEditDeliveryFee(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Internal Notes
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Private owner notes..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-between pt-2 text-sm font-bold text-slate-900">
                <span>Updated Order Total</span>
                <span className="font-mono-tabular">
                  {formatTtd(
                    Math.max(
                      0,
                      selectedOrder.subtotal - selectedOrder.discountAmount + (Number(editDeliveryFee) || 0)
                    )
                  )}
                </span>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#06451E] py-3 text-sm font-semibold text-white hover:bg-[#173B20]"
              >
                {saving ? 'Saving...' : 'Save Order Changes'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bank Transfer Receipt Modal */}
      {receiptModalOrder && receiptModalOrder.receiptUrl && isSafeHttpUrl(receiptModalOrder.receiptUrl) && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 print:hidden">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Bank Transfer Slip · {receiptModalOrder.orderRef}
              </h3>
              <button type="button" onClick={() => setReceiptModalOrder(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 max-h-[60vh] overflow-auto">
              <img
                src={receiptModalOrder.receiptUrl}
                alt={`Payment receipt for ${receiptModalOrder.orderRef}`}
                className="w-full h-auto rounded-lg object-contain"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleVerifyPayment(receiptModalOrder, 'reject')}
                className="rounded-lg border border-red-300 px-4 py-2 text-xs font-semibold text-red-700"
              >
                Reject Slip
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleVerifyPayment(receiptModalOrder, 'verify')}
                className="rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
              >
                Verify &amp; Mark Paid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Kitchen Slip Modal */}
      {kitchenSlipOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 space-y-4 shadow-2xl print:shadow-none print:rounded-none">
            <div className="flex items-center justify-between print:hidden">
              <span className="text-xs font-semibold uppercase text-slate-500">
                Kitchen Ticket Preview
              </span>
              <button type="button" onClick={() => setKitchenSlipOrder(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="font-mono text-xs text-slate-900 space-y-3 border border-dashed border-slate-300 p-4 print:border-none">
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <p className="font-bold text-sm">AUNTIE&apos;S SECRET</p>
                <p>KITCHEN PREP SLIP</p>
                <p className="font-bold mt-1">{kitchenSlipOrder.orderRef}</p>
              </div>
              <div>
                <p><strong>Customer:</strong> {kitchenSlipOrder.customerName}</p>
                <p><strong>Phone:</strong> {kitchenSlipOrder.customerPhone}</p>
                <p className="capitalize">
                  <strong>Type:</strong> {kitchenSlipOrder.deliveryMethod}
                  {kitchenSlipOrder.deliveryArea ? ` (${kitchenSlipOrder.deliveryArea})` : ''}
                </p>
                {kitchenSlipOrder.deliveryAddress && (
                  <p><strong>Address:</strong> {kitchenSlipOrder.deliveryAddress}</p>
                )}
              </div>
              <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1">
                {kitchenSlipOrder.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span>
                      {it.quantity}× {it.productName} ({it.sizeLabel})
                    </span>
                    <span>{formatTtd(it.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-bold text-sm">
                <span>TOTAL ({kitchenSlipOrder.paymentStatus})</span>
                <span>{formatTtd(kitchenSlipOrder.total)}</span>
              </div>
              {kitchenSlipOrder.specialInstructions && (
                <p className="pt-1 border-t border-dashed border-slate-300">
                  <strong>Note:</strong> {kitchenSlipOrder.specialInstructions}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setKitchenSlipOrder(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Ticket</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Order Creation Modal */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateManualOrder}
            className="w-full max-w-xl rounded-2xl bg-white p-6 space-y-4 shadow-xl my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">New Manual Order (Phone / Walk-in)</h3>
              <button type="button" onClick={() => setManualOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone *</label>
                <input
                  type="tel"
                  required
                  minLength={5}
                  value={mPhone}
                  onChange={(e) => setMPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Add Products Row */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-700">Add Order Items</p>
              <div className="grid grid-cols-12 gap-2">
                <select
                  value={mProductId}
                  onChange={(e) => {
                    const p = products.find((item) => item.id === e.target.value);
                    setMProductId(e.target.value);
                    setMSizeLabel(p?.sizes?.[0]?.label || 'Standard');
                  }}
                  className="col-span-5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={mSizeLabel}
                  onChange={(e) => setMSizeLabel(e.target.value)}
                  placeholder="Size"
                  className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min="1"
                  value={mQty}
                  onChange={(e) => setMQty(Number(e.target.value))}
                  className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={handleAddManualItem}
                  className="col-span-2 rounded-lg bg-[#06451E] text-white text-xs font-semibold"
                >
                  Add
                </button>
              </div>
              {mItems.length > 0 && (
                <ul className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200 mt-2">
                  {mItems.map((it, i) => (
                    <li key={i} className="px-3 py-1.5 flex items-center justify-between text-xs">
                      <span>
                        {it.quantity}× {it.productName} ({it.sizeLabel})
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular font-semibold">{formatTtd(it.lineTotal)}</span>
                        <button
                          type="button"
                          onClick={() => setMItems((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-red-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fulfillment</label>
                <select
                  value={mDeliveryMethod}
                  onChange={(e) => setMDeliveryMethod(e.target.value as DeliveryMethod)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="pickup">Pickup</option>
                  <option value="delivery">Delivery</option>
                </select>
              </div>
              {mDeliveryMethod === 'delivery' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Zone</label>
                  <select
                    value={mDeliveryArea}
                    onChange={(e) => setMDeliveryArea(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {activeZones.map((z) => (
                      <option key={z.id} value={z.name}>
                        {z.name} ({formatTtd(z.feeTtd)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {mDeliveryMethod === 'delivery' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Delivery Address</label>
                <input
                  type="text"
                  value={mAddress}
                  onChange={(e) => setMAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                <select
                  value={mStatus}
                  onChange={(e) => setMStatus(e.target.value as OrderStatus)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payment</label>
                <select
                  value={mPaymentStatus}
                  onChange={(e) => setMPaymentStatus(e.target.value as PaymentStatus)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {PAYMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Method</label>
                <input
                  type="text"
                  value={mPaymentMethod}
                  onChange={(e) => setMPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Internal Note</label>
              <input
                type="text"
                value={mNotes}
                onChange={(e) => setMNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || mItems.length === 0}
                className="rounded-lg bg-[#06451E] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create Manual Order'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
