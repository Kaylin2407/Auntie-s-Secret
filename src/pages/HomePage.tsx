import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle, ShieldCheck, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_IMAGES, BRAND_PROMISES } from '../lib/defaults';
import { buildWhatsAppUrl } from '../lib/validation';
import { FallbackImage } from '../components/FallbackImage';
import { ProductCard } from '../components/ProductCard';

export const HomePage: React.FC = () => {
  const { categories, products, testimonials, settings, loadingData, isAdmin } = useStore();

  const publishedProducts = products.filter((p) => p.isPublished);
  const featuredProducts = publishedProducts.filter((p) => p.isFeatured).slice(0, 6);
  const showcaseProducts =
    featuredProducts.length > 0 ? featuredProducts : publishedProducts.slice(0, 6);

  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    "Hello Auntie's Secret! I would like to place an order."
  );

  return (
    <div>
      {/* 1. Hero Showcase */}
      <section className="relative bg-[#06451E] text-white overflow-hidden">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-[#F5B916]">
                Traditional Gourmet Foods · Fresh Homemade Flavours
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold leading-[1.08] tracking-tight text-white max-w-xl">
                {settings.heroHeadline || 'A Taste of Tradition'}
              </h1>
              <p className="text-base sm:text-lg text-[#FFF5D6]/90 leading-relaxed max-w-lg">
                {settings.heroSubheadline ||
                  'Homemade Goodness. Traditional Flavour. Made with Love.'}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  to="/products"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5B916] px-6 py-3.5 min-h-[48px] text-sm font-bold text-[#06451E] hover:bg-[#D99A08] transition-colors whitespace-nowrap"
                >
                  <span>Browse Our Products</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#FFF5D6]/40 px-5 py-3.5 min-h-[48px] text-sm font-semibold text-[#FFF5D6] hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                  <span>Order on WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-[#F5B916]/30 shadow-2xl">
                <FallbackImage
                  src={BRAND_IMAGES.hero}
                  alt="Auntie's Secret homemade Caribbean green seasoning, pepper sauce, and juices"
                  className="w-full h-full lg:h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 3 Brand Promises Strip */}
          <div className="mt-12 pt-8 border-t border-white/15 grid grid-cols-1 md:grid-cols-3 gap-6">
            {BRAND_PROMISES.map((promise, idx) => (
              <div key={promise.title} className="space-y-1">
                <p className="text-sm font-semibold text-[#F5B916]">
                  0{idx + 1}. {promise.title}
                </p>
                <p className="text-sm text-[#FFF5D6]/80 leading-relaxed">
                  {promise.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Featured Product Categories */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A5A00]">
              Explore by Kitchen Craft
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-[#06451E]">
              Our Signature Categories
            </h2>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#06451E] hover:text-[#8A5A00] transition-colors whitespace-nowrap"
          >
            <span>View Full Catalogue</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {categories.slice(0, 4).map((cat) => (
            <Link
              key={cat.id}
              to={`/products?category=${encodeURIComponent(cat.id)}`}
              className="group flex flex-col rounded-2xl bg-white border border-[#06451E]/15 overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all"
            >
              <div className="aspect-[4/3] bg-[#FFF5D6] overflow-hidden">
                <FallbackImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h3 className="font-display text-xl font-semibold text-[#06451E] group-hover:text-[#8A5A00] transition-colors">
                  {cat.name}
                </h3>
                <p className="mt-1.5 text-sm text-[#173B20]/80 line-clamp-2 leading-relaxed">
                  {cat.description}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Best-Selling / Featured Products */}
      <section className="bg-[#06451E] text-[#FFF5D6] border-y border-[#F5B916]/30 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B916]">
                Small-Batch Pantry &amp; Kitchen
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white">
                Featured Homemade Products
              </h2>
            </div>
            <Link
              to="/products"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5B916] hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Browse All Products</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {loadingData ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-80 rounded-2xl bg-white/15 border border-white/15 animate-pulse"
                />
              ))}
            </div>
          ) : showcaseProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {showcaseProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white text-[#173B20] border border-[#F5B916]/30 p-8 sm:p-12 text-center max-w-2xl mx-auto">
              <h3 className="font-display text-2xl font-semibold text-[#06451E]">
                Fresh Batch Menu Coming Soon
              </h3>
              <p className="mt-2 text-sm text-[#173B20]/80 leading-relaxed">
                Our kitchen catalogue is updated directly by the business owner. Reach out on WhatsApp to ask about today&apos;s fresh homemade batches, or sign in as the owner to publish products.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                  <span>Message {settings.whatsappNumber}</span>
                </a>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#06451E] px-5 py-2.5 text-sm font-semibold text-[#06451E] hover:bg-[#FFF5D6] transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Add Products in Dashboard</span>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Our Story & Customer Proof + WhatsApp Ordering Banner */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20 space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-[#06451E]/15 shadow-sm">
              <FallbackImage
                src={settings.aboutImageUrl || BRAND_IMAGES.aboutCraft}
                alt="Traditional Caribbean kitchen preparation at Auntie's Secret"
                className="w-full h-full lg:h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A5A00]">
              Our Kitchen &amp; Craft
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#06451E]">
              Rooted in Homemade Caribbean Tradition
            </h2>
            <p className="text-base text-[#173B20]/85 leading-relaxed max-w-2xl">
              {settings.businessStory
                ? settings.businessStory
                : 'Auntie’s Secret celebrates authentic Caribbean homemade cooking — blending fresh herbs, local peppers, traditional spices, and family-inspired care into every bottle and dish.'}
            </p>
            <div>
              <Link
                to="/about"
                className="inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20] transition-colors"
              >
                <span>Read Our Story</span>
                <ArrowRight className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {testimonials.length > 0 && (
          <div>
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A5A00]">
                Customer Voices
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-[#06451E]">
                What Our Community Says
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {testimonials.slice(0, 3).map((t) => (
                <blockquote
                  key={t.id}
                  className="rounded-2xl bg-white border border-[#06451E]/15 p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center gap-1 text-[#D99A08] mb-3" aria-label={`${t.rating} out of 5 stars`}>
                      {Array.from({ length: Math.min(5, Math.max(1, Math.round(t.rating))) }).map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-current" aria-hidden="true" />
                      ))}
                    </div>
                    <p className="text-sm text-[#173B20]/85 leading-relaxed">
                      &ldquo;{t.quote}&rdquo;
                    </p>
                  </div>
                  <footer className="text-xs text-[#173B20]/75 pt-2 border-t border-[#06451E]/10">
                    <span className="font-semibold text-[#06451E]">{t.customerName}</span>
                    {t.customerLocation && <span> · {t.customerLocation}</span>}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        )}

        {/* Ready to Order WhatsApp Banner */}
        <div className="rounded-2xl bg-[#06451E] text-white p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 border border-[#F5B916]/30">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B916]">
              Direct Ordering
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold">
              Ready to Order?
            </h2>
            <p className="text-sm sm:text-base text-[#FFF5D6]/85 leading-relaxed">
              Build your basket online or message us directly on WhatsApp at{' '}
              <span className="font-mono-tabular font-semibold text-[#F5B916]">
                {settings.whatsappNumber || '+1 (868) 773-2738'}
              </span>{' '}
              to arrange pickup or delivery.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/order"
              className="inline-flex items-center justify-center rounded-lg bg-[#F5B916] px-6 py-3.5 text-sm font-bold text-[#06451E] hover:bg-[#D99A08] transition-colors whitespace-nowrap"
            >
              Go to Order Form
            </Link>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/30 px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
