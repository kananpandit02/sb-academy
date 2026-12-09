'use server';
import {securedLiveClassesEnabled} from '../../../lib/learning/live-class-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function manageClass(locale:string,form:FormData):Promise<string>{
 if(!securedLiveClassesEnabled()||!isLocale(locale))return 'unavailable';
 const id=form.get('id'),revision=form.get('revision'),action=form.get('action');
 if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||typeof revision!=='string'||!/^\d{1,10}$/.test(revision)||Number(revision)>2147483647||!['reschedule','cancel'].includes(String(action)))return 'invalid';
 const parse=(v:FormDataEntryValue|null)=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return null;const ms=Date.parse(v+'+05:30');if(!Number.isFinite(ms)||new Date(ms+19800000).toISOString().slice(0,16)!==v)return null;return new Date(ms).toISOString();};
 const start=action==='reschedule'?parse(form.get('start')):null,end=action==='reschedule'?parse(form.get('end')):null;
 if(action==='reschedule'&&(!start||!end||Date.parse(start)<=Date.now()||Date.parse(end)<=Date.parse(start)||Date.parse(end)-Date.parse(start)>28800000))return 'invalid';
 if(action==='cancel'&&form.get('confirm')!=='yes')return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';const {data,error}=await a.client.rpc('manage_live_class',{p_id:id,p_revision:Number(revision),p_action:action,p_start:start,p_end:end});if(error||!['updated','conflict','invalid','overlap','unavailable'].includes(data))return 'unavailable';if(data==='updated')revalidatePath('/'+locale+'/account');return data;}catch{return 'unavailable';}
}
