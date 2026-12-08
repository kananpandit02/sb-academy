import 'server-only';
import {deviceManagementEnabled} from '../auth/device-release-gate';
// Production opt-in requires device enforcement. Legacy pilot remains local.
export function advancedQuestionEnabled():boolean {
 return deviceManagementEnabled() && (process.env.NODE_ENV==='production'
 ? process.env.ADVANCED_QUESTION_ENABLED==='true'
 : process.env.ADVANCED_QUESTION_PILOT==='true');
}
