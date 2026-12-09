'use server';
import {testSeriesEnabled} from '../../../lib/learning/test-series-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=testSeriesEnabled;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text=(v:unknown,min:number,max:number):v is string=>typeof v==='string'&&v.length<=max&&v.trim().length>=min;
type Result={status:'created';id:string}|{status:'invalid'|'duplicate'|'unavailable'};
export async function createTestSeriesDraft(locale:string,batch:unknown,title:unknown,description:unknown):Promise<Result>{
 if(!enabled()||!isLocale(locale)||!uuid(batch)||!text(title,1,200)||!text(description,0,5000))return {status:'invalid'};
 try{const a=await privilegedAccount(['educator']);if(!a)return {status:'unavailable'};
 const {data,error}=await a.client.rpc('create_test_series_draft',{p_batch:batch,p_title:title.trim(),p_description:description.trim()});
 if(error)return {status:error.code==='23505'?'duplicate':error.code==='22023'?'invalid':'unavailable'};
 if(!uuid(data))return {status:'unavailable'};
 revalidatePath('/'+locale+'/account');return {status:'created',id:data};
 }catch{return {status:'unavailable'};}
}
export async function manageTestSeries(locale:string,id:unknown,revision:unknown,action:unknown,title:unknown=null,description:unknown=null,confirmed:unknown=false):Promise<'updated'|'invalid'|'duplicate'|'conflict'|'unavailable'>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1||revision>=2147483647||typeof action!=='string'||!['edit','publish','archive'].includes(action))return 'invalid';
 if(action==='edit'&&(!text(title,1,200)||!text(description,0,5000)))return 'invalid';
 if(action!=='edit'&&confirmed!==true)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('manage_test_series',{p_id:id,p_revision:revision,p_action:action,p_title:action==='edit'&&typeof title==='string'?title.trim():null,p_description:action==='edit'&&typeof description==='string'?description.trim():null});
 if(error)return error.code==='23505'?'duplicate':error.code==='40001'?'conflict':error.code==='22023'?'invalid':'unavailable';
 if(data==='updated'){revalidatePath('/'+locale+'/account');return 'updated';}
 if(data==='invalid'||data==='duplicate'||data==='conflict'||data==='unavailable')return data;
 return 'unavailable';
 }catch{return 'unavailable';}
}
