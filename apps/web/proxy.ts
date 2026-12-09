import {createServerClient} from '@supabase/ssr';
import {SESSION_ONLY_COOKIE,sessionCookieOptions} from './lib/auth/session-persistence';
import {NextResponse,type NextRequest} from 'next/server';
export async function proxy(request:NextRequest){
 let response=NextResponse.next({request});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return response;
 const sessionOnly=request.cookies.get(SESSION_ONLY_COOKIE)?.value==='1';
 const client=createServerClient(url,key,{cookies:{getAll(){return request.cookies.getAll()},setAll(values){values.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});values.forEach(({name,value,options})=>response.cookies.set(name,value,sessionCookieOptions(options,sessionOnly)));}}});
 if ((request.method==='GET'||request.method==='HEAD') && /^\/(en|bn|hi)\/account\/?$/.test(request.nextUrl.pathname)) {
  // Refresh cookies before rendering. The account page independently validates
  // the exact access token with Auth before using any identity or session claims.
  await client.auth.getSession();
 } else {
  await client.auth.getClaims();
 }
 response.headers.set('Cache-Control','private, no-store');
 return response;
}
export const config={matcher:['/:locale(en|bn|hi)/account/:path*','/:locale(en|bn|hi)/login/:path*']};
