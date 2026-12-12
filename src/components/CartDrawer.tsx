import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatTtd, roundMoney } from '../lib/validation';
import { FallbackImage } from './FallbackImage';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    products,
    isCartOpen,
    setIsCartOpen,
    removeFromCart,
    updateCartQuantity,
    cartSubtotal,
    cartDiscount,
    appliedPromoCode,
    setAppliedPromoCode,
    appliedPromotion,
  } = useStore();

  const [promoInput, setPromoInput] = useState(appliedPromoCode);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);

  if (!isCartOpen) return null;

  const hasUnavailableItems = cart.some((item) => {
    const prod = products.find((p) => p.id === item.productId);
    return prod && (!prod.isAvailable || !prod.isPublished);
  });

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promoInput.trim();
    setAppliedPromoCode(cleaned);
    if (!cleaned) {
      setPromoFeedback(null);
      return;
    }
    setPromoFeedback('Checking code against active campaigns...');
  };

  const estimatedTotal = roundMoney(Math.max(0, cartSubtotal - cartDiscount));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={() => setIsCartOpen(false)}
        aria-hidden="true"
      />
      <aside
        aria-label="Shopping cart"
        className="relative z-10 flex h-full w-full max-w-md flex-col bg-[#FFF5D6] text-[#173B20] shadow-2xl border-l border-[#06451E]/20"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#06451E] text-white border-b border-[#F5B916]/30">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#F5B916]" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-white">
              Your Order Bag
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close cart"
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#FFF5D6]/85 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-14 h-14 rounded-2xl bg-white border border-[#06451E]/15 flex items-center justify-center mb-4">
                <ShoppingBag className="w-6 h-6 text-[#8A5A00]" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#06451E]">
                Your bag is currently empty
              </h3>
              <p className="mt-1.5 text-sm text-[#173B20]/80 max-w-xs">
                Explore Auntie&apos;s homemade seasonings, pepper sauces, juices, and traditional dishes.
              </p>
              <Link
                to="/products"
                onClick={() => setIsCartOpen(false)}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20] transition-colors"
              >
                <span>Browse Products</span>
                <ArrowRight className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <>
              {hasUnavailableItems && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    One or more items in your bag are currently marked unavailable. Remove unavailable items before checking out.
                  </span>
                </div>
              )}

              <ul className="space-y-3">
                {cart.map((item) => {
                  const liveProd = products.find((p) => p.id === item.productId);
                  const isUnavailable = liveProd ? !liveProd.isAvailable || !liveProd.isPublished : false;

                  return (
                    <li key={`${item.productId}-${item.sizeLabel}`} className="p-3.5 rounded-xl bg-white border border-[#06451E]/12 flex gap-4">
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#FFF5D6] shrink-0 border border-[#06451E]/10">
                        <FallbackImage
                          src={item.imageUrl}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-[#06451E] truncate">
                              {item.productName}
                            </h3>
                            <p className="text-xs text-[#173B20]/65 mt-0.5">
                              {item.sizeLabel || 'Standard'} · <span className="font-mono-tabular">{formatTtd(item.unitPrice)}</span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.productId, item.sizeLabel)}
                            aria-label={`Remove ${item.productName}`}
                            className="p-1.5 text-[#173B20]/50 hover:text-red-700 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>

                        {isUnavailable && (
                          <p className="mt-1 text-xs font-medium text-amber-700">
                            Currently unavailable
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-lg border border-[#173B20]/15 bg-white">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(item.productId, item.sizeLabel, item.quantity - 1)
                              }
                              aria-label="Decrease quantity"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#06451E] hover:bg-[#FFF5D6] rounded-l-lg"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-semibold font-mono-tabular text-[#06451E]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(item.productId, item.sizeLabel, item.quantity + 1)
                              }
                              aria-label="Increase quantity"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#06451E] hover:bg-[#FFF5D6] rounded-r-lg"
                            >
                              <Plus className="w-3.5 h-3.5" />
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
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-[#173B20]/10 bg-white px-6 py-5 space-y-4">
            <form onSubmit={handleApplyPromo} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-[#173B20]/50 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Promo code"
                  aria-label="Promo code"
                  className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] pl-8 pr-3 py-2 text-xs text-[#173B20] focus:border-[#06451E] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg border border-[#06451E] px-3.5 py-2 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6] transition-colors whitespace-nowrap shrink-0"
              >
                Apply
              </button>
            </form>

            {appliedPromotion ? (
              <p className="text-xs font-medium text-[#06451E]">
                Applied: {appliedPromotion.title} (-{formatTtd(cartDiscount)})
              </p>
            ) : promoFeedback && promoInput.trim() ? (
              <p className="text-xs text-[#173B20]/65">
                No active campaign matched that code.
              </p>
            ) : null}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#173B20]/75">
                <span>Subtotal</span>
                <span className="font-mono-tabular">{formatTtd(cartSubtotal)}</span>
              </div>
              {cartDiscount > 0 && (
                <div className="flex justify-between text-[#06451E] font-medium">
                  <span>Promotion Discount</span>
                  <span className="font-mono-tabular">-{formatTtd(cartDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-[#06451E] pt-1 border-t border-[#173B20]/10">
                <span>Estimated Total</span>
                <span className="font-mono-tabular">{formatTtd(estimatedTotal)}</span>
              </div>
            </div>

            <Link
              to="/order"
              onClick={() => setIsCartOpen(false)}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold transition-colors ${
                hasUnavailableItems
                  ? 'bg-neutral-300 text-neutral-600 pointer-events-none'
                  : 'bg-[#06451E] text-white hover:bg-[#173B20]'
              }`}
            >
              <span>Proceed to WhatsApp Checkout</span>
              <ArrowRight className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
};
