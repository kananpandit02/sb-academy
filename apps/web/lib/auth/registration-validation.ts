import {passwordValid} from './password-policy';
export type RegistrationInput = {
 email:string; password:string; confirm:string; name:string; dob:string; mobile:string;
 level:string; year?:string; board?:string; degree?:string; exam?:string; institution?:string;
 language:string; goals:string[]; format?:string; consent:boolean; marketing:boolean;
};
const levels=['school','ug','pg','exam','other'];
const allowedGoals=['concept','marks','exam','advanced','skills'];
export function validateRegistration(input:RegistrationInput, now=new Date()){
 const email=input.email.trim().toLowerCase(),name=input.name.trim();
 const birth=new Date(input.dob+'T00:00:00Z');
 const validDate=/^\d{4}-\d{2}-\d{2}$/.test(input.dob)&&Number.isFinite(birth.getTime())&&birth.toISOString().slice(0,10)===input.dob;
 if(!validDate||birth.getUTCFullYear()<1900||birth>now)return {ok:false,reason:'birth_date'} as const;
 const age=now.getUTCFullYear()-birth.getUTCFullYear()-(now.toISOString().slice(5,10)<input.dob.slice(5)?1:0);
 if(age<18)return {ok:false,reason:'guardian_required'} as const;
 if(!name||name.length>100||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||!/^\+[1-9]\d{7,14}$/.test(input.mobile))return {ok:false,reason:'contact'} as const;
 if(!passwordValid(input.password)||input.password!==input.confirm)return {ok:false,reason:'password'} as const;
 if(!levels.includes(input.level)||!['en','bn','hi'].includes(input.language)||input.consent!==true||typeof input.marketing!=='boolean')return {ok:false,reason:'profile'} as const;
 if(!Array.isArray(input.goals)||input.goals.length>5||input.goals.some(g=>!allowedGoals.includes(g)))return {ok:false,reason:'goals'} as const;
 if(input.format&&!['live','recorded','practice','all'].includes(input.format))return {ok:false,reason:'format'} as const;
 const clean=(s?:string)=>s?.trim()||null;
 const year=clean(input.year),board=clean(input.board),degree=clean(input.degree),exam=clean(input.exam),institution=clean(input.institution);
 if((year?.length??0)>80||[board,degree,exam,institution].some(s=>(s?.length??0)>160))return {ok:false,reason:'academic'} as const;
 if((input.level==='school'&&(!year||!board))||(['ug','pg'].includes(input.level)&&(!year||!board||!degree))||(input.level==='exam'&&!exam))return {ok:false,reason:'academic'} as const;
 return {ok:true,email,profile:{full_name:name,birth_date:input.dob,mobile_e164:input.mobile,academic_level:input.level,class_year:['school','ug','pg'].includes(input.level)?year:null,board_university:['school','ug','pg'].includes(input.level)?board:null,degree_specialization:['ug','pg'].includes(input.level)?degree:null,target_exam:input.level==='exam'?exam:null,institution,teaching_language:input.language,learning_goals:[...new Set(input.goals)],learning_format:input.format??'all'},marketing:input.marketing} as const;
}

/** Validate untrusted transport data before invoking the typed validator. */
export function parseRegistration(raw:unknown):RegistrationInput|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const p=raw as Record<string,unknown>;
 const required=['email','password','confirm','name','dob','mobile','level','language'] as const;
 const optional=['year','board','degree','exam','institution','format'] as const;
 if(required.some(k=>typeof p[k]!=='string'||(p[k] as string).length>254))return null;
 if(optional.some(k=>p[k]!==undefined&&(typeof p[k]!=='string'||(p[k] as string).length>160)))return null;
 if(typeof p.consent!=='boolean'||typeof p.marketing!=='boolean'||!Array.isArray(p.goals)||p.goals.length>5||p.goals.some(g=>typeof g!=='string'||g.length>20))return null;
 const result:Record<string,unknown>={consent:p.consent,marketing:p.marketing,goals:p.goals};
 for(const k of required)result[k]=p[k];
 for(const k of optional)if(p[k]!==undefined)result[k]=p[k];
 return result as RegistrationInput;
}
