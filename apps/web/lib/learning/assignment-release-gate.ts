import 'server-only';
import {deviceManagementEnabled} from '../auth/device-release-gate';

export function assignmentLifecycleEnabled(){
 return deviceManagementEnabled()&&(process.env.NODE_ENV==='production'
  ? process.env.ASSIGNMENT_LIFECYCLE_ENABLED==='true'
  : process.env.ASSIGNMENT_LIFECYCLE_PILOT==='true');
}
export function assignmentGradeEnabled(){
 return assignmentLifecycleEnabled()&&(process.env.NODE_ENV==='production'
  ? process.env.ASSIGNMENT_GRADE_ENABLED==='true'
  : process.env.ASSIGNMENT_GRADE_PILOT==='true');
}
export function assignmentNotificationsEnabled(){
 return assignmentGradeEnabled()&&(process.env.NODE_ENV==='production'
  ? process.env.ASSIGNMENT_NOTIFICATION_ENABLED==='true'
  : process.env.ASSIGNMENT_NOTIFICATION_PILOT==='true');
}
