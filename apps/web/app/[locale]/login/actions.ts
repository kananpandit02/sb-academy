'use server';
import {redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {authClient,authConfigured} from '../../../lib/auth/server';
export async function login(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/login');
 if(!authConfigured())redirect('/'+locale+'/login?error=unavailable');
 const email=String(form.get('email')??'').trim(),password=String(form.get('password')??'');
 if(!email||email.length>254||!password||password.length>1024)redirect('/'+locale+'/login?error=invalid');
 const client=await authClient();
 const {error}=await client.auth.signInWithPassword({email,password});
 if(error)redirect('/'+locale+'/login?error=invalid');
 redirect('/'+locale+'/account');
}
export async function logout(locale:string){
 if(!isLocale(locale))redirect('/en/login');
 if(authConfigured()){const client=await authClient();const {error}=await client.auth.signOut({scope:'local'});if(error)redirect('/'+locale+'/account?error=logout');}
 redirect('/'+locale+'/login');
}

export async function sendEmailCode(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/login');
 if(!authConfigured()||process.env.AUTH_EMAIL_OTP_ENABLED!=='true')redirect('/'+locale+'/login?method=otp&error=unavailable');
 const email=String(form.get('email')??'').trim();
 if(!email||email.length>254||!email.includes('@'))redirect('/'+locale+'/login?method=otp&error=invalid');
 const client=await authClient();
 await client.auth.signInWithOtp({email,options:{shouldCreateUser:false}});
 // Uniform response to avoid disclosing whether an account exists.
 redirect('/'+locale+'/login?sent=1');
}
export async function verifyEmailCode(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/login');
 if(!authConfigured()||process.env.AUTH_EMAIL_OTP_ENABLED!=='true')redirect('/'+locale+'/login?error=unavailable');
 const email=String(form.get('email')??'').trim(),token=String(form.get('token')??'').trim();
 if(!email||email.length>254||!/^\d{6,8}$/.test(token))redirect('/'+locale+'/login?sent=1&error=invalid');
 const client=await authClient();
 const {error}=await client.auth.verifyOtp({email,token,type:'email'});
 if(error)redirect('/'+locale+'/login?sent=1&error=invalid');
 redirect('/'+locale+'/account');
}
export async function googleLogin(locale:string){
 if(!isLocale(locale))redirect('/en/login');
 if(!authConfigured()||process.env.AUTH_GOOGLE_ENABLED!=='true'||!process.env.AUTH_SITE_URL)redirect('/'+locale+'/login?error=unavailable');
 const origin=new URL(process.env.AUTH_SITE_URL).origin;
 const client=await authClient();
 const {data,error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:origin+'/'+locale+'/login/callback'}});
 if(error||!data.url)redirect('/'+locale+'/login?error=invalid');
 redirect(data.url);
}
