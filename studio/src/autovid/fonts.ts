// Montserrat 700/900 (+ Bebas Neue for the handle) for AutoVid, imported straight from @fontsource (bundled by webpack, no public/ dir needed).
import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender } from 'remotion';
import mont700 from '@fontsource/montserrat/files/montserrat-latin-700-normal.woff2';
import mont900 from '@fontsource/montserrat/files/montserrat-latin-900-normal.woff2';
import bebas400 from '@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2';

export const AV_FONT = 'AutoVid Montserrat';
/** Condensed face for the watermark handle (the reference handle is a narrow caps face). */
export const AV_CONDENSED = 'AutoVid Bebas Neue';

let loading: Promise<void> | null = null;
export function loadAutoVidFonts(): Promise<void> {
  if (!loading) {
    loading = Promise.all([[AV_FONT, '700', mont700], [AV_FONT, '900', mont900], [AV_CONDENSED, '400', bebas400]].map(async ([family, weight, url]) => {
      const face = new FontFace(family, `url(${url}) format('woff2')`, { weight });
      await face.load();
      document.fonts.add(face);
    })).then(() => document.fonts.ready).then(() => undefined);
  }
  return loading;
}

/** Holds the render until Montserrat is loaded; returns true once ready. */
export function useAutoVidFonts(): boolean {
  const [handle] = useState(() => delayRender('Loading AutoVid fonts', { timeoutInMilliseconds: 60000 }));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadAutoVidFonts()
      .then(() => { setReady(true); continueRender(handle); })
      .catch(err => cancelRender(new Error(`E_FONT_MISSING: Montserrat for AutoVid: ${String(err?.message ?? err)}`)));
  }, [handle]);
  return ready;
}
