'use server';
import {productionAuthRequest,publishedConsentVersions} from './production-request';
import {beginRegistration,finishRegistration,resendRegistration,beginRecovery,finishRecovery} from './registration-flow';
import {admitCurrentDevice} from './device-session';
import {deviceManagementEnabled} from './device-release-gate';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function emailValid(value:unknown):value is string{return typeof value==='string'&&value.length<=254&&/^\S+@\S+\.\S+$/.test(value.trim());}
function tokenValid(value:unknown):value is string{return typeof value==='string'&&value.length>0&&value.length<=2048;}
function challengeValid(value:unknown):value is string{return typeof value==='string'&&uuid.test(value);}
function codeValid(value:unknown):value is string{return typeof value==='string'&&/^\d{6}$/.test(value);}
const denied={ok:false} as const;

export async function productionStartRegistration(raw:unknown,token:unknown){
 try{
  const request=await productionAuthRequest(),consent=publishedConsentVersions();
  if(!request||!consent||!tokenValid(token)||!raw||typeof raw!=='object'||Array.isArray(raw))return denied;
  const submitted=raw as Record<string,unknown>;
  if(submitted.consent!==true||submitted.termsVersion!==consent.terms||submitted.privacyVersion!==consent.privacy)return denied;
  const result=await beginRegistration(raw,request.ip,token,consent.terms,consent.privacy);
  return result.ok?{ok:true,challengeId:result.challengeId} as const:denied;
 }catch{return denied;}
}
export async function productionConfirmRegistration(email:unknown,id:unknown,code:unknown){
 try{
  if(!await productionAuthRequest()||!publishedConsentVersions()||!emailValid(email)||!challengeValid(id)||!codeValid(code))return false;
  if(!await finishRegistration(email,id,code))return false;
  // Admission failure does not undo activation; protected workspace checks remain authoritative.
  if(deviceManagementEnabled())await admitCurrentDevice();
  return true;
 }catch{return false;}
}
export async function productionStartRecovery(email:unknown,token:unknown){
 try{
  const request=await productionAuthRequest();
  if(!request||!emailValid(email)||!tokenValid(token))return denied;
  const result=await beginRecovery(email,request.ip,token);
  return result.ok?{ok:true,challengeId:result.challengeId} as const:denied;
 }catch{return denied;}
}
export async function productionConfirmRecovery(email:unknown,id:unknown,code:unknown,password:unknown,confirm:unknown){
 try{
  if(!await productionAuthRequest()||!emailValid(email)||!challengeValid(id)||!codeValid(code)||typeof password!=='string'||typeof confirm!=='string'||password.length>72||confirm.length>72)return false;
  return await finishRecovery(email,id,code,password,confirm);
 }catch{return false;}
}

export async function productionResendRegistration(email:unknown,id:unknown,token:unknown){
 try{
  const request=await productionAuthRequest(),consent=publishedConsentVersions();
  if(!request||!consent||!emailValid(email)||!challengeValid(id)||!tokenValid(token))return denied;
  const result=await resendRegistration(email,id,request.ip,token,consent.terms,consent.privacy);
  return result.ok?{ok:true,challengeId:result.challengeId} as const:denied;
 }catch{return denied;}
}
