'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.TEST_SERIES_MANAGEMENT_PILOT==='true'&&process.env.TEST_SCHEDULING_PILOT==='true';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
type Status='updated'|'invalid'|'conflict'|'unavailable';
function ist(value:unknown):string|null{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null;
 const ms=Date.parse(value+':00+05:30');if(!Number.isFinite(ms))return null;
 if(new Date(ms+19800000).toISOString().slice(0,16)!==value)return null;
 return new Date(ms).toISOString();
}
function status(data:unknown,error:{code?:string}|null):Status{
 if(error)return error.code==='40001'?'conflict':error.code==='22023'?'invalid':'unavailable';
 return data==='updated'||data==='invalid'||data==='conflict'||data==='unavailable'?data:'unavailable';
}
export async function rescheduleDraftTest(locale:string,id:unknown,revision:unknown,open:unknown,close:unknown,duration:unknown,confirmed:unknown):Promise<Status>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||!integer(revision,1,2147483646)||!integer(duration,1,240)||confirmed!==true)return 'invalid';
 const start=ist(open),end=ist(close);
 if(!start||!end||Date.parse(start)<=Date.now()||Date.parse(end)-Date.parse(start)<duration*60000)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('reschedule_draft_test',{p_id:id,p_revision:revision,p_open:start,p_close:end,p_duration:duration});
 const result=status(data,error);if(result==='updated')revalidatePath('/'+locale+'/account');return result;
 }catch{return 'unavailable';}
}
export async function orderDraftSeriesTests(locale:string,series:unknown,revision:unknown,selection:unknown,confirmed:unknown):Promise<Status>{
 if(!enabled()||!isLocale(locale)||!uuid(series)||!integer(revision,1,2147483646)||confirmed!==true||!Array.isArray(selection)||selection.length<1||selection.length>100)return 'invalid';
 if(!selection.every(x=>x&&typeof x==='object'&&uuid(x.id)&&integer(x.revision,1,2147483646)))return 'invalid';
 const ids=selection.map(x=>x.id);if(new Set(ids).size!==ids.length)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('order_draft_series_tests',{p_series:series,p_revision:revision,p_ids:ids,p_revisions:selection.map(x=>x.revision)});
 const result=status(data,error);if(result==='updated')revalidatePath('/'+locale+'/account');return result;
 }catch{return 'unavailable';}
}
