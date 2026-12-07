import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../apps/web/lib/learning/milestones.ts',import.meta.url),'utf8');
const {earnedMilestones}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
test('milestones require actual released results and exact thresholds',()=>{
 assert.deepEqual(earnedMilestones(0,100),[]);
 assert.deepEqual(earnedMilestones(1,89.9),['first_result']);
 assert.deepEqual(earnedMilestones(5,90),['first_result','five_results','strong_result']);
 assert.deepEqual(earnedMilestones(10,100),['first_result','five_results','ten_results','strong_result']);
 assert.deepEqual(earnedMilestones(1,Infinity),['first_result']);
 assert.deepEqual(earnedMilestones(1.5,100),[]);
});
