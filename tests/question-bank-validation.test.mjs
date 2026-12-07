import test from 'node:test';
import assert from 'node:assert/strict';
import {validateQuestionBank} from '../apps/web/lib/learning/question-bank-validation.ts';
const mcq={prompt:' 2+2? ',marks:2,options:['1','2','3','4'],correct:3};
test('normalizes MCQ and written questions',()=>{
 const result=validateQuestionBank([mcq,{prompt:'Prove the theorem',marks:5,options:[]}]);
 assert.equal(result.ok,true);assert.equal(result.totalMarks,7);assert.equal(result.questions[0].prompt,'2+2?');assert.equal(result.questions[1].correct,null);
});
test('rejects invalid keys, marks and duplicate options',()=>{
 for(const patch of [{correct:4},{correct:'3'},{marks:1.5},{marks:0},{options:['A','a','B','C']},{options:[],correct:0},{prompt:' '}])assert.equal(validateQuestionBank([{...mcq,...patch}]).ok,false);
});
test('rejects invalid collections',()=>{
 for(const value of [null,[],[null],Array(101).fill(mcq)])assert.equal(validateQuestionBank(value).ok,false);
});
