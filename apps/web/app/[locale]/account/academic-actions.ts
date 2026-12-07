'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {revalidatePath} from 'next/cache';
import {isLocale} from '@sb/i18n';
type Result={ok:boolean};
const fail:Result={ok:false};
function value(form:FormData,key:string,max:number){const v=form.get(key);return typeof v==='string'&&v.length<=max?v.trim():null;}
export async function createCourse(locale:string,form:FormData):Promise<Result>{
 if(!isLocale(locale))return fail;
 const title=value(form,'title',200),description=value(form,'description',10000),level=value(form,'level',100),language=value(form,'language',2);
 if(!title||description===null||!level||!language||!['en','bn','hi'].includes(language))return fail;
 try{const a=await privilegedAccount(['educator']);if(!a)return fail;
 const {error,data}=await a.client.rpc('create_educator_course',{p_title:title,p_description:description,p_level:level,p_locale:language});
 if(error||typeof data!=='string')return fail;
 revalidatePath('/'+locale+'/account');return {ok:true};}catch{return fail;}
}
export async function createBatch(locale:string,form:FormData):Promise<Result>{
 if(!isLocale(locale))return fail;
 const course=value(form,'course',36),title=value(form,'title',200),raw=value(form,'capacity',3);
 if(!course||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(course)||!title||raw===null)return fail;
 const capacity=raw===''?null:Number(raw);
 if(capacity!==null&&(!/^\d+$/.test(raw)||!Number.isInteger(capacity)||capacity<1||capacity>500))return fail;
 try{const a=await privilegedAccount(['educator']);if(!a)return fail;
 const {error,data}=await a.client.rpc('create_educator_batch',{p_course:course,p_title:title,p_capacity:capacity});
 if(error||typeof data!=='string')return fail;
 revalidatePath('/'+locale+'/account');return {ok:true};}catch{return fail;}
}

function courseId(form:FormData){const id=value(form,'course',36);return id&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)?id:null;}
export async function updateCourse(locale:string,form:FormData):Promise<Result>{
 if(!isLocale(locale))return fail;
 const id=courseId(form),title=value(form,'title',200),description=value(form,'description',10000),level=value(form,'level',100),language=value(form,'language',2);
 if(!id||!title||description===null||!level||!language||!['en','bn','hi'].includes(language))return fail;
 try{const a=await privilegedAccount(['educator']);if(!a)return fail;
 const {error,data}=await a.client.rpc('update_educator_course',{p_course:id,p_title:title,p_description:description,p_level:level,p_locale:language});
 if(error||data!==id)return fail;revalidatePath('/'+locale+'/account');return {ok:true};}catch{return fail;}
}
export async function publishCourse(locale:string,form:FormData):Promise<Result>{
 if(!isLocale(locale)||form.get('confirm')!=='yes')return fail;
 const id=courseId(form);if(!id)return fail;
 try{const a=await privilegedAccount(['educator']);if(!a)return fail;
 const {error,data}=await a.client.rpc('publish_educator_course',{p_course:id});
 if(error||data!==id)return fail;revalidatePath('/'+locale+'/account');return {ok:true};}catch{return fail;}
}
