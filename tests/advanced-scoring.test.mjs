import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreAdvancedQuestion,totalAdvancedScore} from '../apps/web/lib/learning/advanced-scoring.ts';
const base={version:1,prompt:'Solve',marks:4,negativeMarks:1};
test('single and boolean distinguish blank, wrong and invalid',()=>{
 const q={...base,kind:'single',options:['A','B'],answerKey:0};
 assert.deepEqual(scoreAdvancedQuestion(q,0),{status:'graded',marks:4});
 assert.equal(scoreAdvancedQuestion(q,1).marks,-1);
 assert.equal(scoreAdvancedQuestion(q,null).marks,0);
 assert.equal(scoreAdvancedQuestion(q,'0').status,'invalid');
 assert.equal(scoreAdvancedQuestion({...base,kind:'boolean',answerKey:false},false).marks,4);
});
test('numerical tolerance and exact zero tolerance',()=>{
 const q={...base,kind:'numeric',answerKey:{value:0.3,tolerance:0.1}};
 assert.equal(scoreAdvancedQuestion(q,0.4).marks,4);
 assert.equal(scoreAdvancedQuestion(q,0.41).marks,-1);
 assert.equal(scoreAdvancedQuestion({...q,answerKey:{value:0.3,tolerance:0}},0.1+0.2).marks,-1);
});
test('multiple answer partial credit discourages guessing',()=>{
 const q={...base,kind:'multiple',options:['A','B','C','D'],answerKey:[0,2],partialCredit:true};
 assert.equal(scoreAdvancedQuestion(q,[0]).marks,2);
 assert.equal(scoreAdvancedQuestion(q,[0,1,2,3]).marks,-1);
 assert.equal(scoreAdvancedQuestion(q,[0,0]).status,'invalid');
 assert.equal(scoreAdvancedQuestion(q,[2,0]).marks,4);
});
test('matching, blank normalization, written manual grading and total floor',()=>{
 const q={...base,kind:'matching',options:['A','B'],answerKey:{right:['X','Y'],pairs:[1,0]},partialCredit:true};
 assert.equal(scoreAdvancedQuestion(q,[1,null]).marks,2);
 assert.equal(scoreAdvancedQuestion(q,[null,null]).marks,0);
 assert.equal(scoreAdvancedQuestion(q,[1,1]).status,'invalid');
 assert.equal(scoreAdvancedQuestion({...base,kind:'blank',answerKey:['é']},' e\u0301 ').marks,4);
 assert.equal(scoreAdvancedQuestion({...base,kind:'written',negativeMarks:0},'Proof').status,'manual');
 assert.equal(totalAdvancedScore([{status:'graded',marks:-1}],true),0);
 assert.equal(totalAdvancedScore([{status:'manual',marks:null}]),null);
});
