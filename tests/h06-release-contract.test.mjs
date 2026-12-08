import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../docs/v1.1/advanced-exam-results.sql',import.meta.url),'utf8');
test('result candidate revokes public execution',()=>assert.match(sql,/from public,anon,authenticated,service_role/));
test('release requires closed examination and completed attempts',()=>{assert.match(sql,/clock_timestamp\(\)<e\.closes_at/);assert.match(sql,/t\.submitted_at is null or t\.score is null/);});
test('student results are owner scoped and released',()=>{assert.match(sql,/t\.student_id=auth\.uid\(\)/);assert.match(sql,/e\.results_released_at is not null/);});
test('rank uses competition ties',()=>assert.match(sql,/1\+count\(\*\) filter\(where t\.score>own_score\)/));
