'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {currentAccount} from '../../../lib/auth/server';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function reserveMaterial(batch:string,title:string):Promise<string|null>{
 if(typeof batch!=='string'||!uuid.test(batch)||typeof title!=='string'||!title.trim()||title.length>200)return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('reserve_study_material',{p_batch:batch,p_title:title.trim()});
 return !error&&typeof data==='string'&&data.startsWith(batch+'/')?data:null;}catch{return null;}
}
export async function finishMaterial(locale:string,path:string):Promise<boolean>{
 if(!isLocale(locale)||typeof path!=='string'||path.length>80)return false;
 try{const a=await privilegedAccount(['educator']);if(!a)return false;
 const {data,error}=await a.client.rpc('complete_study_material',{p_path:path});
 if(error||typeof data!=='string')return false;revalidatePath('/'+locale+'/account');return true;}catch{return false;}
}
export async function materialDownload(id:string):Promise<string|null>{
 if(typeof id!=='string'||!uuid.test(id))return null;
 try{const a=await currentAccount();if(!a||a.profile.status!=='active')return null;
 const pilot=process.env.NODE_ENV!=='production'&&process.env.MATERIAL_MANAGEMENT_PILOT==='true'&&process.env.MATERIAL_FORMATS_PILOT==='true';
 const query=a.client.from('study_materials').select(pilot?'object_path,storage_bucket':'object_path').eq('id',id).eq('ready',true);
 const {data:raw,error}=await (pilot?query.is('archived_at',null):query).single();
 const m=raw as {object_path:string;storage_bucket?:string}|null;
 if(error||!m)return null;
 const bucket=pilot?m.storage_bucket:'study-materials';
 if(bucket!=='study-materials'&&bucket!=='study-materials-v2')return null;
 const {data,error:storageError}=await a.client.storage.from(bucket).createSignedUrl(m.object_path,60,{download:true});
 return storageError?null:data?.signedUrl??null;}catch{return null;}
}
