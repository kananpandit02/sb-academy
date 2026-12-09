import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Execute the exact runtime gate from the source without importing Next's
// server-only module or contacting an authentication provider.
const source=readFileSync(new URL('../apps/web/lib/auth/registration-flow.ts',import.meta.url),'utf8');
const start=source.indexOf(" if(process.env.NODE_ENV==='test'&&process.env.AUTH_INTEGRATION_TEST_ONLY==='true'){");
const end=source.indexOf(' const request=await productionAuthRequest();',start);
assert.ok(start>=0&&end>start,'integration gate must be present');
const gate=source.slice(start,end);
function evaluate(env){
 return vm.runInNewContext('(function(){'+gate+';return "normal-gate";})()', {process:{env}});
}
test('integration shortcut is confined to explicit test runtime and exact local endpoint',()=>{
 for(const url of ['http://127.0.0.1:54321','http://localhost:54321']){
  assert.equal(evaluate({NODE_ENV:'test',AUTH_INTEGRATION_TEST_ONLY:'true',NEXT_PUBLIC_SUPABASE_URL:url}),undefined);
  for(const mode of ['production','development',undefined]){
   assert.equal(evaluate({NODE_ENV:mode,AUTH_INTEGRATION_TEST_ONLY:'true',NEXT_PUBLIC_SUPABASE_URL:url}),'normal-gate');
  }
  assert.equal(evaluate({NODE_ENV:'test',NEXT_PUBLIC_SUPABASE_URL:url}),'normal-gate');
 }
});
test('integration shortcut rejects hosted and ambiguous endpoints',()=>{
 for(const url of [undefined,'https://project.supabase.co','http://localhost:54321.evil.example','http://localhost:54321@evil.example','http://127.0.0.1:54321/path','http://localhost:54321/','http://localhost:54322']){
  assert.throws(()=>evaluate({NODE_ENV:'test',AUTH_INTEGRATION_TEST_ONLY:'true',NEXT_PUBLIC_SUPABASE_URL:url}),/local Supabase instance/);
 }
});
