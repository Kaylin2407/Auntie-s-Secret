import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_IMAGES } from '../lib/defaults';
import { PWAInstallButton } from './PWAInstallButton';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/products', label: 'Our Products' },
  { to: '/about', label: 'About Us' },
  { to: '/recipes', label: 'Recipes' },
  { to: '/contact', label: 'Contact Us' },
];

export const Navbar: React.FC = () => {
  const { cartCount, setIsCartOpen, activePromotions, settings } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const activeBannerPromo = activePromotions.find((p) => p.showBanner && p.bannerText.trim());
  const bannerText = activeBannerPromo?.bannerText || (settings.promoBannerEnabled ? settings.promoBannerText : '');

  return (
    <>
      {!bannerDismissed && bannerText && (
        <div className="bg-[#173B20] text-[#FFF5D6] text-xs px-4 py-2 flex items-center justify-between gap-4 border-b border-[#F5B916]/30">
          <div className="mx-auto flex items-center gap-3 text-center">
            <span className="font-medium tracking-wide">{bannerText}</span>
            {activeBannerPromo?.code && (
              <span className="font-mono-tabular text-[#F5B916] font-semibold">
                Code: {activeBannerPromo.code}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="text-[#FFF5D6]/80 hover:text-white p-1 rounded shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-[#06451E] text-[#FFF5D6] border-b border-[#F5B916]/35 shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark & Official Emblem */}
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 font-display text-xl sm:text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B916]"
          >
            <img
              src={BRAND_IMAGES.officialLogo}
              alt="Auntie's Secret Official Logo"
              className="h-[59px] w-[65px] object-contain rounded-full bg-[#FFFDF7] p-0.5 shrink-0"
            />
            <span>Auntie&apos;s Secret</span>
          </Link>

          {/* Zone 2: 5 concise single-line text links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    isActive
                      ? 'text-[#F5B916] border-[#F5B916]'
                      : 'text-[#FFF5D6]/90 border-transparent hover:text-white hover:border-[#F5B916]/60'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: 1 primary action (Cart & Order Drawer) + mobile menu toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label={`Open shopping cart, ${cartCount} items`}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5B916] px-4 py-2 min-h-[40px] text-xs sm:text-sm font-bold text-[#06451E] hover:bg-[#D99A08] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4 text-[#06451E]" aria-hidden="true" />
              <span>Order</span>
              <span className="font-mono-tabular text-[#06451E]">({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[#FFF5D6] hover:bg-white/10 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#F5B916]/25 bg-[#06451E] px-4 py-4 space-y-1">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium ${
                    isActive
                      ? 'bg-white/15 text-[#F5B916] font-semibold'
                      : 'text-[#FFF5D6]/90 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            <NavLink
              to="/order"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-semibold text-[#F5B916] hover:bg-white/10"
            >
              Order Now
            </NavLink>
            <div className="pt-3 mt-2 border-t border-white/15 flex items-center justify-between gap-3 px-3">
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="text-xs font-medium text-[#FFF5D6]/80 hover:text-[#F5B916] py-2"
              >
                Owner Dashboard
              </Link>
              <PWAInstallButton variant="header" />
            </div>
          </div>
        )}
      </header>
    </>
  );
};
