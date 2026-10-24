import type { Metadata, Viewport } from 'next';
import { Space_Grotesk, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import './theme.css';

const hanken = Space_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-hanken', display: 'swap' });
const plex = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-plex', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'HUSHFLOOR', template: '%s · HUSHFLOOR' },
  description: 'HUSHFLOOR studio dashboard. Rules after midnight.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#05060A',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${hanken.variable} ${plex.variable}`}>
      <body>
        <div className="fx-bg" aria-hidden><span className="orb o1" /><span className="orb o2" /><span className="orb o3" /><span className="grid" /></div>
        {children}
      </body>
    </html>
  );
}
