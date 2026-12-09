'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
import {batchManagementEnabled} from '../../../lib/learning/batch-release-gate';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function capacity(v:FormDataEntryValue|null){if(v==='')return null;if(typeof v!=='string'||!/^\d{1,3}$/.test(v)||Number(v)<1||Number(v)>500)return undefined;return Number(v);}
export async function saveBatch(locale:string,form:FormData):Promise<string>{
 if(!batchManagementEnabled()||!isLocale(locale))return 'unavailable';
 const id=form.get('batch'),title=form.get('title'),oldTitle=form.get('expected_title'),cap=capacity(form.get('capacity')),oldCap=capacity(form.get('expected_capacity'));
 if(typeof id!=='string'||!uuid.test(id)||typeof title!=='string'||!title.trim()||title.length>200||typeof oldTitle!=='string'||oldTitle.length>200||cap===undefined||oldCap===undefined)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('update_educator_batch',{p_batch:id,p_title:title.trim(),p_capacity:cap,p_expected_title:oldTitle,p_expected_capacity:oldCap});
 if(error||!['updated','conflict','capacity_below_enrollment','invalid','unavailable'].includes(data))return 'unavailable';
 if(data==='updated')revalidatePath('/'+locale+'/account');return data;
 }catch{return 'unavailable';}
}
export async function loadBatchSummary(id:unknown){
 if(!batchManagementEnabled()||typeof id!=='string'||!uuid.test(id))return null;
 try {
  const account=await privilegedAccount(['educator']);if(!account)return null;
  const {data,error}=await account.client.rpc('educator_batch_summary',{p_batch:id}).maybeSingle();
  if(error||!data)return null;
  const row=data as {occupied:number;capacity:number|null;remaining:number|null};
  if(!Number.isSafeInteger(row.occupied)||row.occupied<0)return null;
  if(row.capacity===null)return {occupied:row.occupied,capacity:null,remaining:null};
  if(!Number.isSafeInteger(row.capacity)||row.capacity<=0||row.remaining!==Math.max(0,row.capacity-row.occupied))return null;
  return {occupied:row.occupied,capacity:row.capacity,remaining:row.remaining};
 }catch{return null;}
}
