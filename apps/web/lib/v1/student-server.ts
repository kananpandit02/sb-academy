import 'server-only';
import {cache} from 'react';
import {currentAccount,authClient,authConfigured} from '../auth/server';
import {deviceManagementEnabled} from '../auth/device-release-gate';
import {validateCurrentDevice} from '../auth/device-session';
import {normalizeHome,appDownload} from './student';
import type {VideoHome} from '../video-library';

export const catalog=cache(async()=>{
 const empty={home:normalizeHome({}),apk:null,apkVersion:null as string|null,sections:{} as Record<string,boolean>,online:false};
 if(!authConfigured())return empty;
 try {
  const db=await authClient();
  const [series,tests,categories,notices,config,sections]=await Promise.all([
    db.from('sb_v1_test_series').select('*').eq('is_published',true).order('sort_order'),
    db.from('sb_v1_tests').select('*').eq('is_published',true).order('sort_order'),
    db.from('sb_v1_categories').select('name').eq('is_active',true).order('sort_order'),
    db.from('sb_v1_announcements').select('id,title,body,created_at').eq('is_published',true).order('created_at',{ascending:false}).limit(30),
    db.from('sb_v1_app_config').select('apk_download_url,latest_version_name').eq('id',1).single(),
    db.from('sb_v1_section_controls').select('section_key,enabled')
  ]);
  const sectionMap:Record<string,boolean>={};
  for(const row of (sections.data??[])) sectionMap[String(row.section_key)]=row.enabled!==false;
  return {online:![series,tests,categories,notices,config].some(r=>r.error),apk:appDownload(config.data?.apk_download_url),
    apkVersion:config.data?.latest_version_name?String(config.data.latest_version_name):null,sections:sectionMap,
    home:normalizeHome({series:series.data??[],tests:tests.data??[],categories:categories.data?.map(c=>c.name),notices:notices.data??[]})};
 } catch {return empty;}
});

export async function studentAccount(){
 const account=await currentAccount();
 if(!account||account.profile.role!=='student'||!['pending','active'].includes(account.profile.status)) return null;
 if(deviceManagementEnabled() && !(await validateCurrentDevice()))return null;
 return account;
}

export const dashboard=cache(async()=>{
 const account=await studentAccount();
 if(!account)return null;
 const {client,user,profile}=account;
 const [snapshot,history,config,sections,videoResult]=await Promise.all([
   client.rpc('sb_v1_student_home'),
   client.from('sb_v1_attempts').select('id,test_id,status,submitted_at,expires_at').eq('student_id',user.id)
    .in('status',['submitted','in_progress']).order('started_at',{ascending:false}).limit(300),
   client.from('sb_v1_app_config').select('apk_download_url,latest_version_name,support_email,support_whatsapp').eq('id',1).single(),
   client.from('sb_v1_section_controls').select('section_key,enabled'),
   client.rpc('sb_video_home')
 ]);
 if(snapshot.error||!snapshot.data||history.error)return null;
 const sectionMap:Record<string,boolean>={};
 for(const row of (sections.data??[])) sectionMap[String(row.section_key)]=row.enabled!==false;
 const days=new Set<string>(),resume:string[]=[];
 for(const a of history.data){
   if(a.submitted_at) days.add(new Date(Date.parse(a.submitted_at)+19800000).toISOString().slice(0,10));
   if(a.status==='in_progress' && Date.parse(a.expires_at)>Date.now()) resume.push(a.test_id);
 }
 let streak=0;
 const now=Date.now()+19800000;
 while(days.has(new Date(now-streak*86400000).toISOString().slice(0,10))) streak++;
 const videos:VideoHome=videoResult.data??{videos:[],catalog:[],access:[]};
 const phone=String(config.data?.support_whatsapp??'').replace(/\D/g,'');
 const email=String(config.data?.support_email??'').trim();
 return {home:normalizeHome(snapshot.data),videos,apk:appDownload(config.data?.apk_download_url),
   contacts:{phone:/^[1-9][0-9]{7,14}$/.test(phone)?phone:'',email:/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)?email:''},
   apkVersion:config.data?.latest_version_name?String(config.data.latest_version_name):null,sections:sectionMap,
   profile:{name:String(profile.display_name||user.user_metadata?.full_name||user.email?.split('@')[0]||'Student'),
     email:user.email??'',id:user.id,streak,resume}};
});
