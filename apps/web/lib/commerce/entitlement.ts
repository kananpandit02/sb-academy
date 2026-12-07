export type LearningResource={kind:'course'|'series';id:string};
export type Entitlement={student_id:string;course_id:string|null;series_id:string|null;starts_at:string;ends_at:string|null;revoked_at:string|null;source:'free'|'complimentary'|'purchase'};
// For display only. Authoritative access must be checked in database policies and RPCs.
export function hasActiveEntitlement(rows:readonly Entitlement[],studentId:string,resource:LearningResource,now=new Date()):boolean{
 const time=now.getTime();if(!studentId||!resource.id||!Number.isFinite(time))return false;
 return rows.some(row=>{
  if(row.student_id!==studentId||row.revoked_at!==null||!['free','complimentary','purchase'].includes(row.source))return false;
  if(resource.kind==='course'?(row.course_id!==resource.id||row.series_id!==null):(row.series_id!==resource.id||row.course_id!==null))return false;
  const start=Date.parse(row.starts_at),end=row.ends_at===null?Infinity:Date.parse(row.ends_at);
  return Number.isFinite(start)&&start<=time&&end>time;
 });
}
