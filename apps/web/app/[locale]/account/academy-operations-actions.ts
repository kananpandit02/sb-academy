'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';

const metrics=['students','courses','batches','enrollments','exams','unreleasedExams'] as const;
type Metric=typeof metrics[number];
type Report=Record<Metric,number>&{educators?:number;administrators?:number};
const isCount=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;

export async function loadAcademyActivity():Promise<Report|null>{
 if(!deviceManagementEnabled())return null;
 try{
  const account=await privilegedAccount(['admin','super_admin']);
  if(!account)return null;
  const {data,error}=await account.client.rpc('academy_activity_report');
  if(error||!data||!metrics.every(key=>isCount(data[key])))return null;
  const report=Object.fromEntries(metrics.map(key=>[key,data[key]])) as Report;
  if(account.profile.role==='super_admin'){
   if(!isCount(data.educators)||!isCount(data.administrators))return null;
   report.educators=data.educators;report.administrators=data.administrators;
  }
  return report;
 }catch{return null;}
}
