import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/lib/auth/session-persistence.ts',import.meta.url),'utf8');
const exports={};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Date});
const {sessionCookieOptions}=exports;
test('unchecked persistence removes cookie expiry without changing security attributes',()=>{
 const input={maxAge:3600,expires:new Date(Date.now()+3600000),httpOnly:true,secure:true,sameSite:'lax',path:'/'};
 const output=sessionCookieOptions(input,true);
 assert.equal(output.maxAge,undefined);assert.equal(output.expires,undefined);
 for(const key of ['httpOnly','secure','sameSite','path'])assert.equal(output[key],input[key]);
 assert.equal(input.maxAge,3600);
});
test('persistent choice preserves existing cookie options and lifetime',()=>{
 const input={maxAge:3600,secure:true};assert.equal(sessionCookieOptions(input,false),input);
});
test('session-only policy preserves cookie deletions and chunk cleanup',()=>{
 for(const input of [{maxAge:0},{maxAge:-1},{expires:new Date(0)}])assert.equal(sessionCookieOptions(input,true),input);
});
test('server and refresh paths use shared session policy',()=>{
 for(const path of ['../apps/web/lib/auth/server.ts','../apps/web/proxy.ts']){
 const s=readFileSync(new URL(path,import.meta.url),'utf8');
 assert.match(s,/SESSION_ONLY_COOKIE/);assert.match(s,/sessionCookieOptions\(options,sessionOnly\)/);
 }
});
