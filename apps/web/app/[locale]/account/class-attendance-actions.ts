'use server';
import {securedLiveClassesEnabled} from '../../../lib/learning/live-class-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {currentAccount} from '../../../lib/auth/server';
import {validateCurrentDevice} from '../../../lib/auth/device-session';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const enabled=()=>securedLiveClassesEnabled();
export type AttendanceStatus='present'|'absent'|'excused';
export type AttendanceRow={student_id:string;display_name:string|null;requested_at:string|null;attendance_status:AttendanceStatus|null};
const validStatus=(v:unknown):v is AttendanceStatus=>v==='present'||v==='absent'||v==='excused';
export async function loadMyClassAttendance(){
 if(!enabled())return null;
 try{
  const account=await currentAccount();
  if(!account||account.profile.role!=='student'||account.profile.status!=='active'||!await validateCurrentDevice())return null;
  const {data,error}=await account.client.rpc('my_recent_class_attendance');
  if(error||!Array.isArray(data)||data.length>50||!data.every(row=>row&&uuid(row.id)
   &&typeof row.title==='string'&&Number.isFinite(Date.parse(row.starts_at))&&validStatus(row.attendance_status)))return null;
  return data as {id:string;title:string;starts_at:string;attendance_status:AttendanceStatus}[];
 }catch{return null;}
}
export async function loadAttendance(id:unknown,after:unknown=null):Promise<{rows:AttendanceRow[];next:string|null}|null>{
 if(!enabled()||!uuid(id)||(after!==null&&!uuid(after)))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('educator_class_attendance',{p_class:id,p_after:after});
 if(error||!Array.isArray(data)||data.length>51||data.some(r=>!uuid(r.student_id)||(r.attendance_status!==null&&!validStatus(r.attendance_status))))return null;
 const rows=data.slice(0,50) as AttendanceRow[];return {rows,next:data.length>50?rows[49].student_id:null};
 }catch{return null;}
}
export async function saveAttendance(id:unknown,student:unknown,status:unknown,expected:unknown):Promise<string>{
 if(!enabled()||!uuid(id)||!uuid(student)||!validStatus(status)||(expected!==null&&!validStatus(expected)))return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('mark_class_attendance',{p_class:id,p_student:student,p_status:status,p_expected:expected});
 return !error&&typeof data==='string'&&['updated','conflict','invalid','unavailable'].includes(data)?data:'unavailable';
 }catch{return 'unavailable';}
}
