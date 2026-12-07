import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const load=async(path,replacements={})=>{
 let src=await readFile(new URL(path,import.meta.url),'utf8');
 for(const [from,to] of Object.entries(replacements))src=src.replace(from,to);
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
};
const policyUrl=await load('../apps/web/lib/auth/password-policy.ts');
const {passwordValid}=await import(policyUrl);
const {parseRegistration,validateRegistration}=await import(await load('../apps/web/lib/auth/registration-validation.ts',{"'./password-policy'":JSON.stringify(policyUrl)}));
test('password rules and byte boundaries',()=>{
 for(const p of ['Abcd@123','abcd@12A','A1!'+ 'a'.repeat(69)])assert.equal(passwordValid(p),true);
 for(const p of ['Abc@123','abcdefgh1!','ABCDEFG1!','Abcdefg!','Abcdefg1','Abcdef1 ','A1!'+ 'a'.repeat(70),'A1!a'+ 'é'.repeat(35)])assert.equal(passwordValid(p),false);
});
const input={email:' STUDENT@example.com ',password:'Example@2026',confirm:'Example@2026',name:'Test Student',dob:'2000-01-01',mobile:'+919876543210',level:'ug',year:'1',board:'Test University',degree:'Mathematics',language:'en',goals:['concept'],consent:true,marketing:false};
const now=new Date('2026-12-07T00:00:00Z');
test('valid adult registration normalizes email and excludes credentials from profile',()=>{
 const result=validateRegistration(parseRegistration(input),now);
 assert.equal(result.ok,true);assert.equal(result.email,'student@example.com');assert.equal('password' in result.profile,false);assert.equal('confirm' in result.profile,false);
});
test('malformed transport, invalid password, consent and academic fields are rejected',()=>{
 assert.equal(parseRegistration(null),null);assert.equal(parseRegistration({...input,password:123}),null);
 for(const changes of [{dob:'2015-01-01'},{dob:'2000-02-30'},{consent:false},{confirm:'different'},{degree:''},{language:'invalid'},{goals:['invalid']},{password:'weak',confirm:'weak'}]){
 assert.equal(validateRegistration(parseRegistration({...input,...changes}),now).ok,false);
 }
});
test('production pilot gate is retained in server actions and flow',async()=>{
 for(const f of ['pilot-actions.ts','registration-flow.ts']){
 const source=await readFile(new URL('../apps/web/lib/auth/'+f,import.meta.url),'utf8');
 assert.match(source,/AUTH_INTEGRATION_TEST_ONLY/);assert.match(source,/NODE_ENV/);assert.match(source,/production/);
 }
});
