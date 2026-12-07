'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function publishAnnouncement(locale:string,form:FormData):Promise<boolean>{
 if(!isLocale(locale))return false;
 const batch=form.get('batch'),title=form.get('title'),body=form.get('body');
 if(typeof batch!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(batch)||typeof title!=='string'||!title.trim()||title.length>200||typeof body!=='string'||!body.trim()||body.length>5000)return false;
 try{const a=await privilegedAccount(['educator']);if(!a)return false;
 const {data,error}=await a.client.rpc('publish_batch_announcement',{p_batch:batch,p_title:title.trim(),p_body:body.trim()});
 if(error||typeof data!=='string')return false;revalidatePath('/'+locale+'/account');return true;}catch{return false;}
}
