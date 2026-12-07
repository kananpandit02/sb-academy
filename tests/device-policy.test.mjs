import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const source=await read('apps/web/lib/auth/device-policy.ts');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {defaultDevicePolicies,validateDevicePolicy,effectiveDevicePolicy,maxActiveExamSessions}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
test('approved device limits and one active examination session',()=>{
 assert.deepEqual(defaultDevicePolicies,{free_student:{registeredDevices:2,simultaneousSessions:1},premium_student:{registeredDevices:3,simultaneousSessions:1},educator:{registeredDevices:3,simultaneousSessions:2},admin:{registeredDevices:2,simultaneousSessions:1},developer:{registeredDevices:3,simultaneousSessions:1},super_admin:{registeredDevices:2,simultaneousSessions:1}});
 assert.equal(maxActiveExamSessions,1);
});
test('invalid policy configurations fail closed',()=>{
 for(const value of [null,{}, {registeredDevices:0,simultaneousSessions:1},{registeredDevices:101,simultaneousSessions:1},{registeredDevices:2,simultaneousSessions:3},{registeredDevices:2,simultaneousSessions:0},{registeredDevices:2.5,simultaneousSessions:1},{registeredDevices:'2',simultaneousSessions:1}])assert.equal(validateDevicePolicy(value),false);
 assert.throws(()=>effectiveDevicePolicy([]));
 assert.throws(()=>effectiveDevicePolicy(['unknown']));
});
test('multi-role accounts share the strictest verified limits',()=>{
 assert.deepEqual(effectiveDevicePolicy(['educator','developer','admin','super_admin','free_student']),{registeredDevices:2,simultaneousSessions:1});
 assert.deepEqual(effectiveDevicePolicy(['educator']),{registeredDevices:3,simultaneousSessions:2});
});
test('workspace and privileged guard retain pilot gate and validation',async()=>{
 for(const path of ['apps/web/app/[locale]/account/page.tsx','apps/web/lib/auth/privileged-access.ts']){
  const code=await read(path);
  assert.match(code,/NODE_ENV!=='production'/);
  assert.match(code,/AUTH_DEVICE_MANAGEMENT_PILOT==='true'/);
  assert.match(code,/await validateCurrentDevice\(\)/);
 }
 const action=await read('apps/web/app/[locale]/account/mfa-actions.ts');
 assert.ok(action.indexOf('challengeAndVerify')<action.indexOf('await admitCurrentDevice()'));
});
