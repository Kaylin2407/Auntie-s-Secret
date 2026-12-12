import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'footer' | 'inline';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'footer' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    const btnClass =
      variant === 'header'
        ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#D99A08]/40 bg-[#FFF5D6] px-3 py-1.5 text-xs font-semibold text-[#06451E] hover:bg-[#F5B916]/25 transition-colors whitespace-nowrap shrink-0'
        : 'inline-flex items-center gap-2 rounded-lg bg-[#F5B916] px-4 py-2 text-xs font-semibold text-[#06451E] hover:bg-[#D99A08] transition-colors whitespace-nowrap shrink-0';

    return (
      <button type="button" onClick={install} className={btnClass}>
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D99A08]/40 bg-[#FFF5D6] px-3 py-1.5 text-xs font-semibold text-[#06451E] hover:bg-[#F5B916]/25 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-[#173B20]/15 text-[#173B20]">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-lg font-semibold text-[#06451E]">
                  Install Auntie&apos;s Secret
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1 rounded-lg text-[#173B20]/60 hover:text-[#06451E]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#173B20]/80">
                1. Tap the <strong>Share</strong> icon in your Safari toolbar.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#06451E] py-2.5 text-sm font-semibold text-white hover:bg-[#173B20] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
