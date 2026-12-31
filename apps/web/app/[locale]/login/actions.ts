'use server';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {authClient,authConfigured,currentAccount} from '../../../lib/auth/server';
import {setWorkspaceSelection} from '../../../lib/auth/workspace-cookie';
import {admitCurrentDevice} from '../../../lib/auth/device-session';
export async function login(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/admin-v1/login');
 if(!authConfigured())redirect('/'+locale+'/admin-v1/login?error=unavailable');
 const email=String(form.get('email')??'').trim(),password=String(form.get('password')??'');
 if(!email||email.length>254||!password||password.length>1024)redirect('/'+locale+'/admin-v1/login?error=invalid');
 const captchaToken=String(form.get('captchaToken')??'');
 if(captchaToken.length>2048||(process.env.AUTH_CAPTCHA_REQUIRED==='true'&&!captchaToken))redirect('/'+locale+'/admin-v1/login?error=invalid');
 const client=await authClient();
 const {error}=await client.auth.signInWithPassword({email,password,options:captchaToken?{captchaToken}:undefined});
 if(error)redirect('/'+locale+'/admin-v1/login?error=invalid');
 await setWorkspaceSelection(null);
 if(deviceManagementEnabled()){
  const account=await currentAccount();
  if(account?.profile.status==='active'&&account.profile.role==='student')await admitCurrentDevice();
 }
 const {data:{user}}=await client.auth.getUser();
 if(user&&!deviceManagementEnabled()){
   const {data}=await client.from('profiles').select('role').eq('id',user.id).single();
   if(data?.role==='student'){
    const {data:team}=await client.rpc('sb_admin_team',{op:'mine'});
    if(team!=='invited'&&team!=='member')redirect('/'+locale+'/student');
   }
 }
 redirect('/'+locale+'/account');
}
export async function logout(locale:string){
 if(!isLocale(locale))redirect('/en/login');
 const account=authConfigured()?await currentAccount():null;
 const staff=account && account.profile.role!=='student';
 if(authConfigured()){const client=await authClient();const {error}=await client.auth.signOut({scope:'local'});if(error)redirect('/'+locale+'/account?error=logout');}
 await setWorkspaceSelection(null);
 redirect('/'+locale+(staff?'/admin-v1/login':'/login'));
}


export async function googleLogin(locale:string){
 if(!isLocale(locale))redirect('/en/login');
 if(!authConfigured()||process.env.AUTH_GOOGLE_ENABLED==='false')redirect('/'+locale+'/login?error=unavailable');
 const origin=new URL(process.env.AUTH_SITE_URL||'https://sb-academy-official.netlify.app').origin;
 const client=await authClient();
 const {data,error}=await client.auth.signInWithOAuth({provider:'google',options:{
   redirectTo:origin+'/'+locale+'/login/callback',skipBrowserRedirect:true
 }});
 if(error||!data.url)redirect('/'+locale+'/login?error=invalid');
 redirect(data.url);
}

