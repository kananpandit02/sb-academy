'use server';
import {currentAccount} from '../../../lib/auth/server';
export async function requestClassJoin(id:unknown):Promise<string|null>{
 if(process.env.NODE_ENV==='production'||process.env.LIVE_CLASS_PILOT!=='true'||typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return null;
 try{const a=await currentAccount();if(!a||a.profile.role!=='student'||a.profile.status!=='active')return null;const {data,error}=await a.client.rpc('request_live_class_join',{p_class:id});return !error&&typeof data==='string'&&/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(data)?data:null;}catch{return null;}
}
