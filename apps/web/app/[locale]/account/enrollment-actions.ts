'use server';
import {currentAccount} from '../../../lib/auth/server';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function enrollCourse(locale:string,id:unknown):Promise<string>{
 if(!isLocale(locale)||typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return 'unavailable';
 try{
 const a=await currentAccount();if(!a||a.profile.role!=='student'||a.profile.status!=='active')return 'unavailable';
 const {data,error}=await a.client.rpc('enroll_free_course',{p_course:id});
 if(error||!['enrolled','already_enrolled','full','unavailable'].includes(data))return 'unavailable';
 if(data==='enrolled'||data==='already_enrolled')revalidatePath('/'+locale+'/account');
 return data;
 }catch{return 'unavailable';}
}
