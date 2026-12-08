import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('scorecard binds attempt to examination and series',()=>{assert.match(read('docs/v1.1/advanced-exam-results.sql'),/'exam_id',e.id,'series_id',e.series_id/);assert.match(read('apps/web/app/[locale]/account/advanced-result-actions.ts'),/d.exam_id!==exam/);});
test('series performance filters released marks and own attempts',()=>{const s=read('docs/v1.1/advanced-exam-series-analytics.sql');assert.match(s,/t.student_id=auth.uid\(\)/);assert.match(s,/sum\(score\) filter\(where results_released_at is not null and score is not null\)/);});
