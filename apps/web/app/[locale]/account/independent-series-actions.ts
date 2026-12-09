'use server';
import {currentAccount} from '../../../lib/auth/server';
import {validateCurrentDevice} from '../../../lib/auth/device-session';
import {independentSeriesEnabled} from '../../../lib/learning/test-series-release-gate';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
type Row={id:string;title:string;description:string;enrolled:boolean};
function valid(x:unknown):x is Row{
 if(!x||typeof x!=='object')return false;const r=x as Record<string,unknown>;
 return uuid(r.id)&&typeof r.title==='string'&&r.title.length>=1&&r.title.length<=200&&typeof r.description==='string'&&r.description.length<=5000&&typeof r.enrolled==='boolean';
}
export async function loadIndependentSeries(after:unknown=null):Promise<{rows:Row[];next:string|null}|null>{
 if(!independentSeriesEnabled()||(after!==null&&!uuid(after)))return null;
 try{const a=await currentAccount();if(!a||a.profile.role!=='student'||a.profile.status!=='active'||!await validateCurrentDevice())return null;
 const {data,error}=await a.client.rpc('independent_free_series_catalog',{p_after:after});
 if(error||!Array.isArray(data)||data.length>51||!data.every(valid)||new Set(data.map(x=>x.id)).size!==data.length)return null;
 const rows=data.slice(0,50).map(r=>({id:r.id,title:r.title,description:r.description,enrolled:r.enrolled}));
 return {rows,next:data.length===51?rows[49].id:null};
 }catch{return null;}
}
export async function enrollIndependentSeries(locale:string,id:unknown,confirmed:unknown):Promise<'enrolled'|'full'|'invalid'|'unavailable'>{
 if(!independentSeriesEnabled()||!isLocale(locale)||!uuid(id)||confirmed!==true)return 'invalid';
 try{const a=await currentAccount();if(!a||a.profile.role!=='student'||a.profile.status!=='active'||!await validateCurrentDevice())return 'unavailable';
 const {data,error}=await a.client.rpc('enroll_independent_free_series',{p_series:id});
 if(!error&&data==='full')return 'full';
 if(error||data!=='enrolled')return 'unavailable';
 revalidatePath('/'+locale+'/account');return 'enrolled';
 }catch{return 'unavailable';}
}
