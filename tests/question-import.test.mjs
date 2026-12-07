import test from 'node:test';
import assert from 'node:assert/strict';
import {parseQuestionCsv} from '../apps/web/app/[locale]/account/question-import.ts';
const header='prompt,option1,option2,option3,option4,correct,marks\n';
test('CSV MCQ and written questions',()=>{
 const q=parseQuestionCsv(header+'2+2,4,3,2,1,1,2\nExplain,,,,,,5');
 assert.deepEqual(q,[{prompt:'2+2',options:['4','3','2','1'],correct:0,marks:2},{prompt:'Explain',options:[],correct:null,marks:5}]);
});
test('quoted comma and escaped quote',()=>{
 assert.equal(parseQuestionCsv(header+'"Explain, ""why""",,,,,,3')[0].prompt,'Explain, "why"');
});
test('reject malformed and invalid answer keys',()=>{
 for(const row of ['Question,a,b,c,d,5,1','Question,a,b,c,d,1,0','Question,a,b,c,,1,1','"unclosed'])assert.throws(()=>parseQuestionCsv(header+row));
});
