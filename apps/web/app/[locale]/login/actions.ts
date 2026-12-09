'use server';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {cookies} from 'next/headers';
import {SESSION_ONLY_COOKIE} from '../../../lib/auth/session-persistence';
import {redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {authClient,authConfigured,currentAccount} from '../../../lib/auth/server';
import {setWorkspaceSelection} from '../../../lib/auth/workspace-cookie';
import {admitCurrentDevice} from '../../../lib/auth/device-session';
export async function login(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/login');
 if(!authConfigured())redirect('/'+locale+'/login?error=unavailable');
 const email=String(form.get('email')??'').trim(),password=String(form.get('password')??'');
 if(!email||email.length>254||!password||password.length>1024)redirect('/'+locale+'/login?error=invalid');
 const captchaToken=String(form.get('captchaToken')??'');
 if(captchaToken.length>2048||(process.env.AUTH_CAPTCHA_REQUIRED==='true'&&!captchaToken))redirect('/'+locale+'/login?error=invalid');
 const sessionOnly=form.get('remember')!=='yes';
 const client=await authClient(undefined,sessionOnly);
 const {error}=await client.auth.signInWithPassword({email,password,options:captchaToken?{captchaToken}:undefined});
 if(error)redirect('/'+locale+'/login?error=invalid');
 const store=await cookies();
 if(sessionOnly)store.set(SESSION_ONLY_COOKIE,'1',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/'});else store.delete(SESSION_ONLY_COOKIE);
 await setWorkspaceSelection(null);
 if(deviceManagementEnabled()){
  const account=await currentAccount();
  if(account?.profile.status==='active'&&account.profile.role==='student')await admitCurrentDevice();
 }
 redirect('/'+locale+'/account');
}
export async function logout(locale:string){
 if(!isLocale(locale))redirect('/en/login');
 if(authConfigured()){const client=await authClient();const {error}=await client.auth.signOut({scope:'local'});if(error)redirect('/'+locale+'/account?error=logout');}
 (await cookies()).delete(SESSION_ONLY_COOKIE);
 await setWorkspaceSelection(null);
 redirect('/'+locale+'/login');
}

