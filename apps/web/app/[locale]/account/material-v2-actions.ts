'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {isMaterialFormat} from '../../../lib/learning/material-formats';
import {revalidatePath} from 'next/cache';
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.MATERIAL_MANAGEMENT_PILOT==='true'&&process.env.MATERIAL_FORMATS_PILOT==='true';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validPath(path:unknown):path is string{
 if(typeof path!=='string')return false;
 const parts=path.split('/');if(parts.length!==2||!uuid.test(parts[0]))return false;
 const file=parts[1].split('.');return file.length===2&&uuid.test(file[0])&&isMaterialFormat(file[1]);
}
export async function reserveMaterialV2(batch:unknown,title:unknown,kind:unknown):Promise<string|null>{
 if(!enabled()||typeof batch!=='string'||!uuid.test(batch)||typeof title!=='string'||!title.trim()||title.length>200||!isMaterialFormat(kind))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;const {data,error}=await a.client.rpc('reserve_material_v2',{p_batch:batch,p_title:title.trim(),p_format:kind});return !error&&validPath(data)&&data.startsWith(batch+'/')&&data.endsWith('.'+kind)?data:null;}catch{return null;}
}
export async function finishMaterialV2(locale:string,path:unknown):Promise<boolean>{
 if(!enabled()||!isLocale(locale)||!validPath(path))return false;
 try{const a=await privilegedAccount(['educator']);if(!a)return false;const {data,error}=await a.client.rpc('complete_material_v2',{p_path:path});if(error||typeof data!=='string'||!uuid.test(data)||path.split('/')[1].split('.')[0]!==data)return false;revalidatePath('/'+locale+'/account');return true;}catch{return false;}
}
