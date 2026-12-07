import 'server-only';
import {currentAccount} from './server';
import {trustedAuthBackend} from './otp-server';
import {ensureDeviceCredential,readDeviceCredential} from './device-credential';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function verifiedIdentity(){
 const account=await currentAccount();
 if(!account||account.profile.status!=='active')return null;
 const {data,error}=await account.client.auth.getClaims();
 const claims=data?.claims;
 if(error||!claims||claims.sub!==account.user.id||typeof claims.session_id!=='string'||!uuid.test(claims.session_id))return null;
 if(account.profile.role!=='student'&&claims.aal!=='aal2')return null;
 return {user:account.user.id,session:claims.session_id};
}
// Internal helpers only. No server actions or middleware enabled by this module.
export async function admitCurrentDevice(label='Browser'):Promise<boolean>{
 try{
  const identity=await verifiedIdentity();
  if(!identity)return false;
  const digest=await ensureDeviceCredential();
  const {data,error}=await trustedAuthBackend().rpc('sb_admit_device',{p_user:identity.user,p_session:identity.session,p_digest:digest,p_label:label.trim().slice(0,120)||'Browser'});
  return !error&&data==='admitted';
 }catch{return false;}
}
export async function validateCurrentDevice():Promise<boolean>{
 try{
  const identity=await verifiedIdentity();
  if(!identity)return false;
  const digest=await readDeviceCredential();
  if(!digest)return false;
  const {data,error}=await trustedAuthBackend().rpc('sb_validate_device',{p_user:identity.user,p_session:identity.session,p_digest:digest});
  return !error&&data===true;
 }catch{return false;}
}
