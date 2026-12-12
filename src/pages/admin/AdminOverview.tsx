import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Download } from 'lucide-react';
import { formatTtd, getBatchExpiryStatus, toDateFromTimestamp } from '../../lib/validation';
import type { Order, Product, ProductionBatch } from '../../types';

interface AdminOverviewProps {
  orders: Order[];
  products: Product[];
  batches: ProductionBatch[];
  onNavigateTab: (tab: string) => void;
}

type DatePreset = 'all' | '7d' | '30d' | 'month' | 'year';

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  orders,
  products,
  batches,
  onNavigateTab,
}) => {
  const [datePreset, setDatePreset] = useState<DatePreset>('all');

  const filteredOrders = useMemo(() => {
    const now = new Date();
    return orders.filter((order) => {
      if (datePreset === 'all') return true;
      const d = toDateFromTimestamp(order.createdAt);
      if (!d) return false;
      if (datePreset === '7d') {
        return now.getTime() - d.getTime() <= 7 * 86400000;
      }
      if (datePreset === '30d') {
        return now.getTime() - d.getTime() <= 30 * 86400000;
      }
      if (datePreset === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      if (datePreset === 'year') {
        return d.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }, [orders, datePreset]);

  const metrics = useMemo(() => {
    const recordedStatuses = new Set([
      'Confirmed',
      'Preparing',
      'Ready for Pickup',
      'Out for Delivery',
      'Completed',
    ]);
    const pendingStatuses = new Set(['New', 'Pending Confirmation']);
    const readyStatuses = new Set(['Ready for Pickup', 'Out for Delivery']);

    let recordedSales = 0;
    let todaySales = 0;
    let pendingValue = 0;
    let newCount = 0;
    let pendingCount = 0;
    let preparingCount = 0;
    let readyCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    let recordedCount = 0;

    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    let monthlySales = 0;

    const productMap = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const o of filteredOrders) {
      if (o.status === 'New') newCount++;
      if (o.status === 'Pending Confirmation') pendingCount++;
      if (o.status === 'Preparing' || o.status === 'Confirmed') preparingCount++;
      if (readyStatuses.has(o.status)) readyCount++;
      if (o.status === 'Completed') completedCount++;
      if (o.status === 'Cancelled') cancelledCount++;

      if (recordedStatuses.has(o.status)) {
        recordedSales += o.total;
        recordedCount++;
        const d = toDateFromTimestamp(o.createdAt);
        if (d) {
          if (d.toISOString().slice(0, 10) === todayIso) {
            todaySales += o.total;
          }
          if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) {
            monthlySales += o.total;
          }
        }
        for (const item of o.items) {
          const prev = productMap.get(item.productId) || {
            name: item.productName,
            qty: 0,
            revenue: 0,
          };
          prev.qty += item.quantity;
          prev.revenue += item.lineTotal;
          productMap.set(item.productId, prev);
        }
      } else if (pendingStatuses.has(o.status)) {
        pendingValue += o.total;
      }
    }

    const avgOrderValue = recordedCount > 0 ? recordedSales / recordedCount : 0;
    const bestSellers = Array.from(productMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    return {
      totalOrders: filteredOrders.length,
      newCount,
      pendingCount,
      preparingCount,
      readyCount,
      completedCount,
      cancelledCount,
      recordedSales,
      todaySales,
      pendingValue,
      monthlySales,
      avgOrderValue,
      bestSellers,
    };
  }, [filteredOrders]);

  const chartData = useMemo(() => {
    const byDate = new Map<string, { date: string; sales: number; orders: number }>();
    const recordedStatuses = new Set([
      'Confirmed',
      'Preparing',
      'Ready for Pickup',
      'Out for Delivery',
      'Completed',
    ]);
    for (const o of filteredOrders) {
      if (!recordedStatuses.has(o.status)) continue;
      const d = toDateFromTimestamp(o.createdAt);
      const label = d
        ? d.toLocaleDateString('en-TT', { month: 'short', day: 'numeric' })
        : 'Recent';
      const entry = byDate.get(label) || { date: label, sales: 0, orders: 0 };
      entry.sales += o.total;
      entry.orders += 1;
      byDate.set(label, entry);
    }
    return Array.from(byDate.values()).slice(-14);
  }, [filteredOrders]);

  const lowStockProducts = useMemo(
    () =>
      products.filter(
        (p) => p.trackStock && p.stockQuantity <= p.lowStockThreshold
      ),
    [products]
  );

  const expiringBatches = useMemo(
    () =>
      batches.filter((b) => {
        if (b.status !== 'active' || !b.expiresAt) return false;
        const st = getBatchExpiryStatus(b.expiresAt);
        return st === 'expired' || st === 'expiring_soon';
      }),
    [batches]
  );

  const handleExportCsv = () => {
    const headers = [
      'OrderRef',
      'Date',
      'CustomerName',
      'Phone',
      'DeliveryMethod',
      'DeliveryZone',
      'Status',
      'PaymentStatus',
      'SubtotalTTD',
      'DiscountTTD',
      'DeliveryFeeTTD',
      'TotalTTD',
    ];
    const rows = filteredOrders.map((o) => {
      const d = toDateFromTimestamp(o.createdAt);
      return [
        o.orderRef,
        d ? d.toISOString() : '',
        `"${(o.customerName || '').replace(/"/g, '""')}"`,
        `"${(o.customerPhone || '').replace(/"/g, '""')}"`,
        o.deliveryMethod,
        `"${(o.deliveryArea || '').replace(/"/g, '""')}"`,
        o.status,
        o.paymentStatus,
        o.subtotal.toFixed(2),
        o.discountAmount.toFixed(2),
        o.deliveryFee.toFixed(2),
        o.total.toFixed(2),
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aunties-secret-sales-${datePreset}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#06451E]">Kitchen Command Center</h2>
          <p className="text-sm text-[#173B20]/75">
            Real-time TTD revenue, active fulfillment queues, perishable batch alerts, and sales velocity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {(
              [
                ['all', 'All Time'],
                ['7d', '7 Days'],
                ['30d', '30 Days'],
                ['month', 'This Month'],
                ['year', 'YTD'],
              ] as [DatePreset, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDatePreset(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  datePreset === key
                    ? 'bg-[#06451E] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white border border-[#06451E]/15 p-5">
          <p className="text-xs font-medium text-slate-500">Recorded Revenue (TTD)</p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-[#06451E]">
            {formatTtd(metrics.recordedSales)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono-tabular">
            Today: {formatTtd(metrics.todaySales)} · Month: {formatTtd(metrics.monthlySales)}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-[#06451E]/15 p-5">
          <p className="text-xs font-medium text-slate-500">Active Pending Orders</p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-[#8A5A00]">
            {metrics.newCount + metrics.pendingCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono-tabular">
            Value: {formatTtd(metrics.pendingValue)} · Avg: {formatTtd(metrics.avgOrderValue)}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-[#06451E]/15 p-5">
          <p className="text-xs font-medium text-slate-500">Ready for Pickup / Delivery</p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900">
            {metrics.readyCount}
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="mt-1 text-xs font-semibold text-[#06451E] hover:underline"
          >
            Open fulfillment queue
          </button>
        </div>

        <div className="rounded-xl bg-white border border-[#06451E]/15 p-5">
          <p className="text-xs font-medium text-slate-500">Stock &amp; Batch Alerts</p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-red-700">
            {lowStockProducts.length + expiringBatches.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="mt-1 text-xs font-semibold text-[#06451E] hover:underline"
          >
            {lowStockProducts.length} low stock · {expiringBatches.length} batch alerts
          </button>
        </div>
      </div>

      {/* Order Status Breakdown Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Orders', value: metrics.totalOrders },
          { label: 'New / Pending', value: metrics.newCount + metrics.pendingCount },
          { label: 'Confirmed / Prep', value: metrics.preparingCount },
          { label: 'Ready / Out', value: metrics.readyCount },
          { label: 'Completed', value: metrics.completedCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between"
          >
            <span className="text-xs font-medium text-slate-600">{stat.label}</span>
            <span className="text-sm font-bold font-mono-tabular text-slate-900">
              {stat.value}
            </span>
          </div>
        ))}
      </div>

      {/* Sales Chart & Best Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-4">
            Recorded Sales Performance (TTD)
          </h3>
          {chartData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatTtd(Number(val)), 'Sales']}
                  />
                  <Bar dataKey="sales" fill="#06451E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              No confirmed or completed orders in this timeframe yet.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-4">
            Best-Selling Products
          </h3>
          {metrics.bestSellers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="pb-2 text-left font-medium">Product</th>
                    <th className="pb-2 text-right font-medium">Qty</th>
                    <th className="pb-2 text-right font-medium">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.bestSellers.map((item) => (
                    <tr key={item.name}>
                      <td className="py-2.5 text-slate-800 font-medium truncate max-w-[160px]">
                        {item.name}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-slate-600">
                        {item.qty}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                        {formatTtd(item.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-12 text-center">
              Product sales rankings appear once orders are confirmed.
            </p>
          )}
        </div>
      </div>

      {/* Low Stock & Perishable Batch Expiry Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Low-Stock &amp; Out-of-Stock Products
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-semibold text-[#06451E] hover:underline"
            >
              Manage Stock
            </button>
          </div>
          {lowStockProducts.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="pb-2 text-left font-medium">Product</th>
                    <th className="pb-2 text-right font-medium">Stock</th>
                    <th className="pb-2 text-right font-medium">Alert At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 font-medium text-slate-900">{p.name}</td>
                      <td className="py-2.5 text-right font-mono-tabular font-semibold text-red-700">
                        {p.stockQuantity}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-slate-500">
                        {p.lowStockThreshold}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">All tracked products are above low-stock thresholds.</p>
          )}
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#8A5A00]" aria-hidden="true" />
              <span>Expiring &amp; Cold-Chain Batches</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-semibold text-[#06451E] hover:underline"
            >
              View Batches
            </button>
          </div>
          {expiringBatches.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="pb-2 text-left font-medium">Batch</th>
                    <th className="pb-2 text-left font-medium">Product</th>
                    <th className="pb-2 text-right font-medium">Expires</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expiringBatches.map((b) => {
                    const st = getBatchExpiryStatus(b.expiresAt);
                    return (
                      <tr key={b.id}>
                        <td className="py-2.5 font-mono-tabular text-xs font-semibold text-[#06451E]">
                          {b.batchCode}
                        </td>
                        <td className="py-2.5 text-slate-800">{b.productName}</td>
                        <td
                          className={`py-2.5 text-right font-mono-tabular text-xs font-semibold ${
                            st === 'expired' ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {b.expiresAt} ({st === 'expired' ? 'Expired' : 'Soon'})
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No active batches are expired or expiring within 7 days.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
