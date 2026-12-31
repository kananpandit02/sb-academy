export type Series={id:string;title:string;description:string;category_name:string;tags:string[];price_inr:number;access_type:'free'|'paid';duration_minutes:number};
export type Paper={id:string;series_id:string;title:string;duration_minutes:number;is_free_demo:boolean;leaderboard_released:boolean;solutions_released:boolean;positive_marks:number;negative_marks:number};
export type Result={id:string;test_id:string;score:number;correct_count:number;wrong_count:number;skipped_count:number;duration_seconds:number};
export type Payment={id:string;series_id:string;amount_inr:number;utr_number:string;admin_note:string|null;status:string;created_at:string};
export type Home={
 categories:string[];series:Series[];tests:Paper[];results:Result[];access:string[];
 settings:{upi_id:string;payee_name:string;instructions:string;verification_window:string}|null;
 payments:Payment[];notices:{id:string;title:string;body:string;created_at:string}[];
 bookmarks:string[];tickets:{category:string;message:string;admin_reply:string|null;created_at:string}[];
};
export type Question={id:string;prompt:string;topic:string;options:string[];image_url?:string};
export type Solution=Question & {correct:number;chosen:number|null;explanation:string};
export type Attempt={attempt_id:string;seconds_left:number;questions:Question[];positive_marks:number;negative_marks:number};
export type Rank={rank:number;display_name:string;score:number;duration_seconds:number;mine:boolean};

export function normalizeHome(data:Partial<Home>):Home {
 return {categories:data.categories??[],series:data.series??[],tests:data.tests??[],results:data.results??[],
  access:data.access??[],payments:data.payments??[],settings:data.settings??null,notices:data.notices??[],
  bookmarks:data.bookmarks??[],tickets:data.tickets??[]};
}
export function available(home:Home,s:Series) {
 return s.access_type==='free'||home.access.includes(s.id);
}
export function canStart(home:Home,s:Series,test:Paper){
 return test.series_id===s.id && (available(home,s)||test.is_free_demo);
}
export function accuracy(r:Result){
 return Math.round(100*r.correct_count/Math.max(1,r.correct_count+r.wrong_count+r.skipped_count));
}
export function formatTime(sec:number) {
 const value=Math.max(0,Math.floor(sec));
 return [Math.floor(value/60),value%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function validAnswers(value:unknown) {
 if(!value||typeof value!=='object'||Array.isArray(value)) return false;
 return Object.entries(value).every(([key,v])=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)&&Number.isInteger(v)&&v>=0&&v<6);
}
export function appDownload(url:unknown) {
 return typeof url==='string' && /^https:\/\/github\.com\/kananpandit02\/sb-academy\/releases\/download\/[\w.-]+\/[\w.-]+\.apk$/.test(url) ? url : null;
}
