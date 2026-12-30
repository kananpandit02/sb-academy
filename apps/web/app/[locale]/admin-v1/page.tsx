import AdminV1Panel from './admin-v1-panel';

export const metadata = {
  title: 'Admin v1.0 — SΣB Academy',
  description: 'Verify manual UPI payments, toggle Free/Paid test series, and monitor Supabase health.',
};

export default function AdminV1Page() {
  return <AdminV1Panel />;
}
