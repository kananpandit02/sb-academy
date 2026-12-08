'use server';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';

import {validateCurrentDevice} from '../../../lib/auth/device-session';
import {isLocale} from '@sb/i18n';
import {redirect} from 'next/navigation';
import {authClient, primaryAccount} from '../../../lib/auth/server';
import {isWorkspaceRole, setWorkspaceSelection} from '../../../lib/auth/workspace-cookie';

export async function switchWorkspace(locale: string, form: FormData) {
 if (!isLocale(locale)) redirect('/en/account');
 const path = '/' + locale + '/account';
 const account = await primaryAccount();
 if (!account) redirect('/' + locale + '/login');

 const role = form.get('workspace');
 if (role === 'primary' || role === account.profile.role) {
  await setWorkspaceSelection(null);
  redirect(path);
 }
 if (!isWorkspaceRole(role) || account.profile.status !== 'active') redirect(path + '?workspaceError=1');

 const {aal,sessionId}=account.claims;
 if(aal!=='aal2'||!sessionId)redirect(path+'?workspaceError=1');

 if(deviceManagementEnabled()&&!await validateCurrentDevice())redirect(path+'?workspaceError=1');
 const client = await authClient(role);
 const selection = await client.rpc('selected_account_workspace');
 if (selection.error || selection.data !== role) redirect(path + '?workspaceError=1');

 await setWorkspaceSelection({session: sessionId, role});
 redirect(path);
}
