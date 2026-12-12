import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Instagram, MessageCircle, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_IMAGES } from '../lib/defaults';
import { buildWhatsAppUrl } from '../lib/validation';
import { PWAInstallButton } from './PWAInstallButton';

export const Footer: React.FC = () => {
  const { settings } = useStore();
  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    "Hello Auntie's Secret! I would like to inquire about an order."
  );

  return (
    <footer className="bg-[#06451E] text-[#FFF5D6] border-t border-[#F5B916]/25">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-3">
            <img
              src={BRAND_IMAGES.officialLogo}
              alt="Auntie's Secret – Traditional Gourmet Foods"
              className="w-24 h-24 object-contain rounded-2xl bg-[#FFFDF7] p-1.5 shadow-sm"
            />
            <p className="font-display text-2xl font-bold text-white">
              Auntie&apos;s Secret
            </p>
            <p className="text-xs uppercase tracking-widest text-[#F5B916] font-semibold">
              Traditional Gourmet Foods
            </p>
            <p className="text-sm text-[#FFF5D6]/80 leading-relaxed max-w-xs">
              {settings.brandMission || 'Homemade Goodness. Traditional Flavour. Made with Love.'}
            </p>
            <div className="pt-2">
              <PWAInstallButton variant="footer" />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Explore</h3>
            <ul className="space-y-2.5 text-sm text-[#FFF5D6]/80">
              <li>
                <Link to="/" className="hover:text-[#F5B916] transition-colors">Home</Link>
              </li>
              <li>
                <Link to="/products" className="hover:text-[#F5B916] transition-colors">Our Products</Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#F5B916] transition-colors">About Us</Link>
              </li>
              <li>
                <Link to="/recipes" className="hover:text-[#F5B916] transition-colors">Recipes</Link>
              </li>
              <li>
                <Link to="/order" className="hover:text-[#F5B916] transition-colors">Order Now</Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#F5B916] transition-colors">Contact Us</Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Order &amp; Hours</h3>
            <ul className="space-y-2.5 text-sm text-[#FFF5D6]/80">
              <li>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-[#F5B916] font-semibold hover:underline"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>{settings.whatsappNumber || '+1 (868) 773-2738'}</span>
                </a>
              </li>
              {settings.locationText && (
                <li className="text-[#FFF5D6]/80">{settings.locationText}</li>
              )}
              {settings.openingHours && (
                <li className="text-[#FFF5D6]/80 whitespace-pre-line">{settings.openingHours}</li>
              )}
              {settings.contactEmail && (
                <li>
                  <a href={`mailto:${settings.contactEmail}`} className="hover:text-[#F5B916]">
                    {settings.contactEmail}
                  </a>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Connect &amp; Manage</h3>
            <div className="flex items-center gap-3 mb-5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="w-10 h-10 rounded-lg bg-white/10 hover:bg-[#F5B916] hover:text-[#06451E] flex items-center justify-center transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
              {settings.facebookUrl && (
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="w-10 h-10 rounded-lg bg-white/10 hover:bg-[#F5B916] hover:text-[#06451E] flex items-center justify-center transition-colors"
                >
                  <Facebook className="w-4 h-4" />
                </a>
              )}
              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="w-10 h-10 rounded-lg bg-white/10 hover:bg-[#F5B916] hover:text-[#06451E] flex items-center justify-center transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                </a>
              )}
            </div>

            <Link
              to="/admin"
              className="inline-flex items-center gap-2 text-xs font-medium text-[#FFF5D6]/75 hover:text-[#F5B916] transition-colors"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Owner Administration</span>
            </Link>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#FFF5D6]/65">
          <p>&copy; {new Date().getFullYear()} Auntie&apos;s Secret – Traditional Gourmet Foods. All rights reserved.</p>
          <p>Trinidad &amp; Tobago · Currency: TTD</p>
        </div>
      </div>
    </footer>
  );
};
