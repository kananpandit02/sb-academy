'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.QUESTION_BANK_MANAGEMENT_PILOT==='true';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const str=(v:unknown,max:number,min=0):v is string=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max;
const difficulty=(v:unknown):v is 'easy'|'medium'|'hard'|'mixed'=>typeof v==='string'&&['easy','medium','hard','mixed'].includes(v);
type Metadata={title:string;subject:string;chapter:string;topic:string;difficulty:'easy'|'medium'|'hard'|'mixed'};
type Collection=Metadata&{id:string;revision:number;question_count:number;archived_at:string|null};
function metadata(v:unknown):v is Metadata{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const x=v as Record<string,unknown>;
 return str(x.title,200,1)&&str(x.subject,120)&&str(x.chapter,120)&&str(x.topic,120)&&difficulty(x.difficulty);
}
function collection(v:unknown):v is Collection{
 if(!metadata(v))return false;const x=v as Metadata&Record<string,unknown>;
 return uuid(x.id)&&integer(x.revision,1,2147483647)&&integer(x.question_count,1,100)&&(x.archived_at===null||(typeof x.archived_at==='string'&&Number.isFinite(Date.parse(x.archived_at))));
}
export async function loadQuestionCollections(archived:unknown=false,after:unknown=null):Promise<{rows:Collection[];next:string|null}|null>{
 if(!enabled()||typeof archived!=='boolean'||(after!==null&&!uuid(after)))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('question_bank_catalog',{p_after:after,p_archived:archived});
 if(error||!Array.isArray(data)||data.length>51||!data.every(collection))return null;
 if(data.some(d=>(d.archived_at!==null)!==archived)||new Set(data.map(d=>d.id)).size!==data.length)return null;
 const rows=data.slice(0,50).map(d=>({id:d.id,title:d.title,subject:d.subject,chapter:d.chapter,topic:d.topic,difficulty:d.difficulty,question_count:d.question_count,revision:d.revision,archived_at:d.archived_at}));
 return {rows,next:data.length===51?rows[49].id:null};
 }catch{return null;}
}
export async function manageQuestionCollection(locale:string,id:unknown,revision:unknown,action:unknown,values:unknown=null,confirmed:unknown=false):Promise<string>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||!integer(revision,1,2147483646)||typeof action!=='string'||!['classify','archive','restore','duplicate'].includes(action))return 'invalid';
 if((action==='archive'||action==='restore'||action==='duplicate')&&confirmed!==true)return 'invalid';
 const requiresMetadata=action==='classify'||action==='duplicate';
 if(requiresMetadata&&!metadata(values))return 'invalid';
 const v=requiresMetadata?values as Metadata:null;
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('manage_question_bank',{p_id:id,p_revision:revision,p_action:action,p_title:v?.title.trim()??null,p_subject:v?.subject.trim()??null,p_chapter:v?.chapter.trim()??null,p_topic:v?.topic.trim()??null,p_difficulty:v?.difficulty??null});
 if(error||typeof data!=='string'||!['updated','unavailable','invalid','conflict','quota'].includes(data))return 'unavailable';
 if(data==='updated')revalidatePath('/'+locale+'/account');return data;
 }catch{return 'unavailable';}
}
