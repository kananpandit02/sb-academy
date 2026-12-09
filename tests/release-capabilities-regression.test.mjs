import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
const files=['auth/device-release-gate.ts','learning/test-series-release-gate.ts','learning/advanced-question-release-gate.ts','learning/advanced-exam-release-gate.ts','learning/advanced-grading-release-gate.ts','learning/advanced-results-release-gate.ts'];
const source=files.map(path=>readFileSync(new URL('../apps/web/lib/'+path,import.meta.url),'utf8').replace(/^import .*;\s*$/gm,'').replace(/^export function /gm,'function ')).join('\n');
const names=['deviceManagementEnabled','advancedQuestionEnabled','testSeriesEnabled','advancedExamEnabled','advancedGradingEnabled','advancedResultsEnabled','advancedRankingsEnabled'];
function evaluate(env){const c=vm.createContext({process:{env}});return vm.runInContext(stripTypeScriptTypes(source,{mode:'strip'})+'\n['+names.map(n=>n+'()').join(',')+']',c);}
test('production defaults keep all optional capabilities disabled',()=>{assert.ok(evaluate({NODE_ENV:'production'}).every(v=>v===false));});
test('pilot flags alone cannot enable production capabilities',()=>{assert.ok(evaluate({NODE_ENV:'production',AUTH_DEVICE_MANAGEMENT_PILOT:'true',ADVANCED_QUESTION_PILOT:'true',TEST_SERIES_MANAGEMENT_PILOT:'true',ADVANCED_EXAM_PILOT:'true',ADVANCED_STUDENT_EXAM_PILOT:'true',ADVANCED_GRADING_PILOT:'true',ADVANCED_RESULTS_PILOT:'true',ADVANCED_RANKINGS_PILOT:'true'}).every(v=>v===false));});
test('production features downstream of device management stay disabled without its opt-in',()=>{assert.ok(evaluate({NODE_ENV:'production',ADVANCED_QUESTION_ENABLED:'true',TEST_SERIES_MANAGEMENT_ENABLED:'true',TEST_SCHEDULING_ENABLED:'true',TEST_ACCESS_ENABLED:'true',ADVANCED_EXAM_ENABLED:'true',ADVANCED_STUDENT_EXAM_ENABLED:'true',ADVANCED_GRADING_ENABLED:'true',ADVANCED_RESULTS_ENABLED:'true',ADVANCED_RANKINGS_ENABLED:'true'}).every(v=>v===false));});
