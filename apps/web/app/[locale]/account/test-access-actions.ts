'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function classifyDraftTest(locale:string,id:unknown,revision:unknown,model:unknown,confirmed:unknown):Promise<'updated'|'invalid'|'conflict'|'unavailable'>{
 if(process.env.NODE_ENV==='production'||process.env.TEST_SERIES_MANAGEMENT_PILOT!=='true'||process.env.TEST_SCHEDULING_PILOT!=='true'||process.env.TEST_ACCESS_PILOT!=='true'||!isLocale(locale)||typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1||revision>=2147483647||!['free','premium'].includes(String(model))||typeof model!=='string'||confirmed!==true)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('classify_draft_test',{p_id:id,p_revision:revision,p_model:model});
 if(error)return error.code==='40001'?'conflict':error.code==='22023'?'invalid':'unavailable';
 if(data==='updated'){revalidatePath('/'+locale+'/account');return 'updated';}
 return data==='invalid'||data==='conflict'||data==='unavailable'?data:'unavailable';
 }catch{return 'unavailable';}
}
