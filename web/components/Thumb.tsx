import type { CSSProperties } from 'react';
import { styleOf } from '@/lib/styles';

/** 9:16 thumbnail. Without an image it draws a tile in the post's style colours with the story tag. */
export function Thumb({
  src,
  style,
  tag,
  size = 'sm',
  alt = '',
}: {
  src?: string | null;
  style?: string | null;
  tag?: string | null;
  size?: 'sm' | 'md' | 'lg';
  alt?: string;
}) {
  const s = styleOf(style);
  const safeSrc = typeof src === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(src) ? src : typeof src === 'string' && src.startsWith('https://') ? src : null;
  return (
    <span className={`thumb ${size === 'sm' ? '' : size}`}>
      {safeSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={safeSrc} alt={alt} loading="lazy" decoding="async" />
      ) : (
        <span
          className="thumb-fallback"
          style={{ ['--t-bg' as string]: s?.bg ?? '#14171d', ['--t-fg' as string]: s?.extra ?? s?.fg ?? '#808796' } as CSSProperties}
          aria-hidden="true"
        >
          <span className="slit" />
          <b>{tag ?? ''}</b>
        </span>
      )}
    </span>
  );
}
