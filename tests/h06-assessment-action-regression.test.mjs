import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const root = new URL('../apps/web/app/[locale]/account/', import.meta.url);
const exam = 'aaaaaaaa-0000-0000-0000-000000000001';
const attempt = 'bbbbbbbb-0000-0000-0000-000000000001';
const studentId = 'cccccccc-0000-0000-0000-000000000001';

// Execute the real server actions with isolated authentication and RPC doubles.
// No database, secrets, external network or paid services are needed.
function actions(file, exports, options = {}) {
  const calls = [];
  const client = {rpc: async (name, args) => {
    calls.push({name, args});
    return {data: options.responses?.[name] ?? null, error: null};
  }};
  const account = {profile:{role: options.role ?? 'student', status: options.status ?? 'active'}, client};
  const env = {NODE_ENV:'test', ADVANCED_EXAM_PILOT:'true', ADVANCED_RESULTS_PILOT:'true',
    AUTH_DEVICE_MANAGEMENT_PILOT:'true', ADVANCED_RANKINGS_PILOT:'true',
    ASSIGNMENT_LIFECYCLE_PILOT:'true', ASSIGNMENT_GRADE_PILOT:'true', ...options.env};
  const source = readFileSync(new URL(file, root), 'utf8')
    .replace(/^import .*;\s*$/gm, '')
    .replace(/^export async function /gm, 'async function ');
  const js = stripTypeScriptTypes(source, {mode:'strip'});
  const context = vm.createContext({
    process:{env}, currentAccount:async()=>account,
    validateCurrentDevice:async()=>options.device !== false,
    admitCurrentDevice:async()=>{
      calls.push({name:'admitCurrentDevice'});
      return options.device !== false;
    },
    privilegedAccount:async(roles)=>roles.includes(account.profile.role)&&account.profile.status==='active'?account:null,
    isLocale:v=>['en','bn','hi'].includes(v), revalidatePath:()=>{}
  });
  const gateSource = "\n// Explicit opt-in for the production device registry. No environment setting is\n// changed by this code. Keep disabled until real hosted admission is verified.\nfunction deviceManagementEnabled():boolean {\n return process.env.NODE_ENV==='production'\n  ? process.env.AUTH_DEVICE_MANAGEMENT_ENABLED==='true'\n  : process.env.AUTH_DEVICE_MANAGEMENT_PILOT==='true';\n}\n\n\n\n// Keep every production capability off unless explicitly enabled.\nfunction testSeriesEnabled(){return deviceManagementEnabled()&&(process.env.NODE_ENV==='production'?process.env.TEST_SERIES_MANAGEMENT_ENABLED==='true':process.env.TEST_SERIES_MANAGEMENT_PILOT==='true');}\nfunction testSchedulingEnabled(){return testSeriesEnabled()&&(process.env.NODE_ENV==='production'?process.env.TEST_SCHEDULING_ENABLED==='true':process.env.TEST_SCHEDULING_PILOT==='true');}\nfunction testAccessEnabled(){return testSchedulingEnabled()&&(process.env.NODE_ENV==='production'?process.env.TEST_ACCESS_ENABLED==='true':process.env.TEST_ACCESS_PILOT==='true');}\n";
  vm.runInContext(stripTypeScriptTypes(gateSource,{mode:'strip'}),context);
  const api = vm.runInContext(js+'\n({'+exports.join(',')+'})', context);
  return {api,calls};
}

const resultActions = ['loadAdvancedScopeRank','loadAdvancedScorecard','loadAdvancedResults','loadAdvancedSeriesPerformance','loadAdvancedExamStatistics'];
const results = options=>actions('advanced-result-actions.ts',resultActions,options);
const grades = options=>actions('assignment-grade-actions.ts',['loadAssignmentGrades','publishAssignmentGrades'],options);
const plain = v=>JSON.parse(JSON.stringify(v));

test('all eight ranking scopes route to the expected RPC', async()=>{
  const valid={rank:2,participants:5,exams:1};
  const {api,calls}=results({responses:{my_advanced_scope_rank:valid,my_advanced_subject_rank:valid}});
  for(const scope of ['exam','series','batch','academy','week','month','improvement','subject']){
    assert.deepEqual(plain(await api.loadAdvancedScopeRank(exam,scope)),valid);
    assert.equal(calls.at(-1).name,scope==='subject'?'my_advanced_subject_rank':'my_advanced_scope_rank');
    assert.equal(calls.at(-1).args.p_exam,exam);
    if(scope!=='subject')assert.equal(calls.at(-1).args.p_scope,scope);
  }
});

test('rankings reject zero exams, impossible ranks and unauthorized access',async()=>{
  for(const rank of [{rank:1,participants:5,exams:0},{rank:6,participants:5,exams:1},{rank:0,participants:5,exams:1}]){
    const {api}=results({responses:{my_advanced_scope_rank:rank}});
    assert.equal(await api.loadAdvancedScopeRank(exam,'exam'),null);
  }
  for(const options of [{role:'educator'},{status:'pending'},{device:false},{env:{ADVANCED_RANKINGS_PILOT:'false'}},{env:{NODE_ENV:'production'}}]){
    const {api,calls}=results(options);
    assert.equal(await api.loadAdvancedScopeRank(exam,'exam'),null);
    assert.equal(calls.length,0);
  }
  const {api,calls}=results({});
  assert.equal(await api.loadAdvancedScopeRank(exam,'unknown'),null);
  assert.equal(calls.length,0);
});

test('scorecard rejects duplicate positions and out-of-range marks and totals',async()=>{
  const q={position:1,maximum:10,awarded:5,feedback:null};
  for(const patch of [{questions:[q,q]},{questions:[{...q,awarded:-11}]},{score:11},{score:-11}]){
    const {api}=results({responses:{my_advanced_scorecard:{id:attempt,exam_id:exam,series_id:null,score:5,questions:[q],...patch}}});
    assert.equal(await api.loadAdvancedScorecard(attempt,exam),null);
  }
  const {api}=results({responses:{my_advanced_scorecard:{id:attempt,exam_id:exam,series_id:null,score:5,questions:[q]}}});
  assert.equal((await api.loadAdvancedScorecard(attempt,exam)).score,5);
});

test('result list rejects marks outside the maximum',async()=>{
  const row={id:attempt,exam_id:exam,title:'Test',score:5,maximum:10,released_at:'2026-01-01T00:00:00Z'};
  for(const score of [-11,11]){
    const {api}=results({responses:{my_advanced_results:[{...row,score}]}});
    assert.equal(await api.loadAdvancedResults(),null);
  }
  const {api}=results({responses:{my_advanced_results:[row]}});
  assert.equal((await api.loadAdvancedResults()).rows.length,1);
});

test('publication rejects duplicate UUIDs regardless of case before RPC',async()=>{
  const {api,calls}=grades({role:'educator'});
  assert.equal(await api.publishAssignmentGrades('en',exam,[{student_id:studentId,revision:1},{student_id:studentId.toUpperCase(),revision:1}],true),'invalid');
  assert.equal(calls.length,0);
});

test('draft pagination rejects duplicate rows and repeated cursor',async()=>{
  const row={student_id:studentId,marks:5,feedback:'',revision:1};
  const {api}=grades({role:'educator',responses:{assignment_grade_drafts:[row,{...row,student_id:studentId.toUpperCase()}]}});
  assert.equal(await api.loadAssignmentGrades(exam),null);
  const single=grades({role:'educator',responses:{assignment_grade_drafts:[row]}});
  assert.equal(await single.api.loadAssignmentGrades(exam,studentId),null);
  assert.equal((await single.api.loadAssignmentGrades(exam)).rows.length,1);
});

test('negative marking survives every result view without weakening score bounds',async()=>{
 const row={id:attempt,exam_id:exam,title:'Negative marking',score:-2,maximum:10,released_at:'2026-01-01T00:00:00Z'};
 const {api}=results({responses:{my_advanced_results:[row],my_advanced_scorecard:{id:attempt,exam_id:exam,series_id:null,score:-2,questions:[{position:1,maximum:10,awarded:-2,feedback:null}]},my_advanced_series_performance:{tests:1,submitted:1,released:1,earned:-2,maximum:10}}});
 assert.equal((await api.loadAdvancedResults()).rows[0].score,-2);
 assert.equal((await api.loadAdvancedScorecard(attempt,exam)).questions[0].awarded,-2);
 assert.equal((await api.loadAdvancedSeriesPerformance(exam)).earned,-2);
 const stats=results({role:'educator',responses:{advanced_exam_statistics:{attempts:1,submitted:1,graded:1,average:-2,maximum:10,released:true}}});
 assert.equal((await stats.api.loadAdvancedExamStatistics(exam)).average,-2);
});

test('legacy assessment start requires device admission in a production build',async()=>{
  const form = new FormData();
  form.set('id',exam);
  for(const [options, expectedCalls] of [
    [{status:'pending'}, []],
    [{role:'educator'}, []],
    [{device:false}, ['admitCurrentDevice']],
    [{}, ['admitCurrentDevice','start_assessment']]
  ]){
    const {api,calls}=actions('assessment-actions.ts',['assessmentAction'],{
      env:{NODE_ENV:'production'}, responses:{start_assessment:attempt}, ...options
    });
    assert.equal(await api.assessmentAction('en','start',form),expectedCalls.includes('start_assessment'));
    assert.deepEqual(calls.map(call=>call.name),expectedCalls);
  }
});
