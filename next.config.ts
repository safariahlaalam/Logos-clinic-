import type { NextConfig } from 'next';

// The desktop app carries the built server with it; Vercel and `npm run dev` are unaffected.
const forDesktop: NextConfig =
  process.env.LOGOS_DESKTOP_BUILD === '1'
    ? {
        output: 'standalone',
        outputFileTracingRoot: process.cwd(),
      }
    : {};

const nextConfig: NextConfig = {
  ...forDesktop,
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
