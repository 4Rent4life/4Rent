import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // the legacy prototype, database files and tools are not part of the app
  outputFileTracingExcludes: { '*': ['legacy/**', 'tools/**', 'supabase/**'] },
};

export default nextConfig;
