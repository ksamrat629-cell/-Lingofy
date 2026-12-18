import { useState } from 'react';

const SIZE_CLASSES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-20 w-20 text-2xl',
};

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({ src, name, size = 'md', isOnline, showStatus = false }) {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const showImage = Boolean(src) && !imgFailed;

  return (
    <div className="relative inline-flex shrink-0">
      {showImage ? (
        <img
          src={src}
          alt={name || 'User avatar'}
          onError={() => setImgFailed(true)}
          className={`${sizeClass} rounded-full object-cover border border-slate-700 bg-slate-800`}
        />
      ) : (
        <div
          aria-label={name || 'User avatar'}
          className={`${sizeClass} rounded-full bg-gradient-to-br from-indigo-500/30 to-purple-500/30 border border-indigo-400/30 text-indigo-200 font-semibold flex items-center justify-center select-none`}
        >
          {getInitials(name)}
        </div>
      )}

      {showStatus && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-slate-900 ${
            isOnline ? 'bg-emerald-400' : 'bg-slate-500'
          }`}
        />
      )}
    </div>
  );
}
