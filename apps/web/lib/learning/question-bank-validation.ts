// Validation for the existing MCQ/written question storage contract.
// Advanced question types require a separate versioned database contract.
export type BankQuestion={prompt:string;marks:number;options:string[];correct:number|null};
export type BankIssue={index:number;field:'collection'|'prompt'|'marks'|'options'|'correct'|'question';code:string};
export type BankValidation={ok:true;questions:BankQuestion[];totalMarks:number}|{ok:false;issues:BankIssue[]};
export function validateQuestionBank(input:unknown):BankValidation{
 if(!Array.isArray(input)||input.length<1||input.length>100)return {ok:false,issues:[{index:-1,field:'collection',code:'count'}]};
 const issues:BankIssue[]=[],questions:BankQuestion[]=[];
 let totalMarks=0;
 for(let i=0;i<input.length;i++){
 const q=input[i];const issue=(field:BankIssue['field'],code:string)=>issues.push({index:i,field,code});
 if(!q||typeof q!=='object'||Array.isArray(q)){issue('question','invalid');continue;}
 const start=issues.length;
 if(typeof q.prompt!=='string'||q.prompt.trim().length<1||q.prompt.trim().length>5000)issue('prompt','length');
 if(!Number.isSafeInteger(q.marks)||q.marks<1||q.marks>100)issue('marks','range');
 if(!Array.isArray(q.options)||![0,4].includes(q.options.length))issue('options','count');
 else{
 if(q.options.some((v:unknown)=>typeof v!=='string'||v.trim().length<1||v.trim().length>1000))issue('options','length');
 else if(new Set(q.options.map((v:string)=>v.trim().normalize('NFC').toLowerCase())).size!==q.options.length)issue('options','duplicate');
 if(q.options.length===4&&(!Number.isSafeInteger(q.correct)||q.correct<0||q.correct>3))issue('correct','range');
 if(q.options.length===0&&q.correct!==null&&q.correct!==undefined)issue('correct','written_key');
 }
 if(issues.length===start){questions.push({prompt:q.prompt.trim(),marks:q.marks,options:q.options.map((v:string)=>v.trim()),correct:q.options.length?q.correct:null});totalMarks+=q.marks;}
 }
 if(issues.length)return {ok:false,issues};
 if(new TextEncoder().encode(JSON.stringify(questions)).length>900000)return {ok:false,issues:[{index:-1,field:'collection',code:'size'}]};
 return {ok:true,questions,totalMarks};
}
