'use server';
import {beginRegistration,finishRegistration,beginRecovery,finishRecovery} from './registration-flow';
import {admitCurrentDevice} from './device-session';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validEmail(email:unknown):email is string{return typeof email==='string'&&email.length<=254&&/^\S+@\S+\.\S+$/.test(email.trim());}
function validToken(token:unknown):token is string{return typeof token==='string'&&token.length>0&&token.length<=2048;}
function localOnly(){return process.env.NODE_ENV!=='production'&&process.env.AUTH_INTEGRATION_TEST_ONLY==='true';}
// Local test harness only. Fixed loopback deliberately avoids trusting client IP headers.
// Never enable on hosted production; release requires trusted ingress and provider quota controls.
export async function pilotStartRegistration(raw:unknown,token:unknown){
 if(!localOnly()||!validToken(token))return {ok:false} as const;
 try{const result=await beginRegistration(raw,'127.0.0.1',token,'pilot-test','pilot-test');return result.ok?{ok:true,challengeId:result.challengeId} as const:{ok:false} as const;}catch{return {ok:false} as const;}
}
export async function pilotConfirmRegistration(email:unknown,id:unknown,code:unknown){
 if(!localOnly()||!validEmail(email)||typeof id!=='string'||!uuid.test(id)||typeof code!=='string'||!/^\d{6}$/.test(code))return false;
 try{
  const activated=await finishRegistration(email,id,code);
  if(!activated)return false;
  // OTP is consumed once activation succeeds. Do not report a failed OTP if
  // device admission is denied; the protected account page handles the denial.
  if(process.env.AUTH_DEVICE_MANAGEMENT_PILOT==='true')await admitCurrentDevice();
  return true;
 }catch{return false;}
}
export async function pilotStartRecovery(email:unknown,token:unknown){
 if(!localOnly()||!validEmail(email)||!validToken(token))return {ok:false} as const;
 try{const result=await beginRecovery(email,'127.0.0.1',token);return result.ok?{ok:true,challengeId:result.challengeId} as const:{ok:false} as const;}catch{return {ok:false} as const;}
}
export async function pilotConfirmRecovery(email:unknown,id:unknown,code:unknown,password:unknown,confirm:unknown){
 if(!localOnly()||!validEmail(email)||typeof id!=='string'||!uuid.test(id)||typeof code!=='string'||!/^\d{6}$/.test(code)||typeof password!=='string'||typeof confirm!=='string'||password.length>72||confirm.length>72)return false;
 try{return await finishRecovery(email,id,code,password,confirm);}catch{return false;}
}
