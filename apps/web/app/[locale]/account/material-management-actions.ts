'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function manageMaterial(locale:string,form:FormData):Promise<string>{
 if(process.env.NODE_ENV==='production'||process.env.MATERIAL_MANAGEMENT_PILOT!=='true'||!isLocale(locale))return 'unavailable';
 const id=form.get('id'),rev=form.get('revision'),action=form.get('action'),title=form.get('title'),desc=form.get('description'),category=form.get('category');
 if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||typeof rev!=='string'||!/^\d{1,10}$/.test(rev)||Number(rev)>=2147483647||typeof action!=='string'||!['edit','archive','restore'].includes(action))return 'invalid';
 if(action==='edit'&&(typeof title!=='string'||!title.trim()||title.length>200||typeof desc!=='string'||desc.length>2000||typeof category!=='string'||!['notes','worksheet','reference','solution','other'].includes(category)))return 'invalid';
 if(action!=='edit'&&form.get('confirm')!=='yes')return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';const {data,error}=await a.client.rpc('manage_study_material',{p_id:id,p_revision:Number(rev),p_action:action,p_title:action==='edit'?title:null,p_description:action==='edit'?desc:null,p_category:action==='edit'?category:null});if(error||typeof data!=='string'||!['updated','conflict','invalid','unavailable'].includes(data))return 'unavailable';if(data==='updated')revalidatePath('/'+locale+'/account');return data;}catch{return 'unavailable';}
}
