'use server';
import {currentAccount} from '../../../lib/auth/server';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
export async function readAssignmentNotification(locale:string,id:unknown):Promise<boolean>{
 if(process.env.NODE_ENV==='production'||process.env.ASSIGNMENT_LIFECYCLE_PILOT!=='true'||process.env.ASSIGNMENT_GRADE_PILOT!=='true'||process.env.ASSIGNMENT_NOTIFICATION_PILOT!=='true'||!isLocale(locale)||typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return false;
 try{const a=await currentAccount();if(!a||a.profile.role!=='student'||a.profile.status!=='active')return false;
 const {data,error}=await a.client.rpc('read_assignment_result_notification',{p_id:id});if(error||data!==true)return false;
 revalidatePath('/'+locale+'/account');return true;
 }catch{return false;}
}
