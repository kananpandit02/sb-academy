import 'server-only';
import {cookies} from 'next/headers';

export const workspaceRoles = ['super_admin', 'developer', 'admin', 'educator', 'student'] as const;
export type WorkspaceRole = typeof workspaceRoles[number];

export function isWorkspaceRole(value: unknown): value is WorkspaceRole {
 return typeof value === 'string' && (workspaceRoles as readonly string[]).includes(value);
}

const secure = process.env.NODE_ENV === 'production';
const name = secure ? '__Host-sb-workspace' : 'sb-workspace';

export async function workspaceSelection() {
 const stored = (await cookies()).get(name)?.value;
 if (!stored) return null;
 const [session, role] = stored.split(':');
 return isWorkspaceRole(role) ? {session, role} : null;
}

export async function setWorkspaceSelection(value: {session: string; role: WorkspaceRole} | null) {
 const store = await cookies();
 store.set(name, value ? value.session + ':' + value.role : '', {
  httpOnly: true, secure, sameSite: 'lax', path: '/', ...(value ? {} : {maxAge: 0}),
 });
}
