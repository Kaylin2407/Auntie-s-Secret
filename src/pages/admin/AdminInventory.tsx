import React, { useEffect, useState } from 'react';
import { doc, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ArrowDownUp, FlaskConical, Plus, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  formatFirestoreTimestamp,
  generateBatchCode,
  generateDocId,
  getBatchExpiryStatus,
} from '../../lib/validation';
import type { InventoryMovement, Product, ProductionBatch } from '../../types';

interface AdminInventoryProps {
  movements: InventoryMovement[];
  batches: ProductionBatch[];
  onRefreshMovements: () => Promise<void>;
  quickOpenBatchSignal?: number;
}

export const AdminInventory: React.FC<AdminInventoryProps> = ({
  movements,
  batches,
  onRefreshMovements,
  quickOpenBatchSignal = 0,
}) => {
  const { products, user, refreshStoreData } = useStore();
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [movementType, setMovementType] = useState<'stock_in' | 'stock_out' | 'adjustment'>('stock_in');
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  // Batch Logging Modal state
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchProductId, setBatchProductId] = useState('');
  const [batchSizeLabel, setBatchSizeLabel] = useState('Standard');
  const [batchCodeInput, setBatchCodeInput] = useState('');
  const [batchQtyProduced, setBatchQtyProduced] = useState(12);
  const [batchMfgDate, setBatchMfgDate] = useState(new Date().toISOString().slice(0, 10));
  const [batchExpDate, setBatchExpDate] = useState('');
  const [batchNotes, setBatchNotes] = useState('');
  const [batchError, setBatchError] = useState<string | null>(null);

  const openLogBatchModal = () => {
    const first = products[0];
    setBatchProductId(first?.id || '');
    setBatchSizeLabel(first?.sizes?.[0]?.label || 'Standard');
    setBatchCodeInput(first ? generateBatchCode(first.name, batches.length) : '');
    setBatchQtyProduced(12);
    setBatchMfgDate(new Date().toISOString().slice(0, 10));
    setBatchExpDate('');
    setBatchNotes('');
    setBatchError(null);
    setBatchModalOpen(true);
  };

  useEffect(() => {
    if (quickOpenBatchSignal > 0) {
      openLogBatchModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickOpenBatchSignal]);

  const handleApplyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || !user) return;
    setSaving(true);
    try {
      const qty = Math.max(0, Number(quantity) || 0);
      await runTransaction(db, async (tx) => {
        const prodRef = doc(db, 'products', adjustTarget.id);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists()) throw new Error('Product not found');
        const live = prodSnap.data() as Product;
        const prevStock = Number(live.stockQuantity || 0);
        let nextStock = prevStock;
        let delta = 0;

        if (movementType === 'stock_in') {
          nextStock = prevStock + qty;
          delta = qty;
        } else if (movementType === 'stock_out') {
          nextStock = Math.max(0, prevStock - qty);
          delta = nextStock - prevStock;
        } else {
          nextStock = qty;
          delta = nextStock - prevStock;
        }

        tx.update(prodRef, {
          stockQuantity: nextStock,
          updatedAt: serverTimestamp(),
        });

        const movId = generateDocId('mov');
        tx.set(doc(db, 'inventoryMovements', movId), {
          productId: adjustTarget.id,
          productName: live.name,
          sizeLabel: 'All / Base',
          movementType,
          quantityDelta: delta,
          previousStock: prevStock,
          newStock: nextStock,
          reason: reason.slice(0, 400) || `Manual ${movementType.replace('_', ' ')}`,
          orderRef: '',
          performedByUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `products/${adjustTarget.id}`)
      );

      setAdjustTarget(null);
      setQuantity(1);
      setReason('');
      await Promise.all([refreshStoreData(), onRefreshMovements()]);
    } finally {
      setSaving(false);
    }
  };

  const handleLogProductionBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !batchProductId) return;
    setSaving(true);
    setBatchError(null);
    try {
      const qty = Math.max(1, Math.round(Number(batchQtyProduced) || 0));
      const cleanCode = batchCodeInput.trim().replace(/[^a-zA-Z0-9\-]/g, '');
      if (cleanCode.length < 4) {
        setBatchError('Batch code must be at least 4 characters (letters, numbers, hyphens).');
        setSaving(false);
        return;
      }

      await runTransaction(db, async (tx) => {
        const prodRef = doc(db, 'products', batchProductId);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists()) throw new Error('Selected product no longer exists.');
        const live = prodSnap.data() as Product;
        const prevStock = Number(live.stockQuantity || 0);
        const nextStock = prevStock + qty;

        const updatedSizes = (live.sizes || []).map((sz) =>
          sz.label === batchSizeLabel
            ? { ...sz, stock: Number(sz.stock || 0) + qty }
            : sz
        );

        const batchId = generateDocId('bat');
        tx.set(doc(db, 'productionBatches', batchId), {
          batchCode: cleanCode,
          productId: batchProductId,
          productName: live.name,
          sizeLabel: batchSizeLabel || 'Standard',
          quantityProduced: qty,
          quantityRemaining: qty,
          manufacturedAt: batchMfgDate,
          expiresAt: batchExpDate,
          status: 'active',
          notes: batchNotes.slice(0, 600),
          performedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(prodRef, {
          stockQuantity: nextStock,
          sizes: updatedSizes,
          updatedAt: serverTimestamp(),
        });

        const movId = generateDocId('mov');
        tx.set(doc(db, 'inventoryMovements', movId), {
          productId: batchProductId,
          productName: live.name,
          sizeLabel: batchSizeLabel || 'Standard',
          movementType: 'batch_production',
          quantityDelta: qty,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `Kitchen batch ${cleanCode} logged`,
          orderRef: '',
          batchCode: cleanCode,
          performedByUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, 'productionBatches')
      );

      setBatchModalOpen(false);
      await Promise.all([refreshStoreData(), onRefreshMovements()]);
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'Unable to log batch.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTracking = async (p: Product) => {
    await updateDoc(doc(db, 'products', p.id), {
      trackStock: !p.trackStock,
      updatedAt: serverTimestamp(),
    }).catch((err) =>
      handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`)
    );
    await refreshStoreData();
  };

  const selectedBatchProduct = products.find((p) => p.id === batchProductId);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#06451E]">Inventory &amp; Production Batches</h2>
          <p className="text-sm text-[#173B20]/75">
            Log small-batch kitchen production runs, monitor cold-chain expiry dates, and audit stock levels.
          </p>
        </div>
        <button
          type="button"
          onClick={openLogBatchModal}
          disabled={products.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#06451E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#173B20] disabled:opacity-50"
        >
          <Plus className="w-4 h-4 text-[#F5B916]" />
          <span>Log Kitchen Batch</span>
        </button>
      </div>

      {/* Production Batches Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[#8A5A00]" aria-hidden="true" />
            <span>Kitchen Production Batches</span>
          </h3>
          <span className="text-xs font-mono-tabular text-slate-500">{batches.length} logged</span>
        </div>
        {batches.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No production batches logged yet. Click &ldquo;Log Kitchen Batch&rdquo; to track batch codes and expiry dates.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Batch Code</th>
                  <th className="py-3 px-4 text-left font-medium">Product / Size</th>
                  <th className="py-3 px-4 text-right font-medium">Produced</th>
                  <th className="py-3 px-4 text-left font-medium">Mfg Date</th>
                  <th className="py-3 px-4 text-left font-medium">Best Before</th>
                  <th className="py-3 px-4 text-left font-medium">Freshness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => {
                  const expStatus = getBatchExpiryStatus(b.expiresAt);
                  return (
                    <tr key={b.id}>
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-[#06451E]">
                        {b.batchCode}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{b.productName}</p>
                        <p className="text-xs text-slate-500">{b.sizeLabel || 'Standard'}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-800">
                        {b.quantityProduced} units
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                        {b.manufacturedAt || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                        {b.expiresAt || 'Shelf-stable'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        {expStatus === 'expired' ? (
                          <span className="text-red-700">Expired</span>
                        ) : expStatus === 'expiring_soon' ? (
                          <span className="text-amber-700">Expiring Soon</span>
                        ) : expStatus === 'fresh' ? (
                          <span className="text-emerald-700">Fresh</span>
                        ) : (
                          <span className="text-slate-500 capitalize">{b.status}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Product Stock Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Current Stock Levels</h3>
        </div>
        {products.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No products found. Add products first to manage stock.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Product</th>
                  <th className="py-3 px-4 text-left font-medium">Tracking</th>
                  <th className="py-3 px-4 text-right font-medium">Stock Qty</th>
                  <th className="py-3 px-4 text-left font-medium">Indicator</th>
                  <th className="py-3 px-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const isOut = p.trackStock && p.stockQuantity <= 0;
                  const isLow = p.trackStock && p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold;
                  return (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleTracking(p)}
                          className="text-xs font-semibold text-[#06451E] hover:underline"
                        >
                          {p.trackStock ? 'Enabled' : 'Disabled'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                        {p.trackStock ? p.stockQuantity : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        {!p.trackStock ? (
                          <span className="text-slate-500">Untracked</span>
                        ) : isOut ? (
                          <span className="text-red-700">Out of Stock</span>
                        ) : isLow ? (
                          <span className="text-amber-700">Low Stock</span>
                        ) : (
                          <span className="text-emerald-700">Healthy</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setAdjustTarget(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <ArrowDownUp className="w-3.5 h-3.5" />
                          <span>Adjust</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Movement History */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Inventory Movement History</h3>
        </div>
        {movements.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No stock adjustments or order deductions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">Product</th>
                  <th className="py-3 px-4 text-left font-medium">Type</th>
                  <th className="py-3 px-4 text-right font-medium">Change</th>
                  <th className="py-3 px-4 text-right font-medium">New Stock</th>
                  <th className="py-3 px-4 text-left font-medium">Reason</th>
                  <th className="py-3 px-4 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{m.productName}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 capitalize">
                      {m.movementType.replace('_', ' ')}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-tabular font-semibold ${
                        m.quantityDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-900">
                      {m.newStock}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{m.reason}</td>
                    <td className="py-2.5 px-4 text-right text-xs text-slate-500">
                      {formatFirestoreTimestamp(m.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log Production Batch Modal */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleLogProductionBatch}
            className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Log Kitchen Production Batch</h3>
              <button type="button" onClick={() => setBatchModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {batchError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                {batchError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Product *</label>
              <select
                required
                value={batchProductId}
                onChange={(e) => {
                  const p = products.find((item) => item.id === e.target.value);
                  setBatchProductId(e.target.value);
                  setBatchSizeLabel(p?.sizes?.[0]?.label || 'Standard');
                  if (p) {
                    setBatchCodeInput(generateBatchCode(p.name, batches.length));
                  }
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Size / Variant</label>
                {selectedBatchProduct && selectedBatchProduct.sizes.length > 0 ? (
                  <select
                    value={batchSizeLabel}
                    onChange={(e) => setBatchSizeLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {selectedBatchProduct.sizes.map((s) => (
                      <option key={s.label} value={s.label}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={batchSizeLabel}
                    onChange={(e) => setBatchSizeLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Quantity Produced *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={batchQtyProduced}
                  onChange={(e) => setBatchQtyProduced(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Batch Code *</label>
              <input
                type="text"
                required
                value={batchCodeInput}
                onChange={(e) => setBatchCodeInput(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Manufacture Date *
                </label>
                <input
                  type="date"
                  required
                  value={batchMfgDate}
                  onChange={(e) => setBatchMfgDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Best-Before Date
                </label>
                <input
                  type="date"
                  value={batchExpDate}
                  onChange={(e) => setBatchExpDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Batch Notes</label>
              <input
                type="text"
                value={batchNotes}
                onChange={(e) => setBatchNotes(e.target.value)}
                placeholder="e.g. Fresh shadow beni harvest, bottled chilled"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
              >
                {saving ? 'Logging Batch...' : 'Save Batch & Add Stock'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleApplyAdjustment}
            className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Adjust Stock: {adjustTarget.name}
              </h3>
              <button type="button" onClick={() => setAdjustTarget(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-500 font-mono-tabular">
              Current Stock: {adjustTarget.stockQuantity}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Movement Type
              </label>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as typeof movementType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="stock_in">Stock In (Add Units)</option>
                <option value="stock_out">Stock Out (Remove Units)</option>
                <option value="adjustment">Set Exact Count</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {movementType === 'adjustment' ? 'New Exact Stock Count' : 'Quantity'}
              </label>
              <input
                type="number"
                min="0"
                required
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Reason / Batch Note
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Weekend kitchen batch bottled"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white"
              >
                {saving ? 'Recording...' : 'Save Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
