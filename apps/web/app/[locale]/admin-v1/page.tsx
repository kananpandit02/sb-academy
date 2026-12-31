import {isLocale} from '@sb/i18n';
import {primaryAccount,currentAccount} from '../../../lib/auth/server';
import {notFound,redirect} from 'next/navigation';
import AdminV1Panel from './admin-v1-panel';
import {loadAdmin} from './actions';

export const metadata = {
  title: 'Admin v1.0 — SΣB Academy',
  description: 'Verify manual UPI payments, toggle Free/Paid test series, and monitor Supabase health.',
};

export default async function AdminV1Page({params}:{params:Promise<{locale:string}>}) {
  const {locale}=await params;
  if(!isLocale(locale))notFound();
  if(!await primaryAccount())redirect('/'+locale+'/admin-v1/login');
  const snapshot = await loadAdmin();
  if (!snapshot) return <main id="main" className="sb-access"><img width={60} src="/brand/sb-aurora.svg" alt=""/><h1>Admin Control Center</h1><p>Sign in to the administrator workspace and verify MFA to manage tests and payments.</p><a href={'/'+locale+'/account'}>Continue to account →</a></main>;
  const account=await currentAccount();
  return <AdminV1Panel canManageTeam={account?.profile.role==='super_admin'} initial={snapshot} locale={locale}/>;
}
