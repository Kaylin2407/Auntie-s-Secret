import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppUrl } from '../lib/validation';
import { CartDrawer } from './CartDrawer';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export const StorefrontLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useStore();
  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    "Hello Auntie's Secret! I would like to place an order."
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF5D6] text-[#173B20]">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <CartDrawer />

      {/* Compact Sticky WhatsApp Quick-Order Button (keeps mobile sticky total well below 15%) */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Order via WhatsApp"
        className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-[#06451E] text-white px-4 h-12 shadow-lg border border-[#F5B916]/60 hover:bg-[#173B20] transition-transform hover:-translate-y-0.5"
      >
        <MessageCircle className="w-5 h-5 text-[#F5B916]" aria-hidden="true" />
        <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
          WhatsApp Order
        </span>
      </a>
    </div>
  );
};
