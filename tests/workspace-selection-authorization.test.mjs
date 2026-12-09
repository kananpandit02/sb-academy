import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';

const source=readFileSync(new URL('../apps/web/lib/auth/server.ts',import.meta.url),'utf8');
const start=source.indexOf('export const currentAccount=');
const end=source.indexOf('function readVerifiedClaims',start);
assert.ok(start>=0&&end>start);
const {outputText}=ts.transpileModule(source.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
async function run({aal='aal2',status='active',role='student',selection={session:'session-one',role:'educator'},rpcRole='educator',rpcError=null}={}){
 const primary={profile:{role,status},claims:{aal,sessionId:'session-one'}};
 let calls=0;
 const exports={};
 vm.runInNewContext(outputText,{exports,cache:fn=>fn,primaryAccount:async()=>primary,workspaceSelection:async()=>selection,authClient:async()=>({rpc:async()=>{calls++;return {data:rpcRole,error:rpcError}}})});
 const result=await exports.currentAccount();
 return {result,calls};
}
test('explicit workspace requires active MFA before database authorization',async()=>{
 for(const options of [{aal:'aal1'},{aal:null},{status:'pending'},{status:'suspended'}]){
  const {result,calls}=await run(options);assert.equal(result,null);assert.equal(calls,0);
 }
});
test('selected workspace must match the database decision',async()=>{
 for(const role of ['student','educator','admin','super_admin','developer']){
  const {result,calls}=await run({selection:{session:'session-one',role},rpcRole:role});assert.equal(result.profile.role,role);assert.equal(calls,1);
 }
 assert.equal((await run({rpcRole:'student'})).result,null);
 assert.equal((await run({rpcError:new Error('unavailable')})).result,null);
});
test('missing or stale workspace selection preserves primary identity without elevation',async()=>{
 for(const selection of [null,{session:'old-session',role:'developer'}]){
  const {result,calls}=await run({aal:'aal1',selection});assert.equal(result.profile.role,'student');assert.equal(calls,0);
 }
});
