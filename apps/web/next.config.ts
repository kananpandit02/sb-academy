import type { NextConfig } from 'next';
const config: NextConfig = { poweredByHeader: false, transpilePackages: ['@sb/i18n','@sb/design-tokens'], async headers() { return [{source:'/:path*',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}]}]; } };
export default config;
