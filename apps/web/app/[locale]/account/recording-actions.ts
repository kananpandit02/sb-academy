'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {currentAccount} from '../../../lib/auth/server';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.LIVE_CLASS_PILOT==='true'&&process.env.RECORDING_PILOT==='true';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const validPath=(v:unknown):v is string=>typeof v==='string'&&v.endsWith('.mp4')&&v.split('/').length===2&&v.slice(0,-4).split('/').every(uuid);
export async function reserveRecording(id:unknown,title:unknown,consent:unknown):Promise<string|null>{
 if(!enabled()||!uuid(id)||typeof title!=='string'||!title.trim()||title.length>200||consent!==true)return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('reserve_class_recording',{p_class:id,p_title:title.trim(),p_consent:true});
 return !error&&validPath(data)&&data.startsWith(id+'/')?data:null;}catch{return null;}
}
export async function changeRecording(locale:string,id:unknown,action:unknown):Promise<boolean>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||(action!=='publish'&&action!=='revoke'))return false;
 try{const a=await privilegedAccount(['educator']);if(!a)return false;
 const {data,error}=await a.client.rpc(action==='publish'?'publish_class_recording':'revoke_class_recording',{p_recording:id});
 if(error||data!==true)return false;revalidatePath('/'+locale+'/account');return true;}catch{return false;}
}
export async function recordingPlayback(id:unknown):Promise<string|null>{
 if(!enabled()||!uuid(id))return null;
 try{const a=await currentAccount();if(!a||a.profile.status!=='active'||!['student','educator'].includes(a.profile.role))return null;
 if(a.profile.role==='educator'&&!await privilegedAccount(['educator']))return null;
 const {data:path,error}=await a.client.rpc('class_recording_playback_path',{p_recording:id});
 if(error||!validPath(path)||!path.endsWith('/'+id+'.mp4'))return null;
 const {data,error:err}=await a.client.storage.from('class-recordings').createSignedUrl(path,300);
 return err?null:data?.signedUrl??null;}catch{return null;}
}
