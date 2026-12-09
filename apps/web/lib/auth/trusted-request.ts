import {isIP} from 'node:net';

const productionOrigin = 'https://sb-academy-official.netlify.app';

type RequestHeaders = Pick<Headers, 'get'>;
type RuntimeEnvironment = Record<string, string | undefined>;

/**
 * Only usable behind Netlify's managed ingress. Hosted verification must
 * establish that the adapter overwrites the client connection IP header.
 * Never fall back to forwarding headers or a client-supplied IP.
 */
export function validateTrustedRequest(headers: RequestHeaders, env: RuntimeEnvironment = process.env): {ip: string; origin: string} | null {
  if (env.NODE_ENV !== 'production' || env.NETLIFY !== 'true' || env.CONTEXT !== 'production') return null;
  if (headers.get('origin') !== productionOrigin) return null;
  if (headers.get('host') !== new URL(productionOrigin).host) return null;
  const fetchSite = headers.get('sec-fetch-site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return null;
  const ip = headers.get('x-nf-client-connection-ip');
  if (!ip || ip !== ip.trim() || !isIP(ip) || ip.includes('%')) return null;
  const requestId = headers.get('x-nf-request-id');
  if (!requestId || !/^[A-Za-z0-9_-]{8,128}$/.test(requestId)) return null;
  return {ip, origin: productionOrigin};
}
