import type { NextConfig } from 'next';
const config: NextConfig = { poweredByHeader: false, serverExternalPackages:['pdfkit'], outputFileTracingIncludes:{'/*/account/certificates/*':[
 '../../node_modules/pdfkit/js/data/**/*',
 '../../node_modules/@fontsource/noto-sans/files/noto-sans-{latin,greek}-400-normal.woff',
 '../../node_modules/@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff',
 '../../node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff',
 ]}, transpilePackages: ['@sb/i18n','@sb/design-tokens'], async headers() { return [{source:'/:path*',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}]}]; } };
export default config;
