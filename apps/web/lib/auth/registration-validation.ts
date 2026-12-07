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
 if(input.password.length<12||input.password.length>128||input.password!==input.confirm)return {ok:false,reason:'password'} as const;
 if(!levels.includes(input.level)||!['en','bn','hi'].includes(input.language)||input.consent!==true||typeof input.marketing!=='boolean')return {ok:false,reason:'profile'} as const;
 if(!Array.isArray(input.goals)||input.goals.length>5||input.goals.some(g=>!allowedGoals.includes(g)))return {ok:false,reason:'goals'} as const;
 if(input.format&&!['live','recorded','practice','all'].includes(input.format))return {ok:false,reason:'format'} as const;
 const clean=(s?:string)=>s?.trim()||null;
 const year=clean(input.year),board=clean(input.board),degree=clean(input.degree),exam=clean(input.exam),institution=clean(input.institution);
 if((year?.length??0)>80||[board,degree,exam,institution].some(s=>(s?.length??0)>160))return {ok:false,reason:'academic'} as const;
 if((input.level==='school'&&(!year||!board))||(['ug','pg'].includes(input.level)&&(!year||!board||!degree))||(input.level==='exam'&&!exam))return {ok:false,reason:'academic'} as const;
 return {ok:true,email,profile:{full_name:name,birth_date:input.dob,mobile_e164:input.mobile,academic_level:input.level,class_year:['school','ug','pg'].includes(input.level)?year:null,board_university:['school','ug','pg'].includes(input.level)?board:null,degree_specialization:['ug','pg'].includes(input.level)?degree:null,target_exam:input.level==='exam'?exam:null,institution,teaching_language:input.language,learning_goals:[...new Set(input.goals)],learning_format:input.format??'all'},marketing:input.marketing} as const;
}
