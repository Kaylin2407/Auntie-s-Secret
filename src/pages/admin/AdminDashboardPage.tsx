import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import {
  BarChart3,
  BookOpen,
  Boxes,
  ExternalLink,
  FileText,
  LogOut,
  Menu,
  Package,
  Plus,
  ShoppingCart,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { BRAND_IMAGES } from '../../lib/defaults';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  ContactMessage,
  CustomerRecord,
  InventoryMovement,
  Order,
  PaymentRecord,
  ProductionBatch,
} from '../../types';
import { AdminContent } from './AdminContent';
import { AdminInventory } from './AdminInventory';
import { AdminOrders } from './AdminOrders';
import { AdminOverview } from './AdminOverview';
import { AdminProducts } from './AdminProducts';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'recipes'
  | 'promotions'
  | 'customers'
  | 'content';

const SIDEBAR_ITEMS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Command Center', icon: BarChart3 },
  { id: 'orders', label: 'Order Queue', icon: ShoppingCart },
  { id: 'products', label: 'Menu & Catalog', icon: Package },
  { id: 'inventory', label: 'Inventory & Batches', icon: Boxes },
  { id: 'recipes', label: 'Recipes', icon: BookOpen },
  { id: 'promotions', label: 'Promotions', icon: Tag },
  { id: 'customers', label: 'Customers & Inquiries', icon: Users },
  { id: 'content', label: 'Zones & Settings', icon: FileText },
];

export const AdminDashboardPage: React.FC = () => {
  const { authReady, user, isAdmin, signingIn, authError, signInWithGoogle, signOutUser, products } = useStore();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);

  const [quickOrderSignal, setQuickOrderSignal] = useState(0);
  const [quickProductSignal, setQuickProductSignal] = useState(0);
  const [quickBatchSignal, setQuickBatchSignal] = useState(0);

  const loadAdminCollections = useCallback(async () => {
    if (!authReady || !user || !isAdmin) return;
    setLoadingAdmin(true);
    try {
      const [ordSnap, movSnap, batSnap, paySnap, custSnap, msgSnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), limit(200))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'orders')
        ),
        getDocs(query(collection(db, 'inventoryMovements'), limit(150))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'inventoryMovements')
        ),
        getDocs(query(collection(db, 'productionBatches'), limit(150))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'productionBatches')
        ),
        getDocs(query(collection(db, 'paymentRecords'), limit(150))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'paymentRecords')
        ),
        getDocs(query(collection(db, 'customers'), limit(200))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'customers')
        ),
        getDocs(query(collection(db, 'contactMessages'), limit(100))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'contactMessages')
        ),
      ]);

      setOrders(ordSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Order)));
      setMovements(movSnap.docs.map((d) => ({ id: d.id, ...d.data() } as InventoryMovement)));
      setBatches(batSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ProductionBatch)));
      setPaymentRecords(paySnap.docs.map((d) => ({ id: d.id, ...d.data() } as PaymentRecord)));
      setCustomers(custSnap.docs.map((d) => ({ id: d.id, ...d.data() } as CustomerRecord)));
      setMessages(msgSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ContactMessage)));
    } finally {
      setLoadingAdmin(false);
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    void loadAdminCollections();
  }, [loadAdminCollections]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FFF5D6] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-[#173B20]">Checking authentication...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#FFF5D6] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-[#06451E]/15 p-8 text-center shadow-sm space-y-5">
          <img
            src={BRAND_IMAGES.officialLogo}
            alt="Auntie's Secret Official Logo"
            className="mx-auto w-24 h-24 object-contain"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-[#06451E]">
              Owner Administration
            </h1>
            <p className="mt-2 text-sm text-[#173B20]/80 leading-relaxed">
              Sign in with your authorized Google administrator account to manage Auntie&apos;s Secret products, kitchen batches, orders, and storefront content.
            </p>
          </div>
          {authError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 text-left">
              {authError}
            </div>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="w-full rounded-lg bg-[#06451E] py-3 text-sm font-semibold text-white hover:bg-[#173B20] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
          </button>
          <Link to="/" className="block text-xs font-semibold text-[#06451E] hover:text-[#8A5A00]">
            Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#FFF5D6] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-[#06451E]/15 p-8 text-center shadow-sm space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#06451E]">
            Administrator Access Required
          </h1>
          <p className="text-sm text-[#173B20]/80">
            Signed in as <strong>{user.email}</strong>, which does not currently have owner administration permissions.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={signOutUser}
              className="rounded-lg border border-[#06451E]/25 px-4 py-2 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6]"
            >
              Sign Out
            </button>
            <Link
              to="/"
              className="rounded-lg bg-[#06451E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B20]"
            >
              Go to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF5D6] text-[#173B20] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 flex-col bg-[#06451E] text-[#FFF5D6] border-r border-[#F5B916]/30 shrink-0 print:hidden">
        <div className="p-5 border-b border-white/15 flex items-center gap-3">
          <img
            src={BRAND_IMAGES.officialLogo}
            alt="Auntie's Secret Official Logo"
            className="w-11 h-11 object-contain rounded-full bg-[#FFFDF7] p-0.5 shrink-0"
          />
          <div>
            <p className="font-display text-lg font-bold text-white leading-tight">
              Auntie&apos;s Secret
            </p>
            <p className="text-xs text-[#F5B916] font-medium mt-0.5">Owner Dashboard</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#F5B916] text-[#06451E] font-semibold'
                    : 'text-[#FFF5D6]/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#06451E]' : 'text-[#F5B916]/85'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/15 space-y-2">
          <p className="text-xs text-[#FFF5D6]/75 truncate">{user.email}</p>
          <button
            type="button"
            onClick={signOutUser}
            className="w-full inline-flex items-center gap-2 rounded-lg border border-white/25 px-3 py-2 text-xs font-semibold text-[#FFF5D6] hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 text-[#F5B916]" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-[#06451E]/15 px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open dashboard menu"
              className="lg:hidden p-2 rounded-lg text-[#06451E] hover:bg-[#FFF5D6]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-semibold text-[#06451E]">
              Admin / {SIDEBAR_ITEMS.find((i) => i.id === activeTab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                setQuickOrderSignal((s) => s + 1);
              }}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-[#06451E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173B20] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#F5B916]" />
              <span>Manual Order</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('products');
                setQuickProductSignal((s) => s + 1);
              }}
              className="hidden md:inline-flex items-center gap-1 rounded-lg border border-[#06451E]/25 px-3 py-1.5 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#8A5A00]" />
              <span>Add Product</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('inventory');
                setQuickBatchSignal((s) => s + 1);
              }}
              className="hidden md:inline-flex items-center gap-1 rounded-lg border border-[#06451E]/25 px-3 py-1.5 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#8A5A00]" />
              <span>Log Batch</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#06451E]/25 px-3 py-1.5 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6] whitespace-nowrap"
            >
              <span>View Storefront</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loadingAdmin && orders.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#173B20]/75">
              Loading dashboard records...
            </div>
          ) : activeTab === 'overview' ? (
            <AdminOverview
              orders={orders}
              products={products}
              batches={batches}
              onNavigateTab={(t) => setActiveTab(t as AdminTab)}
            />
          ) : activeTab === 'products' ? (
            <AdminProducts quickOpenSignal={quickProductSignal} />
          ) : activeTab === 'orders' ? (
            <AdminOrders
              orders={orders}
              paymentRecords={paymentRecords}
              onRefreshOrders={loadAdminCollections}
              quickOpenOrderSignal={quickOrderSignal}
            />
          ) : activeTab === 'inventory' ? (
            <AdminInventory
              movements={movements}
              batches={batches}
              onRefreshMovements={loadAdminCollections}
              quickOpenBatchSignal={quickBatchSignal}
            />
          ) : (
            <AdminContent
              section={activeTab}
              customers={customers}
              messages={messages}
              onRefreshAdminExtras={loadAdminCollections}
            />
          )}
        </main>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-[#06451E] text-[#FFF5D6] h-full flex flex-col p-4 space-y-2">
            <div className="flex items-center justify-between pb-3 border-b border-white/15">
              <span className="font-display text-lg font-bold text-white">
                Owner Dashboard
              </span>
              <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close dashboard menu">
                <X className="w-5 h-5 text-[#FFF5D6]" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 pt-2">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-[#F5B916] text-[#06451E] font-semibold' : 'text-[#FFF5D6]/90 hover:bg-white/10'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#06451E]' : 'text-[#F5B916]'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={signOutUser}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 py-2.5 text-xs font-semibold text-[#FFF5D6] hover:bg-white/10"
            >
              <LogOut className="w-3.5 h-3.5 text-[#F5B916]" />
              <span>Sign Out</span>
            </button>
          </aside>
        </div>
      )}
    </div>
  );
};
