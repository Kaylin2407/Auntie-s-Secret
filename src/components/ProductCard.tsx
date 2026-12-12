import React from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatTtd } from '../lib/validation';
import type { Product } from '../types';
import { FallbackImage } from './FallbackImage';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { addToCart } = useStore();
  const defaultSize = product.sizes.length > 0 ? product.sizes[0] : null;
  const displayPrice = defaultSize ? defaultSize.priceTtd : product.priceTtd;
  const isOutOfStock = product.trackStock && product.stockQuantity <= 0;
  const canQuickAdd = product.isAvailable && !isOutOfStock;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canQuickAdd) return;
    addToCart(product, defaultSize ? defaultSize.label : 'Standard', 1);
  };

  return (
    <article className="group flex flex-col rounded-2xl bg-white border border-[#06451E]/15 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <Link to={`/products/${product.id}`} className="block aspect-[4/3] bg-[#FFF5D6] overflow-hidden">
        <FallbackImage
          src={product.imageUrl}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-[#173B20]/75">
          <span className="uppercase tracking-wider font-medium truncate">
            {product.categoryName}
          </span>
          {!product.isAvailable || isOutOfStock ? (
            <span className="font-semibold text-amber-800 shrink-0">Unavailable</span>
          ) : product.isFeatured ? (
            <span className="font-semibold text-[#8A5A00] shrink-0">Featured</span>
          ) : null}
        </div>

        <Link
          to={`/products/${product.id}`}
          className="mt-1.5 font-display text-lg font-semibold text-[#06451E] group-hover:text-[#173B20] transition-colors line-clamp-2"
        >
          {product.name}
        </Link>

        {product.sizes.length > 0 && (
          <p className="mt-1 text-xs text-[#173B20]/75 truncate">
            {product.sizes.map((s) => s.label).join(' · ')}
          </p>
        )}

        <div className="mt-auto pt-4 flex items-center justify-between gap-3">
          <div>
            <span className="text-base font-semibold font-mono-tabular text-[#06451E]">
              {formatTtd(displayPrice)}
            </span>
            {product.sizes.length > 1 && (
              <span className="ml-1 text-xs text-[#173B20]/65">onwards</span>
            )}
          </div>

          {canQuickAdd ? (
            <button
              type="button"
              onClick={handleQuickAdd}
              aria-label={`Add ${product.name} to bag`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFF5D6] px-3 py-2 min-h-[38px] text-xs font-semibold text-[#06451E] border border-[#06451E]/25 hover:bg-[#F5B916] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          ) : (
            <Link
              to={`/products/${product.id}`}
              className="inline-flex items-center rounded-lg border border-[#06451E]/20 px-3 py-2 text-xs font-medium text-[#173B20]/80 hover:text-[#06451E] whitespace-nowrap shrink-0"
            >
              Details
            </Link>
          )}
        </div>
      </div>
    </article>
  );
};
