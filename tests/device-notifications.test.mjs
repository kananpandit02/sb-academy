import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function load(name){
 const src=(await readFile(new URL('../apps/web/lib/auth/'+name,import.meta.url),'utf8')).replace("import 'server-only';","");
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
}
const {renderDeviceNotification}=await load('device-notification-template.ts');
const {createTestSecurityEmailTransport}=await load('device-notification-test-transport.ts');
const input={locale:'en',deviceLabel:'<script>alert(1)</script>',occurredAt:'2026-12-07T16:00:00Z',siteOrigin:'https://academy.example'};
test('localized security notifications escape HTML and use locale account links',()=>{
 for(const locale of ['en','bn','hi']){
  const mail=renderDeviceNotification({...input,locale});
  assert.ok(mail.subject.includes('SΣB Academy'));
  assert.ok(mail.html.includes('https://academy.example/'+locale+'/account'));
  assert.ok(mail.html.includes('&lt;script&gt;'));
  assert.ok(!mail.html.includes('<script>'));
  assert.ok(mail.text.includes(input.deviceLabel));
 }
});
test('unsafe origins and invalid timestamps are rejected',()=>{
 for(const siteOrigin of ['http://academy.example','https://user:pass@academy.example','https://academy.example/path','https://academy.example/?q=1','https://academy.example/#x']){
  assert.throws(()=>renderDeviceNotification({...input,siteOrigin}));
 }
 assert.throws(()=>renderDeviceNotification({...input,occurredAt:'invalid'}));
});
test('test delivery is pilot-only, recovers from simulated failure and deduplicates retries',async()=>{
 const oldEnv=process.env.NODE_ENV,oldPilot=process.env.AUTH_DEVICE_NOTIFICATION_PILOT;
 try{
  process.env.NODE_ENV='production';process.env.AUTH_DEVICE_NOTIFICATION_PILOT='true';
  assert.throws(()=>createTestSecurityEmailTransport());
  process.env.NODE_ENV='test';delete process.env.AUTH_DEVICE_NOTIFICATION_PILOT;
  assert.throws(()=>createTestSecurityEmailTransport());
  process.env.AUTH_DEVICE_NOTIFICATION_PILOT='true';
  const fake=createTestSecurityEmailTransport({failFirst:1});
  const message={to:'student@example.com',...renderDeviceNotification(input),idempotencyKey:'sb-device-1'};
  await assert.rejects(()=>fake.transport.send(message));
  await fake.transport.send(message);
  await fake.transport.send(message);
  assert.equal(fake.getAttempts(),3);
  assert.equal(fake.getAccepted().length,1);
  assert.deepEqual(fake.getAccepted()[0],message);
 }finally{
  if(oldEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldEnv;
  if(oldPilot===undefined)delete process.env.AUTH_DEVICE_NOTIFICATION_PILOT;else process.env.AUTH_DEVICE_NOTIFICATION_PILOT=oldPilot;
 }
});
