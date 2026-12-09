import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/lib/auth/registration-flow.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const email='synthetic@example.invalid',id='synthetic',code='123456',password='SyntheticPassword123!';
function setup(opts={}){
 const calls=[],exports={};
 const user={id:'user-one',email,email_confirmed_at:'2026-12-09T00:00:00Z'};
 const session={access_token:'synthetic-access',refresh_token:'synthetic-refresh'};
 const provider={auth:{
 verifyOtp:async()=>{calls.push('verify');return opts.verify??{data:{user,session},error:null}},
 signOut:async({scope})=>{calls.push('signout:'+scope);if(opts.cleanupThrows&&scope==='local')throw Error('transport');return {error:scope==='global'&&opts.globalFails?Error('revocation'):null}},
 updateUser:async()=>{calls.push('password');return {error:opts.passwordFails?Error('update'):null}}
 }};
 const browser={auth:{setSession:async()=>{calls.push('transfer');if(opts.transferThrows)throw Error('transport');return opts.transfer??{error:null,data:{user,session}}}}};
 const deps={'server-only':{},'node:crypto':{},'./server':{authClient:async()=>browser},'./production-request':{productionAuthRequest:async()=>opts.closed?null:{ip:'192.0.2.1'},publishedConsentVersions:()=>null},'./password-policy':{passwordValid:()=>true},'@supabase/supabase-js':{createClient:()=>provider},'./registration-validation':{},'./otp-server':{reserveVerification:async()=>{calls.push('reserve');return !opts.quotaDenied},closeVerification:async()=>{calls.push('close');return !opts.closeDenied},trustedAuthBackend:()=>({rpc:async()=>{calls.push('activate');return {data:!opts.activationDenied,error:null}}}),otpEmailKey:()=> 'synthetic-key'}};
 vm.runInNewContext(outputText,{exports,process:{env:{NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://example.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic'}},require(name){if(!Object.hasOwn(deps,name))throw Error(name);return deps[name]}});
 return {flow:exports,calls,user,session};
}
test('registration denies quota failure before contacting provider',async()=>{
 const {flow,calls}=setup({quotaDenied:true});assert.equal(await flow.finishRegistration(email,id,code),false);assert.deepEqual(calls,['reserve']);
});
test('registration rejects mismatched verified identity and clears provider session',async()=>{
 const {flow,calls}=setup({verify:{error:null,data:{user:{id:'other',email:'other@example.invalid',email_confirmed_at:'yes'},session:{}}}});
 assert.equal(await flow.finishRegistration(email,id,code),false);assert.deepEqual(calls,['reserve','verify','signout:local']);
});
test('registration cleans up failed activation or session transfer',async()=>{
 for(const opts of [{activationDenied:true},{transfer:{error:Error('transfer'),data:{user:null,session:null}}},{transfer:{error:null,data:{user:{id:'wrong'},session:{}}}}]){
  const {flow,calls}=setup(opts);assert.equal(await flow.finishRegistration(email,id,code),false);assert.equal(calls.at(-1),'signout:local');
 }
 const {flow,calls}=setup({transferThrows:true,cleanupThrows:true});await assert.rejects(flow.finishRegistration(email,id,code),/transport/);assert.equal(calls.at(-1),'signout:local');
});
test('successful registration transfers session without revoking it',async()=>{
 const {flow,calls}=setup();assert.equal(await flow.finishRegistration(email,id,code),true);assert.deepEqual(calls,['reserve','verify','activate','transfer']);
});
test('recovery refuses closed challenge or failed password update and cleans up',async()=>{
 for(const [opts,expected] of [[{closeDenied:true},['reserve','verify','close','signout:local']],[{passwordFails:true},['reserve','verify','close','password','signout:local']],[{globalFails:true},['reserve','verify','close','password','signout:global','signout:local']]]){
 const {flow,calls}=setup(opts);assert.equal(await flow.finishRecovery(email,id,code,password,password),false);assert.deepEqual(calls,expected);
 }
});
test('recovery success revokes global sessions and cleans local session',async()=>{
 const {flow,calls}=setup();assert.equal(await flow.finishRecovery(email,id,code,password,password),true);assert.deepEqual(calls,['reserve','verify','close','password','signout:global','signout:local']);
});
test('closed production boundary prevents registration and recovery provider calls',async()=>{
 const {flow,calls}=setup({closed:true});await assert.rejects(flow.finishRegistration(email,id,code),/closed/);await assert.rejects(flow.finishRecovery(email,id,code,password,password),/closed/);assert.deepEqual(calls,[]);
});
