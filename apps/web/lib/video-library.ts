export type Placement = {grade:string;category:string;chapter:string};
export type Lesson = {id:string;title:string;placements:Placement[];packages:string[]};
export type VideoHome = {
  videos:Lesson[];
  catalog:{id:string;count:number;days:number}[];
  access:{package_id:string;expires_at:string|null}[];
};
export type VideoRow = Omit<Lesson,'id'|'packages'> & {
  video_id:string; status:'pending'|'hidden'|'published'|'removed';
  publish_at:string; package_ids:string[]; position:number;
};
export function youtubeId(input:string,playlist=false){
  let value=input.trim();
  try {
    const u=new URL(value);
    const host=u.hostname.replace(/^(www|m|music)\./,'');
    if(u.protocol!=='https:'||!['youtube.com','youtu.be'].includes(host))return '';
    value=playlist ? u.searchParams.get('list')||'' :
      host==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/)?.[2]||'';
  }catch{/* A bare ID is also allowed. */}
  return (playlist?/^PL[\w-]{32}$/:/^[\w-]{11}$/).test(value)?value:'';
}
export function validVideo(v:VideoRow){
  return typeof v?.video_id==='string' && !!v.video_id && youtubeId(v.video_id)===v.video_id &&
    typeof v.title==='string' && !!v.title.trim() && v.title.length<=200 &&
    ['pending','hidden','published','removed'].includes(v.status) &&
    Array.isArray(v.package_ids) && v.package_ids.length<=100 &&
    new Set(v.package_ids).size===v.package_ids.length &&
    v.package_ids.every(id=>typeof id==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) &&
    Number.isSafeInteger(v.position) && v.position>=0 && v.position<=2147483647 &&
    Number.isFinite(Date.parse(v.publish_at)) && Array.isArray(v.placements) && v.placements.length<=30 &&
    (v.status!=='published'||v.placements.length>0) &&
    v.placements.every(p=>[p?.grade,p?.category,p?.chapter].every(x=>typeof x==='string'&&!!x.trim()&&x.length<=80));
}
export function groupLessons(videos:Lesson[]){
  const groups=new Map<string,Lesson[]>();
  for(const v of videos) for(const p of v.placements){
    const key=[p.grade,p.category,p.chapter].join(' › ');
    const list=groups.get(key)??[];
    if(!list.includes(v))list.push(v);
    groups.set(key,list);
  }
  return groups;
}
