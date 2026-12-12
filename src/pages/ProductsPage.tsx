import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageCircle, Search, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppUrl } from '../lib/validation';
import { ProductCard } from '../components/ProductCard';

export const ProductsPage: React.FC = () => {
  const { categories, products, settings, loadingData, isAdmin } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCat = searchParams.get('category') || 'all';

  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'name'>('featured');

  const handleCategoryChange = (catId: string) => {
    setSelectedCategory(catId);
    if (catId === 'all') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', catId);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!p.isPublished) return false;
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        p.categoryName.toLowerCase().includes(term) ||
        p.ingredients.toLowerCase().includes(term)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.priceTtd - b.priceTtd;
      if (sortBy === 'price-desc') return b.priceTtd - a.priceTtd;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return Number(b.isFeatured) - Number(a.isFeatured);
    });
  }, [products, selectedCategory, searchTerm, sortBy]);

  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    "Hello Auntie's Secret! I'd like to inquire about your available homemade products."
  );

  return (
    <div>
      <section className="bg-[#06451E] text-white border-b border-[#F5B916]/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B916]">
              Auntie&apos;s Secret Catalogue
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold text-white">
              Our Homemade Products
            </h1>
            <p className="mt-3 text-base text-[#FFF5D6]/90 leading-relaxed">
              Browse our small-batch seasonings, pepper sauces, homemade juices, and traditional Caribbean foods. All prices are in Trinidad &amp; Tobago Dollars (TTD).
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        {/* Filter & Search Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#06451E]/15">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => handleCategoryChange('all')}
              className={`px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#06451E] text-white border-[#06451E]'
                  : 'bg-white text-[#06451E] border-[#06451E]/20 hover:bg-[#F5B916]/25'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={`px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat.id
                    ? 'bg-[#06451E] text-white border-[#06451E]'
                    : 'bg-white text-[#06451E] border-[#06451E]/20 hover:bg-[#F5B916]/25'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#173B20]/55 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search seasonings, sauces..."
                aria-label="Search products"
                className="w-full rounded-lg border border-[#06451E]/20 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort products"
              className="rounded-lg border border-[#06451E]/20 bg-white px-3.5 py-2.5 text-sm text-[#173B20] focus:border-[#06451E] focus:outline-none"
            >
              <option value="featured">Featured First</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </div>
        </div>

        {/* Product Grid */}
        <div className="mt-8">
          {loadingData ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-80 rounded-2xl bg-white/75 border border-[#06451E]/10 animate-pulse" />
              ))}
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#06451E]/15 p-10 text-center max-w-xl mx-auto">
              <h2 className="font-display text-2xl font-semibold text-[#06451E]">
                {products.length === 0
                  ? 'Catalogue Awaiting Owner Setup'
                  : 'No Matching Products'}
              </h2>
              <p className="mt-2 text-sm text-[#173B20]/80 leading-relaxed">
                {products.length === 0
                  ? 'Products, sizes, ingredients, and TTD pricing are managed directly by the owner. Message us on WhatsApp to ask about available items.'
                  : 'Try clearing your search or selecting another category.'}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {searchTerm || selectedCategory !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      handleCategoryChange('all');
                    }}
                    className="rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20]"
                  >
                    Reset Filters
                  </button>
                ) : (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20]"
                  >
                    <MessageCircle className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                    <span>Inquire on WhatsApp</span>
                  </a>
                )}
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#06451E] px-5 py-2.5 text-sm font-semibold text-[#06451E] hover:bg-[#FFF5D6]"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Manage Products</span>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
