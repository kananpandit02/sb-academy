import 'server-only';
import {currentAccount} from './server';

export const workspaceRoles = ['student','educator','admin','developer','super_admin'] as const;
export type WorkspaceRole = typeof workspaceRoles[number];
export function isWorkspaceRole(value: unknown): value is WorkspaceRole {
 return typeof value === 'string' && (workspaceRoles as readonly string[]).includes(value);
}

// Discovery only. Membership does not authorize an operation or replace the
// existing profile.role checks in RLS and server actions.
export async function discoverWorkspaces(): Promise<{
 current: WorkspaceRole;
 available: WorkspaceRole[];
 membershipReady: boolean;
} | null> {
 const account = await currentAccount();
 if (!account || account.profile.status !== 'active' || !isWorkspaceRole(account.profile.role)) return null;
 const current = account.profile.role;
 const {data: assurance,error: assuranceError} = await account.client.auth.mfa.getAuthenticatorAssuranceLevel();
 if (assuranceError || assurance?.currentLevel !== 'aal2') {
  return {current,available: current === 'student' ? ['student'] : [],membershipReady:false};
 }
 const {data,error} = await account.client.from('account_role_memberships').select('role').eq('user_id',account.user.id);
 if (error || !data) return {current,available:[current],membershipReady:false};
 const available = [...new Set<WorkspaceRole>([current,...data.map(row=>row.role).filter(isWorkspaceRole)])];
 return {current,available,membershipReady:true};
}
