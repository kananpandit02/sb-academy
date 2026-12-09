import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('membership foundation restricts client access to self reads',()=>{
 const sql=read('docs/v1.1/account-role-foundation.sql');
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/revoke all on public\.account_role_memberships from public, anon, authenticated/i);
 assert.match(sql,/grant select on public\.account_role_memberships to authenticated/i);
 assert.match(sql,/auth\.uid\(\)\) = user_id/i);
 assert.doesNotMatch(sql,/grant\s+(insert|update|delete|all)/i);
});
test('workspace discovery requires active account and MFA for staff',()=>{
 const source=read('apps/web/lib/auth/workspace-memberships.ts');
 assert.match(source,/profile\.status !== 'active'/);
 assert.match(source,/claims\.aal !== 'aal2'/);
 assert.match(source,/if \(!memberships\)/);
 const account=read('apps/web/lib/auth/server.ts');
 assert.match(account,/claims\.aal==='aal2'[\s\S]*?account_role_memberships!account_role_memberships_user_id_fkey\(role\)'\)\s*\.eq\('id',user\.id\)/);
 assert.match(source,/membershipReady:false/);
});
test('existing privileged guard remains authoritative',()=>{
 const source=read('apps/web/lib/auth/privileged-access.ts');
 assert.match(source,/allowedRoles\.includes\(account\.profile\.role\)/);
 assert.match(source,/claims\.aal!=='aal2'/);
});

test('server authenticates the exact bearer before using its claims',()=>{
 const source=read('apps/web/lib/auth/server.ts');
 assert.match(source,/const token=sessionData\.session\?\.access_token/);
 assert.match(source,/getUser\(token\)[\s\S]*?if\(error\|\|!user\|\|!user\.email_confirmed_at\)return null;\s*const claims=readVerifiedClaims\(token,user\.id\)/);
 assert.match(source,/payload\.sub!==userId/);
 assert.match(source,/client\.rpc\('selected_account_workspace'\)/);
});

test('the read-only account proxy refreshes cookies before the page authenticates',()=>{
 const proxy=read('apps/web/proxy.ts');
 const page=read('apps/web/app/[locale]/account/page.tsx');
 assert.match(proxy,/request\.method==='GET'\|\|request\.method==='HEAD'/);
 assert.match(proxy,/await client\.auth\.getSession\(\);\s*}\s*else\s*{\s*await client\.auth\.getClaims\(\)/);
 assert.match(proxy,/response\.headers\.set\('Cache-Control','private, no-store'\)/);
 assert.match(page,/const primary=await primaryAccount\(\);if\(!primary\)redirect/);
 assert.match(page,/await validateCurrentDevice\(\)/);
});
