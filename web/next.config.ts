import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    const to = (source: string, destination: string) => ({ source, destination, permanent: false });
    return [
      to('/vault', '/upcoming'), to('/vault/digest', '/upcoming'), to('/vault/:id', '/upcoming/:id'),
      to('/schedule', '/upcoming'), to('/posts', '/posted'), to('/posts/:id', '/posted/:id'), to('/stories', '/posted'),
      to('/platforms', '/settings'), to('/connections', '/settings'),
      ...['/retention', '/hooks', '/timing', '/canon', '/sound', '/health', '/guard', '/costs', '/design', '/overview', '/dashboard', '/home'].map((s) => to(s, '/')),
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
