'use server';
import {advancedResultsEnabled,advancedRankingsEnabled} from '../../../lib/learning/advanced-results-release-gate';
import {currentAccount} from '../../../lib/auth/server';
import {validateCurrentDevice} from '../../../lib/auth/device-session';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const num=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const count=(v:unknown):v is number=>num(v)&&Number.isSafeInteger(v)&&v>=0;
const enabled=advancedResultsEnabled;
async function student(){if(!enabled())return null;const a=await currentAccount();return a?.profile.role==='student'&&a.profile.status==='active'&&await validateCurrentDevice()?a:null;}
async function teacher(){return enabled()?privilegedAccount(['educator']):null;}
export async function loadAdvancedResults(after:unknown=null){
 if(after!==null&&!uuid(after))return null;
 try{const a=await student();if(!a)return null;const {data,error}=await a.client.rpc('my_advanced_results',{p_after:after});if(error||!Array.isArray(data)||data.length>51||!data.every(r=>uuid(r.id)&&uuid(r.exam_id)&&typeof r.title==='string'&&r.title.length<=200&&num(r.score)&&num(r.maximum)&&r.maximum>0&&r.score>=-r.maximum&&r.score<=r.maximum&&typeof r.released_at==='string'&&Number.isFinite(Date.parse(r.released_at))))return null;
 const rows=data.slice(0,50).map(r=>({id:String(r.id),exam_id:String(r.exam_id),title:String(r.title),score:Number(r.score),maximum:Number(r.maximum),released_at:String(r.released_at)}));return {rows,next:data.length===51?rows[49].id:null};}catch{return null;}
}
export async function loadAdvancedScorecard(id:unknown,exam:unknown){
 if(!uuid(id)||!uuid(exam))return null;
 try{const a=await student();if(!a)return null;const {data:d,error}=await a.client.rpc('my_advanced_scorecard',{p_attempt:id});
 if(error||!d||d.id!==id||d.exam_id!==exam||(d.series_id!==null&&!uuid(d.series_id))||!num(d.score)||!Array.isArray(d.questions)||d.questions.length>100||!d.questions.every((q:any)=>count(q.position)&&q.position>0&&q.position<=100&&num(q.maximum)&&q.maximum>0&&num(q.awarded)&&q.awarded>=-q.maximum&&q.awarded<=q.maximum&&(q.feedback===null||typeof q.feedback==='string'&&q.feedback.length<=4000)))return null;
 if(new Set(d.questions.map((q:{position:number})=>q.position)).size!==d.questions.length||Math.abs(d.score)>d.questions.reduce((total:number,q:{maximum:number})=>total+q.maximum,0)+1e-8)return null;
 let rank:{rank:number;participants:number}|null=null;
 if(advancedRankingsEnabled()){const r=await a.client.rpc('my_advanced_exam_rank',{p_exam:exam});if(!r.error&&count(r.data?.rank)&&count(r.data?.participants)&&r.data.rank>0&&r.data.rank<=r.data.participants)rank={rank:r.data.rank,participants:r.data.participants};}
 return {seriesId:d.series_id as string|null,score:Number(d.score),questions:(d.questions as {position:number;maximum:number;awarded:number;feedback:string|null}[]).map(q=>({position:Number(q.position),maximum:Number(q.maximum),awarded:Number(q.awarded),feedback:q.feedback as string|null})),rank};
 }catch{return null;}
}
export async function loadAdvancedExamStatistics(id:unknown){if(!uuid(id))return null;try{const a=await teacher();if(!a)return null;const {data:d,error}=await a.client.rpc('advanced_exam_statistics',{p_exam:id});if(error||!d||!count(d.attempts)||!count(d.submitted)||!count(d.graded)||d.graded>d.submitted||d.submitted>d.attempts||(d.average!==null&&!num(d.average))||!num(d.maximum)||d.maximum<=0||(d.average!==null&&(d.average< -d.maximum||d.average>d.maximum))||typeof d.released!=='boolean')return null;return {attempts:Number(d.attempts),submitted:Number(d.submitted),graded:Number(d.graded),average:d.average as number|null,maximum:Number(d.maximum),released:Boolean(d.released)};}catch{return null;}}
export async function releaseAdvancedResults(id:unknown,confirmed:unknown){if(!uuid(id)||confirmed!==true)return 'invalid';try{const a=await teacher();if(!a)return 'unavailable';const {data,error}=await a.client.rpc('release_advanced_exam_results',{p_exam:id,p_confirmed:true});return !error&&['released','invalid','incomplete'].includes(data)?String(data):'unavailable';}catch{return 'unavailable';}}

const subjectCode=(v:unknown):v is string=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(v);
type SubjectChoice={code:string;en:string;bn:string;hi:string};
export async function loadAdvancedExamSubjects(exam:unknown){
 if(!advancedRankingsEnabled()||!uuid(exam))return null;
 try {
  const a=await teacher();if(!a)return null;
  const {data,error}=await a.client.rpc('advanced_exam_subject_options',{p_exam:exam});
  const choices:unknown=data?.choices;
  if(error||!data||!(data.current===null||subjectCode(data.current))||typeof data.locked!=='boolean'
   ||!Array.isArray(choices)||!choices.every(x=>x&&subjectCode(x.code)
    &&typeof x.en==='string'&&typeof x.bn==='string'&&typeof x.hi==='string'))return null;
  return {current:data.current as string|null,locked:data.locked,choices:choices as SubjectChoice[]};
 }catch{return null;}
}
export async function saveAdvancedExamSubject(exam:unknown,expected:unknown,subject:unknown){
 if(!advancedRankingsEnabled()||!uuid(exam)||!(expected===null||subjectCode(expected))||!subjectCode(subject))return 'invalid';
 try {
  const a=await teacher();if(!a)return 'unavailable';
  const {data,error}=await a.client.rpc('set_advanced_exam_subject',{p_exam:exam,p_expected:expected,p_subject:subject});
  return !error&&(data==='updated'||data==='locked'||data==='conflict'||data==='invalid')?data:'unavailable';
 }catch{return 'unavailable';}
}

export async function loadAdvancedScopeRank(exam:unknown,scope:unknown){
 if(!advancedRankingsEnabled()||!uuid(exam)||typeof scope!=='string'||!['exam','series','batch','academy','week','month','improvement','subject'].includes(scope))return null;
 try{const a=await student();if(!a)return null;const {data:d,error}=await (scope==='subject'?a.client.rpc('my_advanced_subject_rank',{p_exam:exam}):a.client.rpc('my_advanced_scope_rank',{p_exam:exam,p_scope:scope}));return !error&&count(d?.rank)&&count(d?.participants)&&count(d?.exams)&&d.exams>0&&d.rank>0&&d.rank<=d.participants?{rank:Number(d.rank),participants:Number(d.participants),exams:Number(d.exams)}:null;}catch{return null;}
}

export async function loadAdvancedSeriesPerformance(series:unknown){
 if(!uuid(series))return null;
 try{const a=await student();if(!a)return null;const {data:d,error}=await a.client.rpc('my_advanced_series_performance',{p_series:series});
 if(error||!d||!count(d.tests)||!count(d.submitted)||!count(d.released)||d.released>d.submitted||d.submitted>d.tests||!num(d.earned)||!num(d.maximum)||d.maximum<0||d.earned< -d.maximum||d.earned>d.maximum)return null;
 return {tests:Number(d.tests),submitted:Number(d.submitted),released:Number(d.released),earned:Number(d.earned),maximum:Number(d.maximum)};
 }catch{return null;}
}
