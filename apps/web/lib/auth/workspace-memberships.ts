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
 if (account.claims.aal !== 'aal2') {
  return {current,available: current === 'student' ? ['student'] : [],membershipReady:false};
 }
 const memberships = account.memberships;
 if (!memberships) return {current,available:[current],membershipReady:false};
 const available = workspaceRoles.filter(role => role === current || memberships.some(row => row.role === role));
 return {current,available,membershipReady:true};
});
