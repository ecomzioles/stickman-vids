import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import './theme.css';
import './instrument.css';

const hanken = localFont({
  src: [
    { path: '../public/fonts/inter-latin-400-normal.woff2', weight: '400' },
    { path: '../public/fonts/inter-latin-500-normal.woff2', weight: '500' },
    { path: '../public/fonts/inter-latin-600-normal.woff2', weight: '600' },
    { path: '../public/fonts/inter-latin-700-normal.woff2', weight: '700' },
  ],
  variable: '--font-hanken',
  display: 'swap',
});
const plex = localFont({
  src: [
    { path: '../public/fonts/ibm-plex-mono-latin-500-normal.woff2', weight: '500' },
    { path: '../public/fonts/ibm-plex-mono-latin-600-normal.woff2', weight: '600' },
  ],
  variable: '--font-plex',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'HUSHFLOOR', template: '%s · HUSHFLOOR' },
  description: 'HUSHFLOOR studio dashboard. Rules after midnight.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0D0D0F',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${hanken.variable} ${plex.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}
