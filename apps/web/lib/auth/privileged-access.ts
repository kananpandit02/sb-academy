import 'server-only';
import {currentAccount} from './server';
import {validateCurrentDevice} from './device-session';

// All future staff server routes/actions must call this guard and enforce
// their own specific role and resource permissions. RLS must independently
// enforce AAL2 on privileged database operations before staff launch.
export async function privilegedAccount(allowedRoles:readonly string[]){
 const account=await currentAccount();
 if(!account||account.profile.status!=='active'||account.profile.role==='student'||!allowedRoles.includes(account.profile.role))return null;
 const {data,error}=await account.client.auth.mfa.getAuthenticatorAssuranceLevel();
 if(error||data?.currentLevel!=='aal2')return null;
 if(process.env.NODE_ENV!=='production'&&process.env.AUTH_DEVICE_MANAGEMENT_PILOT==='true'&&!await validateCurrentDevice())return null;
 return account;
}
