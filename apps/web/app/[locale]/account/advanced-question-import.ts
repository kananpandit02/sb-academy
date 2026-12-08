import {validateAdvancedQuestion,type AdvancedQuestion} from '../../../lib/learning/advanced-question';
import {parseQuestionCsv} from './question-import';
import {validateQuestionBank} from '../../../lib/learning/question-bank-validation';
type ImportDraft={questions:AdvancedQuestion[];source:'structured'|'extracted';warnings:string[]};
export async function importAdvancedQuestions(file:File):Promise<ImportDraft>{
 if(!file.size||file.size>2000000)throw Error('Choose a nonempty document of at most 2 MB.');
 const ext=file.name.toLowerCase().split('.').pop();
 let raw:unknown;let source:ImportDraft['source']='structured';
 if(ext==='json'){
 raw=JSON.parse(await file.text());
 if(!Array.isArray(raw)||!raw.length||raw.length>100)throw Error('JSON must contain 1–100 version 1 advanced questions.');
 if(raw.some(q=>q&&typeof q==='object'&&'version' in q)){
 const issues=raw.flatMap((q,i)=>validateAdvancedQuestion(q).map(e=>'Question '+(i+1)+': '+e));
 if(issues.length)throw Error(issues.slice(0,12).join('; '));
 const questions=raw.map(q=>({version:1 as const,kind:q.kind,prompt:q.prompt,marks:q.marks,negativeMarks:q.negativeMarks,math:q.math===true,...(q.options!==undefined?{options:[...q.options]}:{}),...(q.kind!=='written'?{answerKey:q.kind==='matching'?{right:[...q.answerKey.right],pairs:[...q.answerKey.pairs]}:q.kind==='numeric'?{value:q.answerKey.value,tolerance:q.answerKey.tolerance}:q.answerKey}:{}),...(['multiple','matching'].includes(q.kind)?{partialCredit:q.partialCredit===true}:{})}));
 return {questions,source,warnings:['Review all answer keys, marks and question wording before saving.']};
 }
 }else if(ext==='csv'){raw=parseQuestionCsv(await file.text());}
 else if(ext==='xlsx'||ext==='docx'||ext==='pdf'){
 raw=await (await import('./document-import')).importDocument(file);
 if(ext==='docx'||ext==='pdf')source='extracted';
 }else throw Error('Supported files: JSON, CSV, XLSX, DOCX and text PDF.');
 const checked=validateQuestionBank(raw);
 if(!checked.ok)throw Error(checked.issues.slice(0,12).map(x=>'Question '+(x.index+1)+': '+x.field+' ('+x.code+')').join('; '));
 const questions:AdvancedQuestion[]=checked.questions.map(q=>q.options.length?{version:1,kind:'single',prompt:q.prompt,marks:q.marks,negativeMarks:0,options:q.options,answerKey:q.correct}:{version:1,kind:'written',prompt:q.prompt,marks:q.marks,negativeMarks:0});
 return {questions,source,warnings:source==='extracted'?['Text extraction only: every nonempty paragraph or extracted line is a written-question draft worth one mark. Correct boundaries, equations, question types and marks manually. No OCR or inferred answer keys.']:['Legacy structured format converted to single-answer or written questions. Review answer keys and marks before saving.']};
}
