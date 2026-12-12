import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_IMAGES, BRAND_PROMISES } from '../lib/defaults';
import { FallbackImage } from '../components/FallbackImage';

export const AboutPage: React.FC = () => {
  const { settings, isAdmin } = useStore();

  return (
    <div>
      {/* Major Story Hero Section */}
      <section className="bg-[#06451E] text-white border-b border-[#F5B916]/30">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B916]">
                About Auntie&apos;s Secret
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold text-white leading-tight">
                Homemade Goodness. Traditional Flavour. Made with Love.
              </h1>
              <p className="text-base text-[#FFF5D6]/90 leading-relaxed whitespace-pre-line">
                {settings.businessStory ||
                  'Auntie’s Secret – Traditional Gourmet Foods brings authentic homemade Caribbean seasonings, pepper sauces, homemade juices, and traditional dishes from Trinidad & Tobago to your table.'}
              </p>
              {isAdmin && (
                <div>
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5B916] underline hover:text-white"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Edit About Us Story in Owner Dashboard</span>
                  </Link>
                </div>
              )}
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-[#F5B916]/35 shadow-xl">
                <FallbackImage
                  src={settings.aboutImageUrl || BRAND_IMAGES.aboutCraft}
                  alt="Fresh Caribbean herbs, mortar and pestle, and homemade preparation"
                  className="w-full h-full lg:h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-14">
        {/* Brand Promises */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {BRAND_PROMISES.map((promise, idx) => (
            <div key={promise.title} className="rounded-2xl bg-white border border-[#06451E]/15 p-6 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8A5A00]">
                0{idx + 1}. Brand Promise
              </p>
              <h2 className="font-display text-2xl font-bold text-[#06451E]">
                {promise.title}
              </h2>
              <p className="text-sm text-[#173B20]/80 leading-relaxed">
                {promise.description}
              </p>
            </div>
          ))}
        </div>

        {/* Mission, History & Prep Philosophy (Owner-Editable Sections) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <section className="rounded-2xl bg-white border border-[#06451E]/15 p-7 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#06451E]">
              Our Mission
            </h2>
            <p className="text-sm text-[#173B20]/85 leading-relaxed whitespace-pre-line">
              {settings.brandMission ||
                'Homemade Goodness. Traditional Flavour. Made with Love.'}
            </p>
          </section>

          <section className="rounded-2xl bg-white border border-[#06451E]/15 p-7 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#06451E]">
              Preparation Philosophy
            </h2>
            <p className="text-sm text-[#173B20]/85 leading-relaxed whitespace-pre-line">
              {settings.prepPhilosophy ||
                'Every jar, bottle, and dish is prepared in clean small batches using fresh local produce. Our owner can add detailed kitchen preparation notes directly from the administration dashboard.'}
            </p>
          </section>
        </div>

        {settings.businessHistory && (
          <section className="rounded-2xl bg-white border border-[#06451E]/15 p-8 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#06451E]">
              Our Journey
            </h2>
            <p className="text-sm sm:text-base text-[#173B20]/85 leading-relaxed whitespace-pre-line">
              {settings.businessHistory}
            </p>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#06451E] text-white p-8 border border-[#F5B916]/30">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Taste the Freshness Yourself
            </h2>
            <p className="mt-1 text-sm text-[#FFF5D6]/90">
              Browse our homemade seasonings, pepper sauces, juices, and traditional dishes.
            </p>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-2 rounded-lg bg-[#F5B916] px-6 py-3 text-sm font-bold text-[#06451E] hover:bg-[#D99A08] transition-colors whitespace-nowrap"
          >
            <span>Explore Products</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
};
