import React, { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';

export const FACES = [
  { family: 'Montserrat', weight: '800', file: 'montserrat-latin-800-normal.woff2' },
  { family: 'Montserrat', weight: '900', file: 'montserrat-latin-900-normal.woff2' },
  { family: 'Bebas Neue', weight: '400', file: 'bebas-neue-latin-400-normal.woff2' },
  { family: 'Inter', weight: '400', file: 'inter-latin-400-normal.woff2' },
  { family: 'Inter', weight: '500', file: 'inter-latin-500-normal.woff2' },
  { family: 'Inter', weight: '600', file: 'inter-latin-600-normal.woff2' },
  { family: 'Inter', weight: '700', file: 'inter-latin-700-normal.woff2' },
  { family: 'IBM Plex Mono', weight: '500', file: 'ibm-plex-mono-latin-500-normal.woff2' },
  { family: 'IBM Plex Mono', weight: '600', file: 'ibm-plex-mono-latin-600-normal.woff2' },
  { family: 'Permanent Marker', weight: '400', file: 'permanent-marker-latin-400-normal.woff2' },
];

let promise: Promise<void> | null = null;
export function loadFonts(): Promise<void> {
  if (!promise) {
    promise = Promise.all(FACES.map(async f => {
      const face = new FontFace(f.family, `url(${staticFile('fonts/' + f.file)}) format('woff2')`, { weight: f.weight });
      await face.load();
      document.fonts.add(face);
    })).then(() => document.fonts.ready).then(() => undefined);
  }
  return promise;
}

/** Wrap the whole composition. Rendering waits until every font is loaded; a missing font cancels the render. */
export const FontGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [handle] = useState(() => delayRender('Loading fonts', { timeoutInMilliseconds: 60000 }));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadFonts().then(() => { setReady(true); continueRender(handle); }).catch(err => cancelRender(new Error(`E_FONT_MISSING: ${String(err?.message ?? err)}. Run npm run fonts`)));
  }, [handle]);
  return ready ? <>{children}</> : null;
};
