'use server';
import {currentAccount} from '../../../lib/auth/server';
import {validateCurrentDevice} from '../../../lib/auth/device-session';
import {securedLiveClassesEnabled} from '../../../lib/learning/live-class-release-gate';
export async function requestClassJoin(id:unknown):Promise<string|null>{
 if(!securedLiveClassesEnabled()||typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return null;
 try {
  const a=await currentAccount();
  if(!a||a.profile.status!=='active'||!await validateCurrentDevice())return null;
  const role=a.profile.role;
  if(role!=='student'&&(role!=='educator'||a.claims.aal!=='aal2'))return null;
  const {data,error}=await a.client.rpc(role==='student'?'request_live_class_join':'educator_live_class_link',{p_class:id});
  return !error&&typeof data==='string'&&/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(data)?data:null;
 }catch{return null;}
}
