import React, { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface FallbackImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const FallbackImage: React.FC<FallbackImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FFF5D6] via-[#F7E9BC] to-[#EAD79B] text-[#06451E]/70 p-4 text-center ${className}`}
      >
        <UtensilsCrossed className="w-8 h-8 mb-2 text-[#D99A08]" aria-hidden="true" />
        <span className="text-xs font-medium text-[#173B20]/80 line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
