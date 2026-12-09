import 'server-only';
import {deviceManagementEnabled} from '../auth/device-release-gate';

export function batchManagementEnabled(){
 return deviceManagementEnabled()&&(process.env.NODE_ENV==='production'
  ? process.env.BATCH_MANAGEMENT_ENABLED==='true'
  : process.env.BATCH_MANAGEMENT_PILOT==='true');
}
