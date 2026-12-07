import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const load=async name=>import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(await readFile(new URL('../apps/web/lib/commerce/'+name+'.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
const {hasActiveEntitlement}=await load('entitlement');
const {courseAccessModel,canUseFreeEnrollment,validPricePaise}=await load('course-access');
const now=new Date('2027-01-01T00:00:00Z');
const row={student_id:'student-a',course_id:'course-a',series_id:null,starts_at:'2026-12-01T00:00:00Z',ends_at:null,revoked_at:null,source:'purchase'};
const course={kind:'course',id:'course-a'};
test('entitlement is scoped to owner and exact resource',()=>{
 assert.equal(hasActiveEntitlement([row],'student-a',course,now),true);
 assert.equal(hasActiveEntitlement([row],'student-b',course,now),false);
 assert.equal(hasActiveEntitlement([row],'student-a',{kind:'series',id:'course-a'},now),false);
 assert.equal(hasActiveEntitlement([{...row,course_id:null,series_id:'series-a'}],'student-a',{kind:'series',id:'series-a'},now),true);
});
test('expired future revoked and malformed grants fail closed',()=>{
 for(const patch of [{ends_at:now.toISOString()},{starts_at:'2027-02-01T00:00:00Z'},{revoked_at:now.toISOString()},{starts_at:'invalid'},{series_id:'series-a'},{source:'unknown'}])assert.equal(hasActiveEntitlement([{...row,...patch}],'student-a',course,now),false);
});
test('only consistent free models qualify for legacy full enrollment',()=>{
 assert.equal(canUseFreeEnrollment(courseAccessModel('free',true)),true);
 for(const model of ['premium','freemium','unknown'])assert.equal(canUseFreeEnrollment(courseAccessModel(model,true)),false);
 assert.equal(courseAccessModel(undefined,false),'premium');
 for(const price of [0,-1,1.5,'100',Infinity,1000000001])assert.equal(validPricePaise(price),false);
 assert.equal(validPricePaise(49900),true);
});
