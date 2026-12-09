import 'server-only';
import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {createClient} from '@supabase/supabase-js';
export type OtpPurpose='registration'|'recovery';

function secret(){
 const key=process.env.AUTH_OTP_HMAC_SECRET;
 if(!key||key.length<32)throw new Error('OTP quota secret unavailable');
 return key;
}
export function trustedAuthBackend(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error('Trusted authentication backend unavailable');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
function digest(kind:'email'|'ip',value:string){
 return createHmac('sha256',secret()).update(kind+'\0'+value).digest('hex');
}
export function otpEmailKey(email:string){
 const normalized=email.trim().toLowerCase();
 if(normalized.length>254||!/^\S+@\S+\.\S+$/.test(normalized))throw new Error('Invalid email');
 return digest('email',normalized);
}
// Caller must supply an IP from a verified hosting-provider boundary, never a user-supplied field.
export async function reserveOtp(purpose:OtpPurpose,email:string,trustedIp:string){
 if(!isIP(trustedIp))throw new Error('Trusted client address unavailable');
 const backend=trustedAuthBackend();
 const {data,error}=await backend.rpc('reserve_otp_request',{p_purpose:purpose,p_email_key:otpEmailKey(email),p_ip_key:digest('ip',trustedIp)});
 if(error||!Array.isArray(data)||data.length!==1)throw new Error('OTP reservation unavailable');
 const row=data[0];
 if(row.allowed!==true)return {allowed:false,retryAfter:Number(row.retry_after_seconds)||900} as const;
 if(typeof row.challenge_id!=='string')throw new Error('Invalid OTP reservation');
 return {allowed:true,challengeId:row.challenge_id,retryAfter:60} as const;
}
export async function reserveVerification(challengeId:string,purpose:OtpPurpose,email:string){
 const {data,error}=await trustedAuthBackend().rpc('reserve_otp_attempt',{p_id:challengeId,p_purpose:purpose,p_email_key:otpEmailKey(email)});
 if(error)throw new Error('OTP verification unavailable');
 return data===true;
}
export async function closeVerification(challengeId:string,purpose:OtpPurpose,email:string){
 const {data,error}=await trustedAuthBackend().rpc('close_otp_challenge',{p_id:challengeId,p_purpose:purpose,p_email_key:otpEmailKey(email)});
 if(error)throw new Error('OTP completion unavailable');
 return data===true;
}

/** Rotate a staged signup challenge under the same database quota lock. */
export async function renewRegistrationOtp(id:string,email:string,trustedIp:string,terms:string,privacy:string){
 if(!isIP(trustedIp))throw new Error('Trusted client address unavailable');
 const {data,error}=await trustedAuthBackend().rpc('renew_registration_otp',{p_id:id,p_email_key:otpEmailKey(email),p_ip_key:digest('ip',trustedIp),p_terms:terms,p_privacy:privacy});
 if(error||!Array.isArray(data)||data.length!==1)throw new Error('OTP renewal unavailable');
 const row=data[0];
 if(row.allowed!==true)return {allowed:false,retryAfter:Number(row.retry_after_seconds)||900} as const;
 if(typeof row.challenge_id!=='string')throw new Error('Invalid OTP renewal');
 return {allowed:true,challengeId:row.challenge_id,retryAfter:60} as const;
}
