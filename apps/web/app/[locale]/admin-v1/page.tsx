import AdminV1Panel from './admin-v1-panel';
import {loadAdmin} from './actions';

export const metadata = {
  title: 'Admin v1.0 — SΣB Academy',
  description: 'Verify manual UPI payments, toggle Free/Paid test series, and monitor Supabase health.',
};

export default async function AdminV1Page() {
  const snapshot = await loadAdmin();
  if (!snapshot) return <main style={{padding:32}}>Sign in to the administrator workspace and verify MFA to manage tests and payments.</main>;
  return <AdminV1Panel initial={snapshot} />;
}
