import 'server-only';
// Explicit opt-in for the production device registry. No environment setting is
// changed by this code. Keep disabled until real hosted admission is verified.
export function deviceManagementEnabled():boolean {
 return process.env.NODE_ENV==='production'
  ? process.env.AUTH_DEVICE_MANAGEMENT_ENABLED==='true'
  : process.env.AUTH_DEVICE_MANAGEMENT_PILOT==='true';
}
