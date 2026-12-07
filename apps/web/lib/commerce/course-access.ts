export type CourseAccessModel='free'|'freemium'|'premium';
export function courseAccessModel(value:unknown,isFree:unknown):CourseAccessModel|null{
 if(value==='free'&&isFree===true)return 'free';
 if((value==='freemium'||value==='premium')&&isFree===false)return value;
 if(value===undefined||value===null)return isFree===true?'free':isFree===false?'premium':null;
 return null;
}
export function canUseFreeEnrollment(model:CourseAccessModel|null){return model==='free';}
export function validPricePaise(value:unknown):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=1&&value<=1000000000;}
