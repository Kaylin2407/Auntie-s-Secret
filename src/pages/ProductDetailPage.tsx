import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatTtd } from '../lib/validation';
import { FallbackImage } from '../components/FallbackImage';

export const ProductDetailPage: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const { products, recipes, addToCart, loadingData } = useStore();

  const product = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );

  const [selectedSizeLabel, setSelectedSizeLabel] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const activeSize = useMemo(() => {
    if (!product || product.sizes.length === 0) return null;
    return (
      product.sizes.find((s) => s.label === selectedSizeLabel) || product.sizes[0]
    );
  }, [product, selectedSizeLabel]);

  const relatedRecipes = useMemo(() => {
    if (!product) return [];
    return recipes.filter(
      (r) => r.isPublished && r.relatedProductIds.includes(product.id)
    );
  }, [recipes, product]);

  if (loadingData) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="h-96 rounded-2xl bg-white/75 border border-[#06451E]/10 animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-[#06451E]">
          Product Not Found
        </h1>
        <p className="mt-3 text-sm text-[#173B20]/80">
          This product may have been removed or is no longer published.
        </p>
        <Link
          to="/products"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Catalogue</span>
        </Link>
      </div>
    );
  }

  const displayPrice = activeSize ? activeSize.priceTtd : product.priceTtd;
  const effectiveStock = activeSize ? activeSize.stock : product.stockQuantity;
  const outOfStock = product.trackStock && effectiveStock <= 0;
  const canOrder = product.isAvailable && !outOfStock;

  const handleAdd = () => {
    if (!canOrder) return;
    const sizeLabel = activeSize ? activeSize.label : 'Standard';
    addToCart(product, sizeLabel, quantity);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
      <Link
        to="/products"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#06451E] hover:text-[#8A5A00] mb-8"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Our Products</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Sticky Product Image */}
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-white border border-[#06451E]/15 shadow-sm">
            <FallbackImage
              src={product.imageUrl}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-[#06451E]/15 p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A5A00]">
              {product.categoryName}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-[#06451E]">
              {product.name}
            </h1>
            <div className="mt-3 flex items-baseline gap-4">
              <span className="text-2xl font-bold font-mono-tabular text-[#06451E]">
                {formatTtd(displayPrice)}
              </span>
              {!product.isAvailable || outOfStock ? (
                <span className="text-xs font-semibold text-amber-800">
                  Currently Out of Stock / Unavailable
                </span>
              ) : product.trackStock ? (
                <span className="text-xs font-medium text-[#173B20]/75 font-mono-tabular">
                  {effectiveStock} available
                </span>
              ) : (
                <span className="text-xs font-medium text-[#06451E]">
                  Available to Order
                </span>
              )}
            </div>
          </div>

          {product.description && (
            <p className="text-base text-[#173B20]/85 leading-relaxed whitespace-pre-line">
              {product.description}
            </p>
          )}

          {/* Size Selector */}
          {product.sizes.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#173B20]/75">
                Select Size / Option
              </p>
              <div className="flex flex-wrap gap-2.5">
                {product.sizes.map((size) => {
                  const isSelected = activeSize?.label === size.label;
                  return (
                    <button
                      key={size.label}
                      type="button"
                      onClick={() => setSelectedSizeLabel(size.label)}
                      className={`px-4 py-2.5 min-h-[44px] rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#06451E] text-white border-[#06451E]'
                          : 'bg-[#FFF5D6]/60 text-[#06451E] border-[#06451E]/20 hover:border-[#06451E]'
                      }`}
                    >
                      {size.label} · <span className="font-mono-tabular">{formatTtd(size.priceTtd)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Add to Bag */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="inline-flex items-center justify-between rounded-lg border border-[#06451E]/20 bg-[#FFFDF7] px-2">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#06451E] hover:bg-[#FFF5D6] rounded-md"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-bold font-mono-tabular text-[#06451E]">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                aria-label="Increase quantity"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#06451E] hover:bg-[#FFF5D6] rounded-md"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!canOrder}
              onClick={handleAdd}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#06451E] px-6 py-3 min-h-[48px] text-sm font-semibold text-white hover:bg-[#173B20] disabled:bg-neutral-300 disabled:text-neutral-600 transition-colors"
            >
              {addedFeedback ? (
                <>
                  <Check className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                  <span>Added to Bag</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                  <span>{canOrder ? 'Add to Order Bag' : 'Currently Unavailable'}</span>
                </>
              )}
            </button>
          </div>

          {/* Ingredients, Allergens & Storage */}
          <div className="pt-6 border-t border-[#06451E]/15 space-y-5">
            {product.ingredients && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#06451E]">
                  Ingredients
                </h2>
                <p className="mt-1.5 text-sm text-[#173B20]/85 leading-relaxed">
                  {product.ingredients}
                </p>
              </div>
            )}

            {product.allergens && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#06451E]">
                  Allergen Information
                </h2>
                <p className="mt-1.5 text-sm text-[#173B20]/85 leading-relaxed">
                  {product.allergens}
                </p>
              </div>
            )}

            {product.storageInstructions && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#06451E]">
                  Preparation &amp; Storage Instructions
                </h2>
                <p className="mt-1.5 text-sm text-[#173B20]/85 leading-relaxed">
                  {product.storageInstructions}
                </p>
              </div>
            )}
          </div>

          {relatedRecipes.length > 0 && (
            <div className="pt-6 border-t border-[#06451E]/15">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#06451E] mb-3">
                Recipes Using This Product
              </h2>
              <div className="space-y-2">
                {relatedRecipes.map((r) => (
                  <Link
                    key={r.id}
                    to={`/recipes/${r.id}`}
                    className="block rounded-xl bg-[#FFF5D6] border border-[#06451E]/15 p-3.5 hover:bg-[#F5B916]/25 transition-colors"
                  >
                    <p className="font-display font-semibold text-[#06451E]">{r.title}</p>
                    <p className="text-xs text-[#173B20]/75 mt-0.5">
                      Prep {r.prepTimeMinutes}m · Cook {r.cookTimeMinutes}m · {r.servings}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
