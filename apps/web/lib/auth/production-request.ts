import 'server-only';
import {headers} from 'next/headers';
import {validateTrustedRequest} from './trusted-request';

/**
 * Keep production authentication closed until hosted ingress and provider
 * bypass tests pass. The release switch is server-only and defaults to off.
 * Registration additionally needs explicit published policy versions.
 */
function productionReleaseEnabled(){
 return process.env.NODE_ENV==='production'&&process.env.NETLIFY==='true'&&process.env.CONTEXT==='production'&&process.env.AUTH_PRODUCTION_RELEASE_ENABLED==='true'&&process.env.AUTH_CAPTCHA_REQUIRED==='true'&&Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

// GET navigation may not include Origin. This only controls rendering;
// all state-changing server actions still require validateTrustedRequest.
export async function productionAuthPageEnabled(registration=false){
 if(!productionReleaseEnabled()||(registration&&!publishedConsentVersions()))return false;
 const h=await headers();
 return h.get('host')==='sb-academy-official.netlify.app';
}

export async function productionAuthRequest(){
 if(!productionReleaseEnabled())return null;
 return validateTrustedRequest(await headers());
}

// Only reviewed, published policy pairs may be listed here. Empty until the
// academy approves and publishes the actual policy documents. Environment
// variables alone must never turn preview consent into production consent.
const approvedPolicyPairs: ReadonlyArray<{terms:string;privacy:string}>=[];
export function publishedConsentVersions(){
 const terms=process.env.AUTH_TERMS_VERSION;
 const privacy=process.env.AUTH_PRIVACY_VERSION;
 const valid=(value:string|undefined):value is string=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value)&&!/^pilot|^test|^draft/i.test(value);
 return valid(terms)&&valid(privacy)&&approvedPolicyPairs.some(pair=>pair.terms===terms&&pair.privacy===privacy)?{terms,privacy}:null;
}
