import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/lib/auth/production-actions.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
function setup({request={ip:'192.0.2.1'},consent={terms:'v1',privacy:'v2'},failure=false}={}){
 const exports={};const calls=[];
 const deps={'./production-request':{productionAuthRequest:async()=>request,publishedConsentVersions:()=>consent},'./registration-flow':{beginRegistration:async(...args)=>{calls.push(args);if(failure)throw Error('private provider error');return {ok:true,challengeId:'synthetic'}},finishRegistration:async()=>false,resendRegistration:async()=>({ok:false}),beginRecovery:async()=>({ok:false}),finishRecovery:async()=>false},'./device-session':{admitCurrentDevice:async()=>false},'./device-release-gate':{deviceManagementEnabled:()=>true}};
 vm.runInNewContext(outputText,{exports,require(name){if(!Object.hasOwn(deps,name))throw Error(name);return deps[name]}});
 return {actions:exports,calls};
}
const valid={consent:true,termsVersion:'v1',privacyVersion:'v2'};
test('registration requires explicit matching accepted policy versions',async()=>{
 for(const raw of [null,[],{}, {...valid,consent:false},{...valid,termsVersion:'old'},{...valid,privacyVersion:'old'}]){
  const {actions,calls}=setup();assert.equal((await actions.productionStartRegistration(raw,'captcha')).ok,false);assert.equal(calls.length,0);
 }
 const {actions,calls}=setup();assert.equal((await actions.productionStartRegistration(valid,'captcha')).ok,true);assert.equal(calls.length,1);assert.equal(calls[0][3],'v1');assert.equal(calls[0][4],'v2');
});
test('closed release or unpublished policies prevent provider invocation',async()=>{
 for(const options of [{request:null},{consent:null}]){
  const {actions,calls}=setup(options);assert.equal((await actions.productionStartRegistration(valid,'captcha')).ok,false);assert.equal(calls.length,0);
 }
});
test('provider failure returns generic denial without private error',async()=>{
 const {actions}=setup({failure:true});const result=await actions.productionStartRegistration(valid,'captcha');assert.equal(JSON.stringify(result),'{"ok":false}');
});
