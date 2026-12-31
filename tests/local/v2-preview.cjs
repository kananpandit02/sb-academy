// Offline browser fixture for the actual admin and student components. No server actions or env files.
const fs=require('fs'),ts=require('typescript');
const src='apps/web/app/[locale]/';
const read=p=>fs.readFileSync(p,'utf8');
const files={
 react:'react/cjs/react.production.js',
 'react/jsx-runtime':'react/cjs/react-jsx-runtime.production.js',
 'react-dom':'react-dom/cjs/react-dom.production.js',
 'react-dom/client':'react-dom/cjs/react-dom-client.production.js',
 scheduler:'scheduler/cjs/scheduler.production.js'
};
let js="const process={env:{NODE_ENV:'production'}},defs={},cache={};function require(n){n=n.replace('next/dist/compiled/','');if(cache[n])return cache[n].exports;const m=cache[n]={exports:{}};if(!defs[n])throw Error(n);defs[n](m,m.exports,require);return m.exports;}\n";
const add=(n,c)=>js+='defs['+JSON.stringify(n)+']=function(module,exports,require){\n'+c+'\n};\n';
for(const [name,file] of Object.entries(files))add(name,read('node_modules/next/dist/compiled/'+file));
for(const name of ['lucide-react','qrcode.react'])add(name,read(require.resolve(name)));
let css=read(src+'student/student.css')+'\n'+read(src+'student/series-cover.css');
for(const [name,file] of Object.entries({
 './thumbnail-preview':src+'admin-v1/thumbnail-preview.tsx',
 './student':src+'student/student.tsx','./series-cover':src+'student/series-cover.tsx','./exam':src+'student/exam.tsx',
 './admin':src+'admin-v1/admin-v1-panel.tsx','./video-manager':src+'admin-v1/video-manager.tsx','./students':src+'admin-v1/students.tsx',
 ...Object.fromEntries(['v1/student','v1/student-reports','academy-channel','video-library'].map(f=>['../../../lib/'+f,'apps/web/lib/'+f+'.ts']))
})){
 const code=ts.transpileModule(read(file).replace('Saved to Supabase','Saved in this demo only').replace('Supabase connection unavailable','Local sample data').replace('/brand/sb-aurora.svg','data:image/svg+xml;base64,'+fs.readFileSync('apps/web/public/brand/sb-aurora.svg').toString('base64')),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 add(name,code);
}
for(const n of ['students','videos']){
 css+='\n'+read(src+'admin-v1/'+n+'.module.css');
 add('./'+n+'.module.css','exports.default=new Proxy({},{get:(t,k)=>k})');
}
for(const id of ['./student.css','./series-cover.css','../login/actions','../account/document-import'])add(id,'');
add('../student/series-cover',"module.exports=require('./series-cover')");
add('./actions',"module.exports=actions;");
js+=`
const R=require('react'),root=require('react-dom/client').createRoot(document.getElementById('root'));
const logged=[],student={id:'local',name:'Demo student',email:'demo@example.invalid',unlockedSeriesIds:[],status:'active',attempts:0};
const db={series:['Algebra','Geometry','Arithmetic'].map((title,i)=>({title,id:'00000000-0000-0000-0000-00000000000'+i,category:i?'Class 7':'Class 6',isPublished:true,priceInr:i?250:0,accessType:i?'paid':'free'})),students:[student],studentsCount:1,tests:[],questions:[],notices:[],payments:[],tickets:[],auditLog:[],categories:['Class 6','Class 7'],days:[],clickSummary:[],sections:['free_tests','paid_series','leaderboard','announcements_banner','support_faq','daily_streak'].map(key=>({key,label:key,enabled:true}))};
const videos={enabled:false,terms:[],rows:[{video_id:'C51E1uIpvTk',title:'Demo lesson',status:'pending',placements:[],package_ids:[],publish_at:'2025-01-01',position:0}]};
db.tests=db.series.map(s=>({seriesId:s.id,id:s.id,title:s.title+' sample',isPublished:true,isFreeDemo:false,durationMinutes:30}));
function props(){
 const home=require('../../../lib/v1/student').normalizeHome({
  categories:db.categories,series:db.series.filter(s=>s.isPublished).map(s=>({...s,category_name:s.category,tags:[],access_type:s.accessType,price_inr:s.priceInr,duration_minutes:30})),
  tests:db.tests.map(t=>({...t,series_id:t.seriesId,is_free_demo:t.isFreeDemo,duration_minutes:30})),access:student.unlockedSeriesIds,
  notices:[{id:1,title:'Welcome',body:'Local preview',created_at:'2026-12-31'}]
 });
 for(const series of home.series)series.thumbnailPreview=require('./thumbnail-preview').previewFor(series.id);
 return structuredClone({home,contacts:{phone:db.config?.support_whatsapp??'',email:db.config?.support_email??''},online:true,profile:{...student,resume:[],streak:1},locale:document.querySelector('#lang').value,sections:Object.fromEntries(db.sections.map(s=>[s.key,s.enabled])),videos:{videos:videos.rows.filter(v=>v.status==='published'&&Date.parse(v.publish_at)<=Date.now()&&(!v.package_ids.length||v.package_ids.some(id=>home.access.includes(id)))).map(v=>({...v,id:v.video_id,packages:v.package_ids})),catalog:[],access:[]}});
}
window.fetch=async()=>({json:async()=>({status:'not_configured',message:'Offline demo'})});
const actions=new Proxy({
 checkIn:async()=>true,trackClick:async e=>logged.push(e),reloadHome:async()=>props(),loadAdmin:async()=>structuredClone(db),
 changeAdmin:async c=>{
  const s=db.series.find(s=>s.id===c.id);
  if(c.kind==='access')Object.assign(s,{accessType:c.paid?'paid':'free',priceInr:c.paid?c.price:0,isPublished:c.published});
  else if(c.kind==='grant')student.unlockedSeriesIds=c.active?[...student.unlockedSeriesIds,c.series]:student.unlockedSeriesIds.filter(id=>id!==c.series);
  else if(c.kind==='supportContacts')db.config={support_whatsapp:c.phone,support_email:c.email};
  else if(c.kind==='toggleSection')db.sections.find(v=>v.key===c.key).enabled=c.enabled;
  else return 'Unavailable in demo';
  return '';
 },
 manageVideos:async c=>{
  if(c.kind==='save'){videos.rows=videos.rows.filter(v=>v.video_id!==c.row.video_id);videos.rows.push(c.row)}
  else if(!['auto','load'].includes(c.kind))throw Error('Offline demo');
  return {...structuredClone(videos),message:c.kind==='save'?'Video saved.':''};
 }
},{get(t,k){return t[k]??(async()=>null)}});
let sequence=0;
function show(admin=false){
 const el=admin?require('./admin').default:require('./student').default;
 root.render(R.createElement(el,{key:++sequence,...(admin?{initial:structuredClone(db),locale:'en',canManageTeam:false}:props())}));
}
document.querySelector('#admin').onclick=()=>show(true);
document.querySelector('#student').onclick=()=>show(false);
document.querySelector('#lang').onchange=()=>show(false);
document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()},true);
show();
`;
const html='<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'"+';style-src '+ "'unsafe-inline'"+';script-src '+"'unsafe-inline'"+';img-src data:;form-action '+"'none'"+'"><title>SB Academy · Offline UI demo</title><style>*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif}#demo{background:#fff0c6;color:#391c06;padding:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px}#demo :is(button,select){font:inherit;background:white;color:#142145;border:1px solid #926e38;padding:8px;border-radius:8px}'+css+'</style><div id=demo><b>SB Academy · Local demo</b><button id=admin>Admin</button><button id=student>Student</button><select id=lang><option>bn</option><option>en</option><option>hi</option></select>নমুনা ডেটা · রিফ্রেশে রিসেট হবে · লগইন, পেমেন্ট ও ভিডিও প্লেব্যাক বন্ধ</div><div id=root></div><script>'+js.replaceAll('</script','<\\/script')+'</script>';
fs.writeFileSync('../SB-Academy-v2-local.html',html);
