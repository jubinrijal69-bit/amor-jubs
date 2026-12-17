import { useState } from 'react';
import { User } from 'lucide-react';

interface ProfilePhotoProps {
  src?: string | null;
  alt: string;
  name?: string;
  className?: string;
  iconSize?: number;
}

export function ProfilePhoto({
  src,
  alt,
  name,
  className = '',
  iconSize = 28,
}: ProfilePhotoProps) {
  const [failed, setFailed] = useState(false);

  const initials = (name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F2ECE6] via-[#E9DFD7] to-[#DFCFC6] dark:from-[#231E1E] dark:via-[#1C1818] dark:to-[#291C1F] text-[#6B6560] dark:text-[#A39B93] select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        {initials ? (
          <span className="font-display font-semibold tracking-tight text-lg">
            {initials}
          </span>
        ) : (
          <User size={iconSize} strokeWidth={1.5} aria-hidden="true" />
        )}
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
}
