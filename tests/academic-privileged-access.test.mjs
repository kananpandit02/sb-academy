import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/lib/auth/privileged-access.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
async function run({role='educator',status='active',aal='aal2',enabled=true,device=true,allowed=['educator'],missing=false}={}){
 const exports={};let checks=0;
 const account={profile:{role,status},claims:{aal}};
 const deps={'server-only':{},'./device-release-gate':{deviceManagementEnabled:()=>enabled},'./server':{currentAccount:async()=>missing?null:account},'./device-session':{validateCurrentDevice:async()=>{checks++;return device}}};
 vm.runInNewContext(outputText,{exports,require(name){if(!Object.hasOwn(deps,name))throw Error(name);return deps[name]}});
 return {result:await exports.privilegedAccount(allowed),checks,account};
}
test('academic staff authorization denies inactive, unverified or incorrectly scoped identities',async()=>{
 for(const patch of [{missing:true},{role:'student',allowed:['student']},{role:'developer'},{status:'pending'},{status:'suspended'},{aal:'aal1'},{aal:null}]){
  const r=await run(patch);assert.equal(r.result,null);assert.equal(r.checks,0);
 }
});
test('staff access requires valid device when enforcement is enabled',async()=>{
 assert.equal((await run({device:false})).result,null);
 for(const role of ['educator','admin','super_admin','developer']){
  const r=await run({role,allowed:[role]});assert.equal(r.result,r.account);assert.equal(r.checks,1);
 }
});
test('existing device rollout switch does not relax MFA or role restrictions',async()=>{
 const r=await run({enabled:false,device:false});assert.equal(r.result,r.account);assert.equal(r.checks,0);
 assert.equal((await run({enabled:false,aal:'aal1'})).result,null);
});
