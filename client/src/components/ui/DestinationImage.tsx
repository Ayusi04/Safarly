import { Compass } from 'lucide-react';
import { useState } from 'react';

interface DestinationImageProps {
  src?: string | null;
  alt: string;
  fallbackSrc?: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export function DestinationImage({
  src,
  alt,
  fallbackSrc = '/images/hero-himalayas.jpg',
  className = 'w-full h-full object-cover',
  loading = 'lazy',
}: DestinationImageProps) {
  const [imgSrc, setImgSrc] = useState<string>(src || fallbackSrc);
  const [failedCompletely, setFailedCompletely] = useState(false);

  if (failedCompletely) {
    return (
      <div
        className={`bg-gradient-to-br from-pine via-pine-light to-pine-dark flex flex-col items-center justify-center p-4 text-white/80 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Compass className="w-8 h-8 text-gold-brand mb-2" />
        <span className="text-xs font-medium text-center line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        if (imgSrc !== fallbackSrc) {
          setImgSrc(fallbackSrc);
        } else {
          setFailedCompletely(true);
        }
      }}
    />
  );
}
