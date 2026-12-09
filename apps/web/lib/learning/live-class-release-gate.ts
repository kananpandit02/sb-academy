import 'server-only';
import {deviceManagementEnabled} from '../auth/device-release-gate';

export function securedLiveClassesEnabled(){
 return deviceManagementEnabled() && (process.env.NODE_ENV==='production'
  ? process.env.LIVE_CLASSES_ENABLED==='true'
  : process.env.LIVE_CLASS_PILOT==='true');
}
