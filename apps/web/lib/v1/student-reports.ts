export type Student = {
  id:string; name:string; email:string; joinedAt:string; locale:string;
  lastLogin:string|null; lastSeen:string|null; lastActive:string|null;
  blocked:boolean; status:string; attempts:number; avgAccuracy:number|null;
  unlockedSeriesIds:string[];
};
export type Attempt = {
  id:string; test:string; series:string; started:string; finished:string|null;
  status:string; score:number; correct:number; wrong:number; skipped:number; seconds:number;
};
export type Progress = {
  attempts:Attempt[];
  topics:{attempt:string;topic:string;correct:number;total:number}[];
};
export function percent(correct:number,total:number) {
  return total ? Math.round(100*correct/total) : null;
}

export function presence(s:Student,now:number) {
  if (s.blocked) return 'Blocked';
  if (['suspended','rejected'].includes(s.status)) return 'Restricted';
  if (!s.lastSeen) return 'Unknown';
  return Date.parse(s.lastSeen) >= now-180000 ? 'Online' : 'Offline';
}

export function activeWithin(s:Student,days:number,now:number) {
  return !!s.lastActive && Date.parse(s.lastActive) >= now-days*86400000;
}

export function performanceOf(report:Progress) {
  const submitted = report.attempts.filter(a=>a.status==='submitted')
    .sort((a,b)=>Date.parse(a.finished!)-Date.parse(b.finished!));
  const trend = submitted.map(a=>({...a,accuracy:percent(a.correct,a.correct+a.wrong+a.skipped)}));
  const byAttempt = new Map(trend.map((a,i)=>[a.id,i]));
  const topics = new Map<string,Map<number,{correct:number,total:number}>>();
  for(const row of report.topics) {
    const i = byAttempt.get(row.attempt);
    if(i===undefined || !row.total) continue;
    const name=row.topic.trim()||'General';
    const points=topics.get(name)??new Map<number,{correct:number,total:number}>();
    const point=points.get(i)??{correct:0,total:0};
    point.correct+=row.correct;
    point.total+=row.total;
    points.set(i,point);
    topics.set(name,points);
  }
  const subjects=Array.from(topics,([name,values])=>{
    const points=[...values.entries()].sort(([a],[b])=>a-b).map(([,x])=>x);
    const first=points[0], last=points[points.length-1];
    const correct=points.reduce((n,p)=>n+p.correct,0), total=points.reduce((n,p)=>n+p.total,0);
    return {name,correct,total,accuracy:percent(correct,total)!,
      change:points.length>1 ? percent(last.correct,last.total)!-percent(first.correct,first.total)! : null};
  }).sort((a,b)=>a.accuracy-b.accuracy || a.name.localeCompare(b.name));
  return {trend,subjects};
}
