'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {validateAdvancedQuestion} from '../../../lib/learning/advanced-question';
import {revalidatePath} from 'next/cache';
export async function createAdvancedQuestionCollection(locale:string,title:unknown,questions:unknown):Promise<string|null>{
 if(process.env.NODE_ENV==='production'||process.env.ADVANCED_QUESTION_PILOT!=='true'||!isLocale(locale)||typeof title!=='string'||title.trim().length<1||title.trim().length>200||!Array.isArray(questions)||questions.length<1||questions.length>100)return null;
 try{
 if(new TextEncoder().encode(JSON.stringify(questions)).length>900000)return null;
 if(questions.some(q=>validateAdvancedQuestion(q).length>0||Math.abs(q.marks*100-Math.round(q.marks*100))>1e-8||Math.abs(q.negativeMarks*100-Math.round(q.negativeMarks*100))>1e-8))return null;
 const a=await privilegedAccount(['educator']);if(!a)return null;
 // Build a fresh allowlisted payload; never persist unrelated client fields.
 const clean=questions.map(q=>({version:1,kind:q.kind,prompt:q.prompt.trim(),marks:q.marks,negativeMarks:q.negativeMarks,...(q.options!==undefined?{options:q.options}:{}),...(q.kind!=='written'?{answerKey:q.kind==='numeric'?{value:q.answerKey.value,tolerance:q.answerKey.tolerance}:q.kind==='matching'?{right:q.answerKey.right,pairs:q.answerKey.pairs}:q.answerKey}:{}),...(['multiple','matching'].includes(q.kind)?{partialCredit:q.partialCredit===true}:{}),math:q.math===true}));
 const {data,error}=await a.client.rpc('create_advanced_question_set',{p_title:title.trim(),p_questions:clean});
 if(error||typeof data!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data))return null;
 revalidatePath('/'+locale+'/account');return data;
 }catch{return null;}
}
