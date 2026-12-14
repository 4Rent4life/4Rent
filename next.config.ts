import type { NextConfig } from 'next';
import { securityHeaders } from './lib/security-headers';

// Online payment of the operating fees. Until a payment provider is connected:
// 'test' (pretend payment, nothing is charged) on local dev and Netlify deploy
// previews, 'off' on the live site. PAYMENTS_MODE overrides.
const context = process.env.CONTEXT;   // Netlify: production / deploy-preview / branch-deploy
const paymentsMode = process.env.PAYMENTS_MODE
  ?? (process.env.NODE_ENV === 'development' || (context && context !== 'production') ? 'test' : 'off');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_PAYMENTS_MODE: paymentsMode, DEPLOY_CONTEXT: context ?? '' },
  // the legacy prototype, database files and tools are not part of the app
  outputFileTracingExcludes: { '*': ['legacy/**', 'tools/**', 'supabase/**'] },
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
};

export default nextConfig;
