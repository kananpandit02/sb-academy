import test from 'node:test';
import assert from 'node:assert/strict';
import {assignmentAnalytics} from '../apps/web/lib/learning/assignment-analytics.ts';
test('published results include zero but exclude pending grades',()=>{
 const result=assignmentAnalytics([{student_id:'a',marks:0},{student_id:'b',marks:80},{student_id:'c',marks:null}],100);
 assert.deepEqual(result,{submitted:3,published:2,pending:1,average:40,averagePercent:40,highest:80,lowest:0});
});
test('empty results have no artificial average',()=>assert.equal(assignmentAnalytics([],50).average,null));
test('invalid or duplicate results are rejected',()=>{
 assert.throws(()=>assignmentAnalytics([{student_id:'a',marks:51}],50));
 assert.throws(()=>assignmentAnalytics([{student_id:'a',marks:null},{student_id:'a',marks:0}],50));
 assert.throws(()=>assignmentAnalytics([],0));
});
