import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
import * as crypto from 'node:crypto';
import * as net from 'node:net';

function load(path,env,dependencies){
 const source=readFileSync(new URL(path,import.meta.url),'utf8');
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const exports={};
 vm.runInNewContext(outputText,{exports,require(name){if(!Object.hasOwn(dependencies,name))throw Error('Unexpected dependency: '+name);return dependencies[name]},process:{env},Response,URL});
 return exports;
}
const key='a'.repeat(64);
const base={NODE_ENV:'production',NETLIFY:'true',CONTEXT:'production',AUTH_HOSTED_DIAGNOSTIC_ENABLED:'true',AUTH_HOSTED_DIAGNOSTIC_SECRET:key,AUTH_HOSTED_DIAGNOSTIC_EXPIRES_AT:new Date(Date.now()+1800000).toISOString(),AUTH_PRODUCTION_RELEASE_ENABLED:'false'};
const headers={authorization:'Bearer '+key,origin:'https://sb-academy-official.netlify.app',host:'sb-academy-official.netlify.app','sec-fetch-site':'same-origin','x-nf-client-connection-ip':'192.0.2.1','x-nf-request-id':'request-123'};
async function run(envPatch={},headerPatch={}){
 const env={...base,...envPatch};
 const trusted=load('../apps/web/lib/auth/trusted-request.ts',env,{'node:net':net});
 const route=load('../apps/web/app/api/internal/auth-diagnostic/route.ts',env,{'node:crypto':crypto,'../../../../lib/auth/trusted-request':trusted});
 const h=new Headers({...headers,...headerPatch});
 return route.POST(new Request('https://sb-academy-official.netlify.app/api/internal/auth-diagnostic',{method:'POST',headers:h}));
}
test('diagnostic is disabled outside explicitly authorized closed production runtime',async()=>{
 for(const patch of [{AUTH_HOSTED_DIAGNOSTIC_ENABLED:undefined},{AUTH_PRODUCTION_RELEASE_ENABLED:'true'},{NODE_ENV:'development'},{CONTEXT:'deploy-preview'},{NETLIFY:undefined},{AUTH_HOSTED_DIAGNOSTIC_SECRET:undefined},{AUTH_HOSTED_DIAGNOSTIC_SECRET:'short'},{AUTH_HOSTED_DIAGNOSTIC_EXPIRES_AT:undefined},{AUTH_HOSTED_DIAGNOSTIC_EXPIRES_AT:'invalid'},{AUTH_HOSTED_DIAGNOSTIC_EXPIRES_AT:new Date(Date.now()-1000).toISOString()},{AUTH_HOSTED_DIAGNOSTIC_EXPIRES_AT:new Date(Date.now()+7200000).toISOString()}]){
  assert.equal((await run(patch)).status,404);
 }
});
test('diagnostic rejects unauthorized callers and malformed ingress',async()=>{
 for(const authorization of ['', 'Bearer '+ 'b'.repeat(64),key])assert.equal((await run({},{authorization})).status,404);
 for(const patch of [{origin:'https://example.com'},{host:'example.com'},{'sec-fetch-site':'cross-site'},{'x-nf-client-connection-ip':'invalid'},{'x-nf-request-id':''}])assert.equal((await run({},patch)).status,403);
});
test('authorized diagnostic returns only non-sensitive gate evidence without caching',async()=>{
 const result=await run();
 assert.equal(result.status,200);
 assert.equal(result.headers.get('cache-control'),'no-store');
 assert.deepEqual(await result.json(),{ok:true,ingressAccepted:true,publicReleaseEnabled:false});
});
