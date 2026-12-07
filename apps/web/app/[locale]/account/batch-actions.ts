'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function capacity(v:FormDataEntryValue|null){if(v==='')return null;if(typeof v!=='string'||!/^\d{1,3}$/.test(v)||Number(v)<1||Number(v)>500)return undefined;return Number(v);}
export async function saveBatch(locale:string,form:FormData):Promise<string>{
 if(process.env.NODE_ENV==='production'||process.env.BATCH_MANAGEMENT_PILOT!=='true'||!isLocale(locale))return 'unavailable';
 const id=form.get('batch'),title=form.get('title'),oldTitle=form.get('expected_title'),cap=capacity(form.get('capacity')),oldCap=capacity(form.get('expected_capacity'));
 if(typeof id!=='string'||!uuid.test(id)||typeof title!=='string'||!title.trim()||title.length>200||typeof oldTitle!=='string'||oldTitle.length>200||cap===undefined||oldCap===undefined)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('update_educator_batch',{p_batch:id,p_title:title.trim(),p_capacity:cap,p_expected_title:oldTitle,p_expected_capacity:oldCap});
 if(error||!['updated','conflict','capacity_below_enrollment','invalid','unavailable'].includes(data))return 'unavailable';
 if(data==='updated')revalidatePath('/'+locale+'/account');return data;
 }catch{return 'unavailable';}
}
