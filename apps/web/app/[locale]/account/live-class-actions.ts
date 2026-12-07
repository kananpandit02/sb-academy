'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function scheduleClass(locale:string,form:FormData):Promise<boolean>{
 if(!isLocale(locale))return false;
 const batch=form.get('batch'),title=form.get('title'),start=form.get('start'),end=form.get('end'),meet=form.get('meet');
 if(typeof batch!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(batch)||typeof title!=='string'||!title.trim()||title.length>200||typeof meet!=='string'||!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(meet)||typeof start!=='string'||typeof end!=='string')return false;
 const parse=(s:string)=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)?Date.parse(s+'+05:30'):NaN;
 const from=parse(start),to=parse(end);
 if(!Number.isFinite(from)||!Number.isFinite(to)||from<=Date.now()||to<=from||to-from>28800000)return false;
 try{const a=await privilegedAccount(['educator']);if(!a)return false;
 const {data,error}=await a.client.rpc('schedule_live_class',{p_batch:batch,p_title:title.trim(),p_start:new Date(from).toISOString(),p_end:new Date(to).toISOString(),p_meet:meet});
 if(error||typeof data!=='string')return false;revalidatePath('/'+locale+'/account');return true;}catch{return false;}
}
