import 'server-only';
import {cache} from 'react';
import {deviceManagementEnabled} from './device-release-gate';
import {currentAccount,primaryAccount} from './server';
import {trustedAuthBackend} from './otp-server';
import {ensureDeviceCredential,readDeviceCredential} from './device-credential';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function verifiedIdentity(refreshClaims=false){
 const account=await primaryAccount();
 if(!account||account.profile.status!=='active')return null;
 // primaryAccount already validates the exact token with Auth. Reuse that
 // verified identity for reads; admission after MFA needs the fresh claims.
 if(!refreshClaims){
  const {sessionId,aal}=account.claims;
  if(!sessionId||!uuid.test(sessionId)||(account.profile.role!=='student'&&aal!=='aal2'))return null;
  return {user:account.user.id,session:sessionId};
 }
 const {data,error}=await account.client.auth.getClaims();
 const claims=data?.claims;
 if(error||!claims||claims.sub!==account.user.id||typeof claims.session_id!=='string'||!uuid.test(claims.session_id))return null;
 if(account.profile.role!=='student'&&claims.aal!=='aal2')return null;
 return {user:account.user.id,session:claims.session_id};
}
// Internal helpers only. No server actions or middleware enabled by this module.
export async function admitCurrentDevice(label='Browser'):Promise<boolean>{
 try{
  const identity=await verifiedIdentity(true);
  if(!identity)return false;
  const digest=await ensureDeviceCredential();
  const {data,error}=await trustedAuthBackend().rpc('sb_admit_device',{p_user:identity.user,p_session:identity.session,p_digest:digest,p_label:label.trim().slice(0,120)||'Browser'});
  return !error&&data==='admitted';
 }catch{return false;}
}
// React cache is request-scoped during server rendering; never share admission
// decisions across requests or sessions. The database still checks revocation.
export const validateCurrentDevice=cache(async function():Promise<boolean>{
 try{
  const identity=await verifiedIdentity();
  if(!identity)return false;
  const digest=await readDeviceCredential();
  if(!digest)return false;
  const {data,error}=await trustedAuthBackend().rpc('sb_validate_device',{p_user:identity.user,p_session:identity.session,p_digest:digest});
  return !error&&data===true;
 }catch{return false;}
});

export type RegisteredDevice={id:string;label:string;createdAt:string;lastSeenAt:string;current:boolean;activeSessions:number};
// Keep management unavailable until admission is enforced throughout the application.
function managementEnabled(){return deviceManagementEnabled();}
export async function listCurrentDevices():Promise<RegisteredDevice[]|null>{
 if(!managementEnabled())return null;
 try{
  const identity=await verifiedIdentity(),digest=await readDeviceCredential();
  if(!identity||!digest)return null;
  const backend=trustedAuthBackend();
  const args={p_user:identity.user,p_session:identity.session,p_digest:digest};
  if(!await validateCurrentDevice())return null;
  // sb_list_devices independently enforces admission and provider expiry.
  const {data,error}=await backend.rpc('sb_list_devices',args);
  if(error||!Array.isArray(data))return null;
  const devices:RegisteredDevice[]=[];
  for(const row of data){
   const count=Number(row.active_sessions);
   if(typeof row.device_id!=='string'||!uuid.test(row.device_id)||typeof row.display_label!=='string'||typeof row.created_at!=='string'||typeof row.last_seen_at!=='string'||typeof row.is_current!=='boolean'||!Number.isSafeInteger(count)||count<0)return null;
   devices.push({id:row.device_id,label:row.display_label,createdAt:row.created_at,lastSeenAt:row.last_seen_at,current:row.is_current,activeSessions:count});
  }
  return devices;
 }catch{return null;}
}
export async function removeCurrentAccountDevice(deviceId:unknown):Promise<boolean>{
 if(!managementEnabled()||typeof deviceId!=='string'||!uuid.test(deviceId))return false;
 try{
  const identity=await verifiedIdentity(),digest=await readDeviceCredential();
  if(!identity||!digest)return false;
  const {data,error}=await trustedAuthBackend().rpc('sb_remove_device',{p_user:identity.user,p_session:identity.session,p_digest:digest,p_device:deviceId});
  return !error&&data===true;
 }catch{return false;}
}

export async function recoverCurrentStudentExam(attemptId:unknown):Promise<'recovered'|'active'|'expired'|'submitted'|'limit'|'unavailable'>{
 if(!managementEnabled()||process.env.ADVANCED_EXAM_RECOVERY_PILOT!=='true'||typeof attemptId!=='string'||!uuid.test(attemptId))return 'unavailable';
 try{
  const account=await currentAccount();
  if(!account||account.profile.role!=='student'||account.profile.status!=='active')return 'unavailable';
  const identity=await verifiedIdentity(),digest=await readDeviceCredential();
  if(!identity||identity.user!==account.user.id||!digest)return 'unavailable';
  const {data,error}=await trustedAuthBackend().rpc('sb_recover_advanced_exam',{p_user:identity.user,p_session:identity.session,p_digest:digest,p_attempt:attemptId});
  if(error)return 'unavailable';
  return data==='recovered'||data==='active'||data==='expired'||data==='submitted'||data==='limit'?data:'unavailable';
 }catch{return 'unavailable';}
}
