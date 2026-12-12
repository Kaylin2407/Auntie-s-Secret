import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#173B20] px-3.5 py-2 text-xs font-medium text-[#FFF5D6] shadow-lg border border-[#F5B916]/40"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F5B916]" aria-hidden="true" />
      <span>Offline Mode — Showing cached storefront data</span>
    </div>
  );
};
