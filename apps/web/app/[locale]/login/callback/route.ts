import {NextResponse,type NextRequest} from 'next/server';
import {isLocale} from '@sb/i18n';
import {authClient,authConfigured} from '../../../../lib/auth/server';
export async function GET(request:NextRequest,{params}:{params:Promise<{locale:string}>}){
 const {locale:requested}=await params;const locale=isLocale(requested)?requested:'en';
 const origin=process.env.AUTH_SITE_URL?new URL(process.env.AUTH_SITE_URL).origin:request.nextUrl.origin;
 const failure=()=>NextResponse.redirect(new URL('/'+locale+'/login?error=invalid',origin),{headers:{'Cache-Control':'private, no-store'}});
 if(!authConfigured()||process.env.AUTH_GOOGLE_ENABLED!=='true'||!process.env.AUTH_SITE_URL)return failure();
 const code=request.nextUrl.searchParams.get('code');if(!code)return failure();
 const client=await authClient();const {error}=await client.auth.exchangeCodeForSession(code);
 if(error)return failure();
 return NextResponse.redirect(new URL('/'+locale+'/account',origin),{headers:{'Cache-Control':'private, no-store'}});
}
