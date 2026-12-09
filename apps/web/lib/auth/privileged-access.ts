import 'server-only';
import {deviceManagementEnabled} from './device-release-gate';
import {currentAccount} from './server';
import {validateCurrentDevice} from './device-session';

// All future staff server routes/actions must call this guard and enforce
// their own specific role and resource permissions. RLS must independently
// enforce AAL2 on privileged database operations before staff launch.
export async function privilegedAccount(allowedRoles:readonly string[]){
 const account=await currentAccount();
 if(!account||account.profile.status!=='active'||account.profile.role==='student'||!allowedRoles.includes(account.profile.role))return null;
 if(account.claims.aal!=='aal2')return null;
 if(deviceManagementEnabled()&&!await validateCurrentDevice())return null;
 return account;
}
