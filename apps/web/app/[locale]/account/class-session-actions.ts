'use server';
import {securedLiveClassesEnabled} from '../../../lib/learning/live-class-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function controlClass(locale:string,id:unknown,revision:unknown,action:unknown,minutes:unknown=null):Promise<string>{
 if(!securedLiveClassesEnabled()||!isLocale(locale))return 'unavailable';
 if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||typeof revision!=='number'||!Number.isInteger(revision)||revision<0||revision>=2147483647||typeof action!=='string'||!['start','end','extend'].includes(action))return 'invalid';
 if(action==='extend'&&(typeof minutes!=='number'||!Number.isInteger(minutes)||minutes<1||minutes>120))return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';const {data,error}=await a.client.rpc('control_live_class',{p_id:id,p_revision:revision,p_action:action,p_minutes:action==='extend'?minutes:null});if(error||!['updated','conflict','invalid','overlap','unavailable'].includes(data))return 'unavailable';if(data==='updated')revalidatePath('/'+locale+'/account');return data;}catch{return 'unavailable';}
}
