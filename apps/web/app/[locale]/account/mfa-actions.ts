'use server';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {primaryAccount} from '../../../lib/auth/server';
import {admitCurrentDevice} from '../../../lib/auth/device-session';
const roles=['educator','admin','developer','super_admin'];
async function staff(){
 const a=await primaryAccount();
 if(!a||a.profile.status!=='active')return null;
 if(roles.includes(a.profile.role))return a;
 const {data}=await a.client.rpc('sb_admin_team',{op:'mine'});
 return data==='invited'||data==='member'?a:null;
}
export async function enrollStaffAuthenticator(){
 try{
 const a=await staff();if(!a)return {ok:false} as const;
 const existing=await a.client.auth.mfa.listFactors();
 if(existing.error||existing.data.all.length>0)return {ok:false} as const;
 const {data,error}=await a.client.auth.mfa.enroll({factorType:'totp',friendlyName:'SΣB Academy',issuer:'SΣB Academy'});
 if(error||!data)return {ok:false} as const;
 return {ok:true,id:data.id,secret:data.totp.secret,qr:data.totp.qr_code} as const;
 }catch{return {ok:false} as const;}
}
export async function verifyStaffAuthenticator(id:unknown,code:unknown){
 if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)||typeof code!=='string'||!/^\d{6}$/.test(code))return false;
 try{
 const a=await staff();if(!a)return false;
 const factors=await a.client.auth.mfa.listFactors();
 if(factors.error||!factors.data.all.some(f=>f.id===id&&f.factor_type==='totp'))return false;
 const {error}=await a.client.auth.mfa.challengeAndVerify({factorId:id,code});
 if(error)return false;
 // MFA success remains distinct from device admission; the account page blocks
 // workspace access on denial and offers the pilot registration fallback.
 if(deviceManagementEnabled())await admitCurrentDevice();
 return true;
 }catch{return false;}
}
// Only discard an unverified TOTP enrollment. Never remove a verified factor.
export async function discardIncompleteAuthenticator(id:unknown){
 if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return false;
 try{
 const a=await staff();if(!a)return false;
 const factors=await a.client.auth.mfa.listFactors();
 if(factors.error||!factors.data.all.some(f=>f.id===id&&f.factor_type==='totp'&&f.status==='unverified'))return false;
 const {error}=await a.client.auth.mfa.unenroll({factorId:id});return !error;
 }catch{return false;}
}
