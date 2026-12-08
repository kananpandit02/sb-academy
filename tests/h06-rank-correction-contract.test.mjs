import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../docs/v1.1/'+p,import.meta.url),'utf8');
test('ranking requires explicit eligibility and release snapshot',()=>{const s=read('advanced-exam-ranking-snapshots.sql');assert.match(s,/approved boolean not null default false/);assert.match(s,/old.results_released_at is null/);assert.match(s,/rank\(\) over/);assert.match(s,/from ranked where student_id=auth.uid\(\)/);});
test('corrections refuse released exams and audit previous marks',()=>{const s=read('advanced-exam-grade-corrections.sql');assert.match(s,/e.results_released_at is not null then return 'locked'/);assert.match(s,/'old_marks',a.marks/);assert.match(s,/grading_revision is distinct from p_revision/);});
test('expiry job bounded and locks rows',()=>assert.match(read('advanced-exam-expiry-maintenance.sql'),/limit 25 for update skip locked/));
