'use server';

import type {Progress, Student} from '../../../lib/v1/student-reports';
import {currentAccount} from '../../../lib/auth/server';
import {channelId,parseFeed} from '../../../lib/video-feed';
import {validVideo,youtubeId,type VideoRow} from '../../../lib/video-library';
import {SB_V1_TABLES as tables} from '../../../lib/v1/sb-v1-contract';

async function staff() {
  const account = await currentAccount();
  if (!account || account.claims.aal !== 'aal2') return null;
  const {data, error} = await account.client.rpc('sb_v1_is_admin');
  return !error && data === true ? account.client : null;
}

export async function manageVideos(command:
  | {kind:'load'|'auto'|'sync'}
  | {kind:'toggle';enabled:boolean}
  | {kind:'playlist';id:string}
  | {kind:'terms';id:string;days:number}
  | {kind:'extend';id:string;student:string;until:string}
  | {kind:'save';row:VideoRow;create:boolean}) {
  const db=await staff();
  if(!db)throw Error('Admin access required');
  const table='sb_video_library';
  const setting=await db.from('sb_video_sync').select('enabled').eq('id',true).single();
  if(setting.error)throw Error('Video settings unavailable');
  let enabled=Boolean(setting.data.enabled);
  let message='';
  if(command.kind==='terms'||command.kind==='extend'){
    const pkg=await db.from(tables.testSeries).select('id').eq('id',command.id).eq('access_type','paid').single();
    if(pkg.error)throw Error('Invalid package');
    if(command.kind==='terms'){
      if(![0,30,90,365].includes(command.days))throw Error('Invalid term');
      const saved=await db.from('sb_video_terms').insert({series_id:command.id,days:command.days});
      if(saved.error)throw Error('Could not save package duration');
      message='Video duration saved for future purchases and grants.';
    }else{
      if(!(Date.parse(command.until)>Date.now()))throw Error('Choose a future date');
      const saved=await db.from('sb_video_extensions').upsert({
        series_id:command.id,student_id:command.student,until_at:command.until
      });
      if(saved.error)throw Error('Could not extend access');
      message='Extension saved. This only affects active, time-limited video access.';
    }
  }
  if(command.kind==='toggle'&&typeof command.enabled==='boolean'){
    const result=await db.from('sb_video_sync').update({enabled:command.enabled}).eq('id',true).select().single();
    if(result.error)throw Error('Settings unavailable');
    enabled=command.enabled;
  }
  if(command.kind==='save'){
    const v=command.row;
    if(!validVideo(v))throw Error('Invalid video');
    if(v.package_ids.length){
      const series=await db.from(tables.testSeries).select('id').in('id',v.package_ids).eq('access_type','paid');
      if(series.error||series.data.length!==v.package_ids.length)throw Error('Invalid package');
    }
    const fields={title:v.title.trim(),placements:v.placements.map(p=>({
      grade:p.grade.trim(),category:p.category.trim(),chapter:p.chapter.trim()
    })),position:v.position,status:v.status,publish_at:v.publish_at,package_ids:v.package_ids};
    const result=await (command.create
      ? db.from(table).insert({...fields,video_id:v.video_id})
      : db.from(table).update(fields).eq('video_id',v.video_id)).select('video_id').single();
    if(result.error)throw Error('Could not save video');
    message='Video saved.';
  }
  if(command.kind==='sync'||(command.kind==='auto'&&enabled)||command.kind==='playlist'){
    try {
      const list=command.kind==='playlist'?youtubeId(command.id,true):'';
      if(command.kind==='playlist'&&!list)throw Error('Invalid playlist');
      const query=list?'playlist_id='+list:'channel_id='+channelId;
      const res=await fetch('https://www.youtube.com/feeds/videos.xml?'+query,
        {cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(!res.ok)throw Error('Feed unavailable');
      const videos=parseFeed(await res.text(),list);
      let added=0;
      for(let i=0;i<videos.length;i+=200){
        const result=await db.from(table).upsert(videos.slice(i,i+200),
          {onConflict:'video_id',ignoreDuplicates:true,defaultToNull:false}).select('video_id');
        if(result.error)throw Error('Import failed');
        added+=result.data.length;
      }
      message=added+' new videos added to Pending.';
    }catch{
      message=command.kind==='playlist'?'Check that this is a public playlist on the academy channel. You can also add individual links.':'Channel sync failed. Try again later.';
    }
  }
  const rows:VideoRow[]=[];
  for(let i=0;;i+=500){
    const page=await db.from(table).select('*').order('created_at',{ascending:false}).order('video_id').range(i,i+499);
    if(page.error)throw Error('Library unavailable');
    rows.push(...page.data);
    if(page.data.length<500)break;
  }
  const terms=await db.from('sb_video_terms').select('series_id,days').order('starts_at',{ascending:false});
  if(terms.error)throw Error('Terms unavailable');
  return {rows,enabled,message,terms:terms.data as {series_id:string;days:number}[]};
}

export async function loadAdmin() {
  const db = await staff();
  if (!db) return null;
  // PostgREST caps responses. Fetch each table in stable pages to avoid truncated totals.
  async function rows(name: string) {
    const all = [];
    for (let start = 0; ; start += 500) {
      const query = name === 'roster' ? db!.rpc('sb_v1_directory') : db!.from(name).select('*');
      const {data,error} = await query.order('id').range(start, start + 499);
      if (error || !data) throw new Error('Could not load staff data');
      all.push(...data);
      if (data.length < 500) return all;
    }
  }
  const [series,tests,questions,payments,users,access,attempts,tickets,categories,notices,settings,config,log] =
    await Promise.all([tables.testSeries,tables.tests,tables.questions,tables.paymentSubmissions,
      'roster',tables.entitlements,tables.attempts,tables.supportTickets,tables.categories,
      tables.announcements,tables.paymentSettings,tables.appConfig,tables.auditLog].map(rows));
  const [sectionRes, clickRes] = await Promise.all([
    db.from(tables.sectionControls).select('section_key,label,enabled,sort_order').order('sort_order'),
    db.rpc('sb_v1_click_summary', {p_days: 7}),
  ]);
  const sections = (sectionRes.data ?? []).map((s: {section_key:string;label:string;enabled:boolean}) => ({
    key: s.section_key, label: s.label, enabled: Boolean(s.enabled),
  }));
  const clickSummary = (Array.isArray(clickRes.data) ? clickRes.data : []).map(
    (c: {event_key:string;total_clicks:number;web_clicks:number;android_clicks:number}) => ({
      eventKey: c.event_key,
      total: Number(c.total_clicks) || 0,
      web: Number(c.web_clicks) || 0,
      android: Number(c.android_clicks) || 0,
    })
  );
  const people = new Map(users.map(u => [u.id,u]));
  const titles = new Map(series.map(s => [s.id,s.title]));
  const recent = (a: {created_at:string}, b: {created_at:string}) => b.created_at.localeCompare(a.created_at);
  const totals = new Map<string,{count:number,correct:number,total:number}>();
  const days = Array.from({length:7}, (_,i) => {
    const day = new Date(Date.now() - (6-i)*86400000).toISOString().slice(0,10);
    return {day, count:0};
  });
  for (const a of attempts) {
    const day = days.find(d => d.day === a.started_at.slice(0,10));
    if (day) day.count++;
    if (a.status !== 'submitted') continue;
    const t = totals.get(a.student_id) ?? {count:0,correct:0,total:0};
    t.count++;
    t.correct += a.correct_count;
    t.total += a.correct_count + a.wrong_count + a.skipped_count;
    totals.set(a.student_id,t);
  }
  return {
    capturedAt:Date.now(), days, settings:settings[0] ?? null, config:config[0] ?? null,
    series: series.sort(recent).map(s => ({id:s.id,title:s.title,category:s.category_name,
      accessType:s.access_type,priceInr:s.price_inr,hasFreeDemo:s.has_free_demo,isPublished:s.is_published})),
    tests: tests.sort(recent).map(t => ({id:t.id,title:t.title,seriesId:t.series_id,durationMinutes:t.duration_minutes,
      positiveMarks:t.positive_marks,negativeMarks:t.negative_marks,isPublished:t.is_published,
      solutions:t.solutions_released,isFreeDemo:t.is_free_demo,leaderboardReleased:t.leaderboard_released,scheduledStart:t.scheduled_start_at})),
    questions: questions.map(q => ({id:q.id,testId:q.test_id,topic:q.topic,prompt:q.prompt,options:q.options,
      correctIndex:q.correct_index,explanation:q.explanation})),
    payments: payments.sort(recent).map(p => ({id:p.id,studentId:p.student_id,studentName:people.get(p.student_id)?.name,
      studentEmail:people.get(p.student_id)?.email,seriesId:p.series_id,seriesTitle:titles.get(p.series_id),amountInr:p.amount_inr,
      utrNumber:p.utr_number,submittedAt:p.created_at,status:p.status,adminNote:p.admin_note,screenshotLabel:'Private receipt'})),
    students: users.map((u):Student => {
      const t = totals.get(u.id);
      return {id:u.id,name:u.name,email:u.email ?? '',joinedAt:u.joined_at,locale:u.locale,blocked:u.blocked,status:u.profile_status,
        lastSeen:u.last_seen,lastLogin:u.last_login,lastActive:u.last_active,attempts:t?.count ?? 0,
        avgAccuracy:t?.total ? Math.round(100*t.correct/t.total) : null,
        unlockedSeriesIds:access.filter(e=> e.student_id===u.id && e.is_active).map(e=>e.series_id)};
    }),
    tickets: tickets.sort(recent).map(t => ({id:t.id,studentId:t.student_id,studentName:people.get(t.student_id)?.name,
      studentEmail:people.get(t.student_id)?.email,category:t.category,message:t.message,
      createdAt:t.created_at,status:t.status,adminReply:t.admin_reply})),
    categories: categories.filter(c=>c.is_active).map(c=>String(c.name)),
    notices: notices.sort(recent).map(n=>({id:n.id,title:n.title,body:n.body,createdAt:n.created_at})),
    auditLog: log.sort(recent).map(a=>({id:a.id,action:a.action,detail:a.detail,actor:a.actor_id,at:a.created_at})),
    sections,
    clickSummary,
  };
}

export async function proofUrl(id: string) {
  const db = await staff();
  if (!db) return null;
  const {data} = await db.from(tables.paymentSubmissions).select('screenshot_path,student_id').eq('id',id).single();
  if (!data || !data.screenshot_path.startsWith(data.student_id+'/')) return null;
  const signed = await db.storage.from('payment-proofs').createSignedUrl(data.screenshot_path,60);
  return signed.data?.signedUrl ?? null;
}

// Refresh only the directory while the staff tab is visible. No questions or payment data.
export async function checkIns() {
  const db=await staff();
  if(!db) return null;
  const students:Pick<Student,'id'|'lastLogin'|'lastSeen'|'lastActive'|'blocked'|'status'>[]=[];
  for(let start=0; ;start+=500) {
    const {data,error}=await db.rpc('sb_v1_directory').select('id,last_login,last_seen,last_active,blocked,profile_status')
      .order('id').range(start,start+499);
    if(error || !Array.isArray(data)) throw new Error('Presence unavailable');
    for(const row of data) students.push({id:row.id,lastLogin:row.last_login,lastSeen:row.last_seen,
      lastActive:row.last_active,blocked:row.blocked,status:row.profile_status});
    if(data.length<500) return {students,at:Date.now()};
  }
}

export async function studentReport(id:string):Promise<Progress|null> {
  const db=await staff();
  if(!db) return null;
  const {data,error}=await db.rpc('sb_v1_report',{p_student:id});
  return error ? null : data;
}

type Change =
 | {kind:'block',id:string,blocked:boolean}
 | {kind:'payment',id:string,approve:boolean,note:string}
 | {kind:'series',title:string,category:string}
 | {kind:'editSeries',id:string,title:string,category:string}
 | {kind:'deleteSeries',id:string}
 | {kind:'access',id:string,price:number,paid:boolean,published:boolean}
 | {kind:'test',series:string,title:string,minutes:number,positive?:number,negative?:number}
 | {kind:'editTest',id:string,title:string,minutes:number,positive:number,negative:number}
 | {kind:'deleteTest',id:string}
 | {kind:'solutions',id:string,enabled:boolean}
 | {kind:'publish',id:string,published:boolean,demo:boolean,leaderboard:boolean}
 | {kind:'question',test:string,prompt:string,topic:string,options:string[],correct:number,explanation:string}
 | {kind:'editQuestion',id:string,prompt:string,topic:string,options:string[],correct:number,explanation:string}
 | {kind:'bulkQuestions',test:string,items:Array<{topic:string,prompt:string,options:string[],correct:number,explanation:string}>}
 | {kind:'deleteQuestion',id:string}
 | {kind:'ticket',id:string,reply:string}
 | {kind:'category',name:string}
 | {kind:'notice',title:string,body:string}
 | {kind:'deleteNotice',id:string}
 | {kind:'toggleSection',key:string,enabled:boolean}
 | {kind:'supportContacts',email:string,phone:string}
 | {kind:'grant',student:string,series:string,active:boolean}
 | {kind:'upi',upi:string,name:string,window:string}
 | {kind:'version',version:string,minimum:number,url:string};

export async function changeAdmin(c:Change) {
  const db = await staff();
  if (!db) return 'Sign in as an administrator and verify MFA.';
  const invalid = 'Please check the form fields.';
  const failed = 'Could not save. Check permissions, duplicate entries and draft status.';
  const saved = ({data,error}:{data:unknown,error:unknown}) => error || !data ? failed : '';
  switch(c.kind) {
    case 'block':
      if (typeof c.blocked!=='boolean') return invalid;
      return saved(await db.rpc('sb_v1_set_block',{p_student:c.id,p_block:c.blocked}));
    case 'payment':
      if (typeof c.approve !== 'boolean') return invalid;
      return saved(await db.rpc('sb_v1_review_payment',{p_submission_id:c.id,p_approve:c.approve,p_note:c.note.trim() || null}));
    case 'series':
      if (!c.title.trim() || !c.category.trim()) return invalid;
      return saved(await db.from(tables.testSeries).insert({title:c.title.trim(),category_name:c.category}).select('id').single());
    case 'editSeries':
      if (!c.title.trim() || !c.category.trim()) return invalid;
      return saved(await db.from(tables.testSeries).update({title:c.title.trim(),category_name:c.category}).eq('id',c.id).select('id').single());
    case 'deleteSeries':
      return saved(await db.from(tables.testSeries).delete().eq('id',c.id).select('id').single());
    case 'access':
      if (c.paid && (!Number.isSafeInteger(c.price) || c.price<1)) return 'Enter a positive price for a paid series.';
      return saved(await db.from(tables.testSeries).update({price_inr:c.paid?c.price:0,
        access_type:c.paid?'paid':'free',is_published:c.published}).eq('id',c.id).select('id').single());
    case 'test': {
      if (!c.title.trim() || !c.series || !Number.isInteger(c.minutes) || c.minutes<1 || c.minutes>1440) return invalid;
      const pos = typeof c.positive==='number' && c.positive>=0 ? c.positive : 4;
      const neg = typeof c.negative==='number' && c.negative>=0 ? c.negative : 1;
      return saved(await db.from(tables.tests).insert({series_id:c.series,title:c.title.trim(),duration_minutes:c.minutes,positive_marks:pos,negative_marks:neg}).select('id').single());
    }
    case 'editTest':
      if (!c.title.trim() || !Number.isInteger(c.minutes) || c.minutes<1 || c.minutes>1440 || c.positive<0 || c.negative<0) return invalid;
      return saved(await db.from(tables.tests).update({title:c.title.trim(),duration_minutes:c.minutes,positive_marks:c.positive,negative_marks:c.negative}).eq('id',c.id).select('id').single());
    case 'deleteTest':
      return saved(await db.from(tables.tests).delete().eq('id',c.id).select('id').single());
    case 'solutions':
      if(typeof c.enabled!=='boolean')return invalid;
      return saved(await db.from(tables.tests).update({solutions_released:c.enabled}).eq('id',c.id).select('id').single());
    case 'publish':
      if (c.published) {
        const q = await db.from(tables.questions).select('id').eq('test_id',c.id).limit(1);
        if (!q.data?.length) return 'Add questions before publishing.';
      }
      return saved(await db.from(tables.tests).update({is_published:c.published,
        is_free_demo:c.demo,leaderboard_released:c.leaderboard}).eq('id',c.id).select('id').single());
    case 'question':
      if (!c.test || !c.prompt.trim() || c.options.length!==4 || c.options.some(o=>!o.trim())) return invalid;
      return saved(await db.from(tables.questions).insert({test_id:c.test,topic:c.topic,prompt:c.prompt,
        options:c.options,correct_index:c.correct,explanation:c.explanation}).select('id').single());
    case 'editQuestion':
      if (!c.prompt.trim() || c.options.length!==4 || c.options.some(o=>!o.trim())) return invalid;
      return saved(await db.from(tables.questions).update({topic:c.topic.trim()||'General',prompt:c.prompt.trim(),
        options:c.options,correct_index:c.correct,explanation:c.explanation.trim()}).eq('id',c.id).select('id').single());
    case 'bulkQuestions': {
      if (!c.test || !Array.isArray(c.items) || !c.items.length || c.items.length > 100) return invalid;
      const rows = c.items
        .filter(q => q.prompt?.trim())
        .map(q => ({
          test_id: c.test,
          topic: q.topic?.trim() || 'General',
          prompt: q.prompt.trim(),
          options: q.options?.length === 4 ? q.options : ['Option A','Option B','Option C','Option D'],
          correct_index: Number.isInteger(q.correct) && q.correct >= 0 && q.correct <= 3 ? q.correct : 0,
          explanation: q.explanation?.trim() || '',
        }));
      if (!rows.length) return invalid;
      const res = await db.from(tables.questions).insert(rows).select('id');
      return saved(res);
    }
    case 'deleteQuestion':
      return saved(await db.from(tables.questions).delete().eq('id',c.id).select('id').single());
    case 'ticket':
      if (!c.reply.trim()) return invalid;
      return saved(await db.from(tables.supportTickets).update({status:'resolved',admin_reply:c.reply.trim()})
        .eq('id',c.id).eq('status','open').select('id').single());
    case 'category':
      if (!c.name.trim()) return invalid;
      return saved(await db.from(tables.categories).insert({name:c.name.trim(),slug:crypto.randomUUID()}).select('id').single());
    case 'notice':
      if (!c.title.trim() || !c.body.trim()) return invalid;
      return saved(await db.from(tables.announcements).insert({title:c.title,body:c.body}).select('id').single());
    case 'deleteNotice':
      return saved(await db.from(tables.announcements).delete().eq('id',c.id).select('id').single());
    case 'supportContacts': {
      const email=c.email.trim(),phone=c.phone.trim().replace(/^\+/,'');
      if((email&&!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email))||(phone&&!/^[1-9][0-9]{7,14}$/.test(phone))) return invalid;
      return saved(await db.from(tables.appConfig).update({support_whatsapp:phone||null,support_email:email||null}).eq('id',1).select('id').single());
    }
    case 'toggleSection':
      if (!c.key.trim() || typeof c.enabled !== 'boolean') return invalid;
      return saved(await db.from(tables.sectionControls).update({enabled:c.enabled,updated_at:new Date().toISOString()}).eq('section_key',c.key).select('section_key').single());
    case 'grant': {
      const existing = await db.from(tables.entitlements).select('id').eq('student_id',c.student).eq('series_id',c.series).maybeSingle();
      if (existing.error) return failed;
      if (existing.data) return saved(await db.from(tables.entitlements).update({is_active:c.active}).eq('id',existing.data.id).select('id').single());
      if (!c.active) return failed;
      return saved(await db.from(tables.entitlements).insert({student_id:c.student,series_id:c.series,source:'admin_grant',is_active:true}).select('id').single());
    }
    case 'upi':
      if (!/^[\w.-]{2,128}@[\w.-]{2,64}$/.test(c.upi.trim()) || !c.name.trim() || c.name.length>100) return invalid;
      return saved(await db.from(tables.paymentSettings).upsert({id:1,upi_id:c.upi.trim(),payee_name:c.name.trim(),verification_window:c.window}).select('id').single());
    case 'version':
      if (!c.version.trim() || !Number.isInteger(c.minimum) || c.minimum<1 || (c.url && !/^https:\/\//.test(c.url)) || (c.minimum>1 && !c.url)) return invalid;
      return saved(await db.from(tables.appConfig).upsert({id:1,min_version_code:c.minimum,latest_version_name:c.version,apk_download_url:c.url||null}).select('id').single());
    default: return invalid;
  }
}
