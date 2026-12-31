import {NextResponse,type NextRequest} from 'next/server';
import {deviceManagementEnabled} from '../../../../lib/auth/device-release-gate';
import {setWorkspaceSelection} from '../../../../lib/auth/workspace-cookie';
import {isLocale} from '@sb/i18n';
import {authClient,authConfigured} from '../../../../lib/auth/server';
export async function GET(request:NextRequest,{params}:{params:Promise<{locale:string}>}){
 const {locale:requested}=await params;const locale=isLocale(requested)?requested:'en';
 const origin=new URL(process.env.AUTH_SITE_URL||'https://sb-academy-official.netlify.app').origin;
 const failure=()=>NextResponse.redirect(new URL('/'+locale+'/login?error=invalid',origin),{headers:{'Cache-Control':'private, no-store'}});
 if(!authConfigured()||process.env.AUTH_GOOGLE_ENABLED==='false')return failure();
 const code=request.nextUrl.searchParams.get('code');if(!code)return failure();
 const client=await authClient();const {data,error}=await client.auth.exchangeCodeForSession(code);
 if(error)return failure();
 await setWorkspaceSelection(null);
 const {data:profile}=await client.from('profiles').select('role').eq('id',data.user.id).single();
 const destination=profile?.role==='student'&&!deviceManagementEnabled()?'/student':'/account';
 return NextResponse.redirect(new URL('/'+locale+destination,origin),{headers:{'Cache-Control':'private, no-store'}});
}
