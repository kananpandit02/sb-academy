import 'server-only';
import {deviceManagementEnabled} from '../auth/device-release-gate';
// Keep every production capability off unless explicitly enabled.
export function testSeriesEnabled(){return deviceManagementEnabled()&&(process.env.NODE_ENV==='production'?process.env.TEST_SERIES_MANAGEMENT_ENABLED==='true':process.env.TEST_SERIES_MANAGEMENT_PILOT==='true');}
export function testSchedulingEnabled(){return testSeriesEnabled()&&(process.env.NODE_ENV==='production'?process.env.TEST_SCHEDULING_ENABLED==='true':process.env.TEST_SCHEDULING_PILOT==='true');}
export function testAccessEnabled(){return testSchedulingEnabled()&&(process.env.NODE_ENV==='production'?process.env.TEST_ACCESS_ENABLED==='true':process.env.TEST_ACCESS_PILOT==='true');}
export function independentSeriesEnabled(){
 return testAccessEnabled() && (process.env.NODE_ENV==='production'
  ? process.env.INDEPENDENT_SERIES_ENABLED==='true'
  : process.env.INDEPENDENT_SERIES_PILOT==='true');
}
