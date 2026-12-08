import 'server-only';
import {cache} from 'react';
import {primaryAccount} from './server';

import {isWorkspaceRole, workspaceRoles, type WorkspaceRole} from './workspace-cookie';

export const discoverWorkspaces = cache(async function(): Promise<{
 current: WorkspaceRole;
 available: WorkspaceRole[];
 membershipReady: boolean;
} | null> {
 const account = await primaryAccount();
 if (!account || account.profile.status !== 'active' || !isWorkspaceRole(account.profile.role)) return null;
 const current = account.profile.role;
 const {data: assurance,error: assuranceError} = await account.client.auth.mfa.getAuthenticatorAssuranceLevel();
 if (assuranceError || assurance?.currentLevel !== 'aal2') {
  return {current,available: current === 'student' ? ['student'] : [],membershipReady:false};
 }
 const {data,error} = await account.client.from('account_role_memberships').select('role').eq('user_id',account.user.id);
 if (error || !data) return {current,available:[current],membershipReady:false};
 const available = workspaceRoles.filter(role => role === current || data.some(row => row.role === role));
 return {current,available,membershipReady:true};
});
