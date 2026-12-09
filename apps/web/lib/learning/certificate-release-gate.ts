import 'server-only';
import {deviceManagementEnabled} from '../auth/device-release-gate';

export function certificatesEnabled(){
 return deviceManagementEnabled()&&(process.env.NODE_ENV==='production'
  ? process.env.COURSE_CERTIFICATES_ENABLED==='true'
  : process.env.CERTIFICATE_PILOT==='true');
}
