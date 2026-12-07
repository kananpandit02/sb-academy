export type ReleasedResult={assessment_id:string;title:string;score:number;total:number;released_at:string};
export function summarizeReleasedResults(input:unknown){
 const rows:ReleasedResult[]=[];const seen=new Set<string>();
 if(Array.isArray(input))for(const r of input){
  if(!r||typeof r.assessment_id!=='string'||!r.assessment_id||seen.has(r.assessment_id)||typeof r.title!=='string'||!Number.isFinite(r.score)||!Number.isFinite(r.total)||r.total<=0||r.score>r.total||typeof r.released_at!=='string'||!Number.isFinite(Date.parse(r.released_at)))continue;
  seen.add(r.assessment_id);rows.push({assessment_id:r.assessment_id,title:r.title,score:r.score,total:r.total,released_at:r.released_at});
 }
 rows.sort((a,b)=>Date.parse(a.released_at)-Date.parse(b.released_at)||a.assessment_id.localeCompare(b.assessment_id));
 const earned=rows.reduce((n,r)=>n+r.score,0),possible=rows.reduce((n,r)=>n+r.total,0);
 return {completed:rows.length,weightedPercentage:possible?100*earned/possible:null,bestPercentage:rows.length?Math.max(...rows.map(r=>100*r.score/r.total)):null,recent:rows.slice(-8)};
}
