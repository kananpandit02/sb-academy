const assert = require('node:assert/strict');
const {execFileSync, spawn} = require('node:child_process');
const {createHmac, randomBytes} = require('node:crypto');
const {performance} = require('node:perf_hooks');
const {readFileSync} = require('node:fs');
const {setTimeout: delay} = require('node:timers/promises');
const {createClient} = require('@supabase/supabase-js');
const {chromium} = require('playwright');

const app = 'http://localhost:3103';
const fixture = {
  email: 'workspace-owner@example.test',
  original: randomBytes(20).toString('hex') + 'Aa!0',
  updated: randomBytes(20).toString('hex') + 'Aa!0',
};

function local(url) {
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(url).hostname), 'Use a disposable local environment');
  return url;
}

function checked(result, message) {
  assert.ok(!result.error, message + (result.error?.message ? ' — ' + result.error.message : ''));
  return result.data;
}

async function emailCode(mailpit, subject) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const response = await fetch(mailpit + '/api/v1/messages');
    if (response.ok) {
      const {messages} = await response.json();
      const match = messages.find(m => m.Subject === subject && m.To.some(to => to.Address === fixture.email));
      if (match) {
        const email = await (await fetch(mailpit + '/api/v1/message/' + encodeURIComponent(match.ID))).json();
        const code = (email.Text + ' ' + email.HTML).match(/Verification code\s+(\d{6})\b/)?.[1];
        assert.ok(code, 'Email contains a six-digit verification token');
        return code;
      }
    }
    await delay(200);
  }
  throw new Error('Expected email did not arrive in local Mailpit');
}

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = secret.toUpperCase().replace(/=+$/, '').split('').map(char => {
    const index = alphabet.indexOf(char);
    assert.ok(index >= 0, 'Invalid test authenticator secret');
    return index.toString(2).padStart(5, '0');
  }).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map(byte => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', key).update(counter).digest();
  const offset = hash.at(-1) & 15;
  return ((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
}

async function signupAndRecover(config) {
  const url = local(config.API_URL);
  const mailpit = local(config.MAILPIT_URL ?? config.INBUCKET_URL ?? 'http://127.0.0.1:54324');
  const auth = createClient(url, config.PUBLISHABLE_KEY ?? config.ANON_KEY, {auth:{persistSession:false, autoRefreshToken:false}});
  const signup = checked(await auth.auth.signUp({email:fixture.email, password:fixture.original}), 'Sign up');
  assert.equal(signup.session, null, 'Unverified registration cannot create a session');
  assert.ok((await auth.auth.signInWithPassword({email:fixture.email, password:fixture.original})).error, 'Unverified account cannot sign in');
  const token = await emailCode(mailpit, 'Workspace CI verification');
  const verified = checked(await auth.auth.verifyOtp({email:fixture.email, token, type:'signup'}), 'Verify signup token');
  assert.ok(verified.user?.email_confirmed_at);
  assert.equal(verified.user.id, signup.user.id);

  checked(await auth.auth.signOut(), 'Sign out verified account');
  checked(await auth.auth.resetPasswordForEmail(fixture.email), 'Request password recovery');
  const recoveryCode = await emailCode(mailpit, 'Workspace CI recovery');
  checked(await auth.auth.verifyOtp({email:fixture.email, token:recoveryCode, type:'recovery'}), 'Verify recovery token');
  const recovered = checked(await auth.auth.updateUser({password:fixture.updated}), 'Set recovered password');
  assert.equal(recovered.user.id, verified.user.id);
  checked(await auth.auth.signOut(), 'Sign out recovery session');
  assert.ok((await auth.auth.signInWithPassword({email:fixture.email, password:fixture.original})).error, 'Old password is rejected');
  console.log('Local Auth registration, email OTP, and recovery passed');

  assert.match(verified.user.id, /^[0-9a-f-]{36}$/i);
  execFileSync('psql', [local(config.DB_URL), '-X', '-v', 'ON_ERROR_STOP=1'], {
    input: `begin;
    update public.profiles set role='developer', status='active' where id='${verified.user.id}';
    insert into public.account_role_memberships(user_id,role)
    select '${verified.user.id}', role from unnest(enum_range(null::public.account_role)) r(role) on conflict do nothing;
    commit;`,
  });
}

async function waitForApp() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(app + '/en/login')).ok) return; } catch {}
    await delay(250);
  }
  throw new Error('Production build did not become ready');
}

async function signIn(page) {
  await page.goto(app + '/en/login');
  await page.getByLabel('Email address').fill(fixture.email);
  await page.getByLabel('Password', {exact:true}).fill(fixture.updated);
  await page.getByRole('button', {name:'Sign in', exact:true}).click();
  await page.waitForURL('**/en/account');
}

async function verifyWorkspaces(page) {
  await signIn(page);
  await page.getByRole('heading', {name:'Secure your staff account'}).waitFor();
  assert.equal(await page.getByRole('combobox', {name:'Switch Workspace'}).count(), 0);
  assert.equal(await page.getByRole('heading', {name:'Developer Console'}).count(), 0);
  await page.getByRole('button', {name:'Set up authenticator'}).click();
  const secretNode = page.locator('code');
  await secretNode.waitFor();
  const secret = (await secretNode.textContent()).trim();
  if (Date.now() % 30000 > 27000) await delay(3200);
  await page.getByLabel('Six-digit authenticator code').fill(totp(secret));
  await page.getByRole('button', {name:'Verify authenticator'}).click();
  await page.getByRole('heading', {name:'Developer Console'}).waitFor();

  const selector = page.getByRole('combobox', {name:'Switch Workspace'});
  const roles = [
    ['super_admin', 'Super Admin Portal'],
    ['developer', 'Developer Console'],
    ['admin', 'Academy Control Center'],
    ['educator', 'Teacher Studio'],
    ['student', 'Student workspace'],
  ];
  assert.equal(await selector.locator('option').count(), roles.length);
  const sessions = [];
  for (const [role, title] of roles) {
    await selector.selectOption(role);
    await page.getByRole('button', {name:'Switch workspace',exact:true}).click();
    await page.getByRole('heading', {name:title,exact:true}).waitFor();
    assert.equal(await selector.inputValue(), role);
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    assert.equal(fits, true, title + ' fits the mobile viewport');
    const cookies = await page.context().cookies(app);
    sessions.push({title, cookie:cookies.map(({name,value}) => name + '=' + value).join('; ')});
    console.log(title + ' verified');
  }
  await measureWorkspaceRequests(sessions);
  await page.reload();
  await page.getByRole('heading', {name:'Student workspace', exact:true}).waitFor();
  await page.getByRole('button', {name:'Sign out'}).click();
  await page.waitForURL('**/en/login');
  await signIn(page);
  await page.getByLabel('Six-digit authenticator code').waitFor();
  assert.equal(await page.getByRole('heading', {name:'Student workspace', exact:true}).count(), 0);
  console.log('Existing MFA factor survives sign out and sign in');
}

async function measureWorkspaceRequests(sessions) {
  let totalFailures = 0;
  for (const clients of [10, 50, 100, 250, 500, 1000]) {
    const durations = [];
    const start = performance.now();
    await Promise.all(Array.from({length:clients}, async (_,index) => {
      const {cookie,title} = sessions[index % sessions.length];
      const started = performance.now();
      try {
        const response = await fetch(app + '/en/account', {
          headers:{Cookie:cookie}, redirect:'manual', signal:AbortSignal.timeout(90000),
        });
        const html = await response.text();
        if (response.status === 200 && html.includes('>' + title + '</h2>')) {
          durations.push(performance.now() - started);
        }
      } catch {}
    }));
    durations.sort((a,b) => a - b);
    const failures = clients - durations.length;
    totalFailures += failures;
    console.log(JSON.stringify({
      concurrentRequests:clients, failures,
      p95Ms:durations.length ? Math.round(durations[Math.ceil(durations.length * .95) - 1]) : null,
      durationMs:Math.round(performance.now() - start),
    }));
  }
  assert.equal(totalFailures, 0, 'Authenticated requests must return the selected workspace');
}

async function main() {
  const config = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  await signupAndRecover(config);
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL:local(config.API_URL),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:config.PUBLISHABLE_KEY ?? config.ANON_KEY,
    NEXT_TELEMETRY_DISABLED:'1',
  });
  execFileSync('npm', ['run', 'build'], {stdio:'inherit'});
  const next = require.resolve('next/dist/bin/next');
  const server = spawn(process.execPath, [next, 'start', '--hostname', '127.0.0.1', '--port', '3103'], {cwd:'apps/web',stdio:'inherit'});
  let browser;
  try {
    await waitForApp();
    browser = await chromium.launch();
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await verifyWorkspaces(page);
  } finally {
    try { await browser?.close(); } finally { server.kill(); }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
