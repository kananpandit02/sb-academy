import 'server-only';
import {randomBytes,createHash} from 'node:crypto';
import {authClient} from './server';
import {productionAuthRequest,publishedConsentVersions} from './production-request';
import {passwordValid} from './password-policy';
import {createClient} from '@supabase/supabase-js';
import {parseRegistration,validateRegistration} from './registration-validation';
import {renewRegistrationOtp,reserveOtp,reserveVerification,closeVerification,trustedAuthBackend,otpEmailKey} from './otp-server';

// Every flow checks its own runtime boundary, even when called internally.
async function assertFlow(ip?:string,consent?:{terms:string;privacy:string}){
 if(process.env.NODE_ENV==='test'&&process.env.AUTH_INTEGRATION_TEST_ONLY==='true'){
  // Never allow the integration shortcut to reach a hosted provider.
  // All provider and service-role clients in this module use this same URL.
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  if(url==='http://127.0.0.1:54321'||url==='http://localhost:54321')return;
  throw new Error('Integration testing requires a local Supabase instance');
 }
 const request=await productionAuthRequest();
 if(!request||(ip!==undefined&&request.ip!==ip))throw new Error('Authentication integration is closed');
 if(consent){
  const published=publishedConsentVersions();
  if(!published||published.terms!==consent.terms||published.privacy!==consent.privacy)throw new Error('Consent policy unavailable');
 }
}
function provider(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw new Error('Auth unavailable');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
// Cleanup is best effort: a transport exception must not mask the flow outcome.
async function providerSessionCleanup(client:ReturnType<typeof provider>){
 try{await client.auth.signOut({scope:'local'});}catch{/* No session is transferred to the browser. */}
}
export async function beginRegistration(raw:unknown,ip:string,captchaToken:string,termsVersion:string,privacyVersion:string){
 await assertFlow(ip,{terms:termsVersion,privacy:privacyVersion});
 const input=parseRegistration(raw);
 if(!input||!captchaToken)return {ok:false,reason:'invalid'} as const;
 const checked=validateRegistration(input);
 if(!checked.ok)return checked;
 const quota=await reserveOtp('registration',checked.email,ip);
 if(!quota.allowed)return {ok:false,reason:'limited',retryAfter:quota.retryAfter} as const;
 const staged=await trustedAuthBackend().rpc('stage_student_registration',{p_id:quota.challengeId,p_email_key:otpEmailKey(checked.email),p_profile:checked.profile,p_terms:termsVersion,p_privacy:privacyVersion,p_marketing:checked.marketing});
 if(staged.error||staged.data!==true)throw new Error('Unable to stage registration');
 // A short-lived, single-use permit is minted only after staging succeeds.
 // Keep the proof out of logs, server action responses and client state.
 const proof=randomBytes(32).toString('hex');
 const proofHash=createHash('sha256').update(proof,'utf8').digest('hex');
 const permit=await trustedAuthBackend().rpc('sb_authorize_signup',{p_id:quota.challengeId,p_email_key:otpEmailKey(checked.email),p_email:checked.email,p_proof_hash:proofHash});
 if(permit.error||permit.data!==true)throw new Error('Registration authorization unavailable');
 const signupClient=provider();
 const {data,error}=await signupClient.auth.signUp({email:checked.email,password:input.password,options:{captchaToken,data:{sb_signup_proof:proof}}});
 // Never expose provider errors, identities or existence of an account.
 // A session at signup indicates unsafe confirmation configuration.
 if(data.session){
  await providerSessionCleanup(signupClient);
  throw new Error('Email confirmation required');
 }
 return {ok:true,challengeId:quota.challengeId,deliveryAccepted:!error} as const;
}
// Profile and consent are read only from the immutable staged registration.
export async function finishRegistration(email:string,challengeId:string,code:string){
 await assertFlow();
 const normalized=email.trim().toLowerCase();
 if(!/^\d{6}$/.test(code)||!await reserveVerification(challengeId,'registration',normalized))return false;
 const client=provider();
 const {data,error}=await client.auth.verifyOtp({email:normalized,token:code,type:'signup'});
 if(error||!data.user?.email_confirmed_at||!data.session||data.user.email?.toLowerCase()!==normalized){
  if(data.session)await providerSessionCleanup(client);
  return false;
 }
 let sessionTransferred=false;
 try{
  const result=await trustedAuthBackend().rpc('complete_student_registration',{p_id:challengeId,p_email_key:otpEmailKey(normalized),p_user_id:data.user.id,p_email:normalized});
  if(result.error||result.data!==true)return false;
  const browser=await authClient();
  const established=await browser.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  if(established.error||established.data.user?.id!==data.user.id||!established.data.session)return false;
  sessionTransferred=true;
  return true;
 }finally{if(!sessionTransferred)await providerSessionCleanup(client);}
}
export async function beginRecovery(email:string,ip:string,captchaToken:string){
 await assertFlow(ip);
 const normalized=email.trim().toLowerCase();
 if(!captchaToken)return {ok:false,reason:'invalid'} as const;
 const quota=await reserveOtp('recovery',normalized,ip);
 if(!quota.allowed)return {ok:false,reason:'limited',retryAfter:quota.retryAfter} as const;
 await provider().auth.resetPasswordForEmail(normalized,{captchaToken});
 return {ok:true,challengeId:quota.challengeId} as const;
}
export async function finishRecovery(email:string,challengeId:string,code:string,password:string,confirm:string){
 await assertFlow();
 const normalized=email.trim().toLowerCase();
 if(!/^\d{6}$/.test(code)||!passwordValid(password)||password!==confirm)return false;
 if(!await reserveVerification(challengeId,'recovery',normalized))return false;
 const client=provider();
 const {data,error}=await client.auth.verifyOtp({email:normalized,token:code,type:'recovery'});
 if(error||!data.user||!data.session||data.user.email?.toLowerCase()!==normalized){
  if(data.session)await providerSessionCleanup(client);
  return false;
 }
 try{
  if(!await closeVerification(challengeId,'recovery',normalized))return false;
  const result=await client.auth.updateUser({password});
  if(result.error)return false;
  const revoked=await client.auth.signOut({scope:'global'});
  return !revoked.error;
 }finally{await providerSessionCleanup(client);}
}

export async function resendRegistration(email:string,id:string,ip:string,captchaToken:string,terms:string,privacy:string){
 await assertFlow(ip,{terms,privacy});
 const normalized=email.trim().toLowerCase();
 if(!captchaToken)return {ok:false} as const;
 const quota=await renewRegistrationOtp(id,normalized,ip,terms,privacy);
 if(!quota.allowed)return {ok:false} as const;
 // The provider verifies the fresh CAPTCHA. Return the replacement challenge
 // even on provider rejection, since the previous challenge is already closed.
 // Do not disclose provider account existence or claim confirmed delivery.
 await provider().auth.resend({type:'signup',email:normalized,options:{captchaToken}}).catch(()=>undefined);
 return {ok:true,challengeId:quota.challengeId} as const;
}
