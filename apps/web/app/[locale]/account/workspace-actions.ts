'use server';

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

 const {data, error} = await account.client.auth.getClaims();
 const claims = data?.claims;
 if (error || claims?.aal !== 'aal2' || typeof claims.session_id !== 'string') redirect(path + '?workspaceError=1');

 const client = await authClient(role);
 const selection = await client.rpc('selected_account_workspace');
 if (selection.error || selection.data !== role) redirect(path + '?workspaceError=1');

 await setWorkspaceSelection({session: claims.session_id, role});
 redirect(path);
}
