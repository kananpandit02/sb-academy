export type ExamMetric={score:number;maximum:number};
export function weightedExamPercentage(rows:readonly ExamMetric[]):number|null{
 if(!rows.length||rows.some(r=>!Number.isFinite(r.score)||!Number.isFinite(r.maximum)||r.maximum<=0||r.score>r.maximum))return null;
 const maximum=rows.reduce((s,r)=>s+r.maximum,0),score=rows.reduce((s,r)=>s+r.score,0);
 return Number.isFinite(maximum)&&Number.isFinite(score)?Math.round(score/maximum*10000)/100:null;
}
export function competitionRanks(scores:readonly number[]):number[]{
 if(scores.some(s=>!Number.isFinite(s)))throw Error('Invalid score');
 const sorted=[...scores].sort((a,b)=>b-a),ranks=new Map<number,number>();
 sorted.forEach((s,i)=>{if(!ranks.has(s))ranks.set(s,i+1);});
 return scores.map(s=>ranks.get(s)!);
}
