'use server';
import {redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {authClient,authConfigured} from '../../../lib/auth/server';
export async function login(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/login');
 if(!authConfigured())redirect('/'+locale+'/login?error=unavailable');
 const email=String(form.get('email')??'').trim(),password=String(form.get('password')??'');
 if(!email||email.length>254||!password||password.length>1024)redirect('/'+locale+'/login?error=invalid');
 const captchaToken=String(form.get('captchaToken')??'');
 if(captchaToken.length>2048||(process.env.AUTH_CAPTCHA_REQUIRED==='true'&&!captchaToken))redirect('/'+locale+'/login?error=invalid');
 const client=await authClient();
 const {error}=await client.auth.signInWithPassword({email,password,options:captchaToken?{captchaToken}:undefined});
 if(error)redirect('/'+locale+'/login?error=invalid');
 redirect('/'+locale+'/account');
}
export async function logout(locale:string){
 if(!isLocale(locale))redirect('/en/login');
 if(authConfigured()){const client=await authClient();const {error}=await client.auth.signOut({scope:'local'});if(error)redirect('/'+locale+'/account?error=logout');}
 redirect('/'+locale+'/login');
}

