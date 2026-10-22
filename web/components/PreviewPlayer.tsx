'use client';

import { useState } from 'react';

/** 9:16 preview with an optional captions on/off switch (two separate renders). Watching never changes anything. */
export function PreviewPlayer({ src, srcNoCaps, poster, title }: { src: string | null; srcNoCaps: string | null; poster: string | null; title: string }) {
  const [caps, setCaps] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const current = caps || !srcNoCaps ? src : srcNoCaps;
  return (
    <div className="stack-sm" style={{ gap: 8 }}>
      <div className="player">
        {current ? (
          <video
            key={current}
            src={current}
            poster={poster ?? undefined}
            controls
            playsInline
            preload="metadata"
            aria-label={`Preview of ${title}${caps ? ', with captions' : ', without captions'}`}
            onError={() => setFailed(current)}
            onLoadedData={() => setFailed(null)}
          />
        ) : poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt="" />
        ) : (
          <div className="player-empty">No preview yet</div>
        )}
      </div>
      {srcNoCaps && src && (
        <div className="seg" role="group" aria-label="Captions">
          <button type="button" aria-pressed={caps} onClick={() => setCaps(true)}>
            Captions on
          </button>
          <button type="button" aria-pressed={!caps} onClick={() => setCaps(false)}>
            Captions off
          </button>
        </div>
      )}
      {!src && <p className="hint">The preview file appears here once the story has been voiced and rendered.</p>}
      {failed && failed === current && <p className="hint" style={{ color: 'var(--warn)' }}>The preview file could not be loaded from storage. The story itself is unaffected.</p>}
    </div>
  );
}
