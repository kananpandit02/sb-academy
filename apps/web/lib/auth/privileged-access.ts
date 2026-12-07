import 'server-only';
import {currentAccount} from './server';

// All future staff server routes/actions must call this guard and enforce
// their own specific role and resource permissions. RLS must independently
// enforce AAL2 on privileged database operations before staff launch.
export async function privilegedAccount(allowedRoles:readonly string[]){
 const account=await currentAccount();
 if(!account||account.profile.status!=='active'||account.profile.role==='student'||!allowedRoles.includes(account.profile.role))return null;
 const {data,error}=await account.client.auth.mfa.getAuthenticatorAssuranceLevel();
 if(error||data?.currentLevel!=='aal2')return null;
 return account;
}
