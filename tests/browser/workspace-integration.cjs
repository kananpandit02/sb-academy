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

async function emailToken(mailpit, type, delivered) {
  let observed = [];
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await fetch(new URL('/api/v1/messages', mailpit));
    assert.ok(response.ok, 'Mailpit API returned HTTP ' + response.status);
    const {messages = []} = await response.json();
    observed = messages.map(message => message.Subject);
    const match = messages.find(message => !delivered.has(message.ID)
      && message.To?.some(to => to.Address?.toLowerCase() === fixture.email));
    if (match) {
      delivered.add(match.ID);
      const email = await (await fetch(new URL('/api/v1/message/' + encodeURIComponent(match.ID), mailpit))).json();
      const body = (email.Text ?? '') + ' ' + (email.HTML ?? '');
      const token = body.match(/Verification code\s+(\d{6})\b/)?.[1];
      if (token) return {email:fixture.email, token, type};
      const link = (body.replaceAll('&amp;', '&').match(/https?:\/\/[^\s"<]+\/auth\/v1\/verify\?[^\s"<]+/) ?? [])[0];
      assert.ok(link, 'Delivered mail has no verification token or link');
      const url = new URL(local(link));
      assert.equal(url.searchParams.get('type'), type);
      const token_hash = url.searchParams.get('token');
      assert.ok(token_hash, 'Confirmation link has no verification token');
      return {token_hash, type};
    }
    await delay(250);
  }
  throw new Error('No matching ' + type + ' email in local Mailpit. Subjects seen: ' + observed.join(', '));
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
  const delivered = new Set();
  const signup = checked(await auth.auth.signUp({email:fixture.email, password:fixture.original}), 'Sign up');
  assert.equal(signup.session, null, 'Unverified registration cannot create a session');
  assert.ok((await auth.auth.signInWithPassword({email:fixture.email, password:fixture.original})).error, 'Unverified account cannot sign in');
  const verified = checked(await auth.auth.verifyOtp(await emailToken(mailpit,'signup',delivered)), 'Verify signup token');
  assert.ok(verified.user?.email_confirmed_at);
  assert.equal(verified.user.id, signup.user.id);

  checked(await auth.auth.signOut(), 'Sign out verified account');
  checked(await auth.auth.resetPasswordForEmail(fixture.email), 'Request password recovery');
  checked(await auth.auth.verifyOtp(await emailToken(mailpit,'recovery',delivered)), 'Verify recovery token');
  const recovered = checked(await auth.auth.updateUser({password:fixture.updated}), 'Set recovered password');
  assert.equal(recovered.user.id, verified.user.id);
  checked(await auth.auth.signOut(), 'Sign out recovery session');
  assert.ok((await auth.auth.signInWithPassword({email:fixture.email, password:fixture.original})).error, 'Old password is rejected');
  console.log('Local Auth registration, email OTP, and recovery passed');

  return verified.user.id;
}

function configureFixtureRoles(config, userId) {
  assert.match(userId, /^[0-9a-f-]{36}$/i);
  execFileSync('psql', [local(config.DB_URL), '-X', '-v', 'ON_ERROR_STOP=1'], {
    input: `begin;
    update public.profiles set role='developer', status='active' where id='${userId}';
    insert into public.account_role_memberships(user_id,role)
    select '${userId}', role from unnest(enum_range(null::public.account_role)) r(role) on conflict do nothing;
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
  // A stale pre-MFA server snapshot may require explicit device enrollment.
  await page.getByRole('heading', {name:'Developer Console'}).or(page.getByRole('button', {name:'Register this browser',exact:true})).first().waitFor();
  const register=page.getByRole('button',{name:'Register this browser',exact:true});
  if(await register.count())await register.click();
  await page.getByRole('heading', {name:'Developer Console'}).waitFor();
  await page.getByRole('heading',{name:'Registered devices',exact:true}).waitFor();
  assert.ok((await page.context().cookies(app)).some(c=>c.name==='__Host-sb-device'&&c.httpOnly&&c.secure),'Production device cookie must be HttpOnly and Secure');
  console.log('Production-mode device admission passed in the disposable environment');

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
    if (role === 'educator') {
      const course = page.getByRole('heading',{name:'Create a course',exact:true}).locator('..');
      await course.getByLabel('Title').fill('Workspace CI Mathematics');
      await course.getByLabel('Academic level').fill('UG');
      await course.getByRole('button',{name:'Create draft course'}).click();
      await page.getByRole('heading',{name:'Workspace CI Mathematics',exact:true}).waitFor();
      console.log('Educator created a draft through the real course form');
      await page.getByText('Advanced question builder',{exact:true}).click();
      await page.getByLabel('Collection title',{exact:true}).fill('CI Algebra question collection');
      await page.getByLabel('Question text',{exact:true}).fill('What is 2 + 2?');
      await page.getByLabel('Option 1',{exact:true}).fill('4');
      await page.getByLabel('Option 2',{exact:true}).fill('5');
      await page.getByLabel('I have reviewed the questions, answer keys and marking rules.').check();
      await page.getByRole('button',{name:'Save advanced collection',exact:true}).click();
      await page.getByText('Advanced question collection saved.',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Load collections',exact:true}).click();
      await page.getByRole('heading',{name:'CI Algebra question collection',exact:true}).waitFor();
      await page.getByRole('button',{name:'Review questions and keys',exact:true}).click();
      await page.getByText('What is 2 + 2?',{exact:true}).waitFor();
      console.log('Advanced question creation, catalog and owned question review passed');
      const batchForm=page.getByRole('heading',{name:'Create a batch',exact:true}).locator('..');
      await batchForm.getByLabel('Select a draft course').selectOption({label:'Workspace CI Mathematics'});
      await batchForm.getByLabel('Title',{exact:true}).fill('CI Mathematics batch');
      await batchForm.getByRole('button',{name:'Create batch',exact:true}).click();
      await page.getByRole('heading',{name:'CI Mathematics batch',exact:true}).waitFor();
      const courseCard=page.getByRole('heading',{name:'Workspace CI Mathematics',exact:true}).locator('..');
      await courseCard.getByLabel('I confirm that this course can be visible to active students.').check();
      await courseCard.getByRole('button',{name:'Publish course',exact:true}).click();
      const seriesPanel=page.getByRole('heading',{name:'Test series management',exact:true}).locator('..');
      await seriesPanel.getByLabel('Series title',{exact:true}).fill('CI Free Algebra series');
      await seriesPanel.getByRole('button',{name:'Create draft series',exact:true}).click();
      await seriesPanel.getByRole('heading',{name:'CI Free Algebra series',exact:true}).waitFor();
      console.log('Free test series draft created through real educator workflow');
      const studio=page.getByRole('heading',{name:'Advanced examination studio',exact:true}).locator('..');
      await studio.getByRole('button',{name:'Load examinations and question collections',exact:true}).click();
      await studio.getByLabel('Teaching batch',{exact:true}).or(studio.getByRole('alert')).first().waitFor();
      assert.equal(await studio.getByRole('alert').count(),0,await studio.innerText());
      await studio.getByLabel('Teaching batch',{exact:true}).selectOption({label:'CI Mathematics batch'});
      const collection=studio.getByLabel('Reviewed question collection',{exact:true});
      const collectionOption=collection.locator('option').filter({hasText:'CI Algebra question collection'});
      await collectionOption.waitFor({state:'attached'});
      await collection.selectOption(await collectionOption.getAttribute('value'));
      await studio.getByLabel('Examination title',{exact:true}).fill('CI Advanced Algebra exam');
      const ist = offset => new Date(Date.now()+19800000+offset*60000).toISOString().slice(0,16);
      await studio.getByLabel('Opens (IST)',{exact:true}).fill(ist(30));
      await studio.getByLabel('Closes (IST)',{exact:true}).fill(ist(150));
      await studio.getByLabel('Confirm creation of an immutable question snapshot').check();
      await studio.getByRole('button',{name:'Create examination draft',exact:true}).click();
      await studio.getByText('Draft created. Reload to see updated records.',{exact:true}).waitFor();
      console.log('Advanced examination draft and immutable question snapshot created');
    }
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
    const failureKinds = {};
    const recordFailure = kind => { failureKinds[kind]=(failureKinds[kind]??0)+1; };
    const byWorkspace = new Map(sessions.map(({title}) => [title, []]));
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
          const elapsed = performance.now() - started;
          durations.push(elapsed);
          byWorkspace.get(title).push(elapsed);
        } else recordFailure(response.status===200 ? 'workspace_not_rendered' : 'http_'+response.status);
      } catch(error) { recordFailure(error.name ?? 'request_error'); }
    }));
    const p95 = samples => {
      samples.sort((a,b) => a - b);
      return samples.length ? Math.round(samples[Math.ceil(samples.length * .95) - 1]) : null;
    };
    const failures = clients - durations.length;
    totalFailures += failures;
    console.log(JSON.stringify({
      concurrentRequests:clients, failures, failureKinds,
      p95Ms:p95(durations),
      workspaceP95Ms:Object.fromEntries([...byWorkspace].map(([title, samples]) => [title, p95(samples)])),
      durationMs:Math.round(performance.now() - start),
    }));
  }
  assert.equal(totalFailures, 0, 'Authenticated requests must return the selected workspace');
}

async function main() {
  const config = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  let registrationFailure;
  let userId;
  try {
    userId = await signupAndRecover(config);
  } catch (error) {
    registrationFailure = error;
    console.error(error.message);
    // Keep browser and load evidence available when the local mail path fails.
    fixture.email = 'workspace-browser@example.test';
    const admin = createClient(local(config.API_URL),config.SECRET_KEY ?? config.SERVICE_ROLE_KEY,
      {auth:{persistSession:false,autoRefreshToken:false}});
    const account = checked(await admin.auth.admin.createUser({
      email:fixture.email,password:fixture.updated,email_confirm:true,
    }), 'Provision isolated browser test account');
    userId = account.user.id;
  }
  configureFixtureRoles(config,userId);
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL:local(config.API_URL),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:config.PUBLISHABLE_KEY ?? config.ANON_KEY,
    NEXT_TELEMETRY_DISABLED:'1',
    AUTH_DEVICE_MANAGEMENT_ENABLED:'true',
    ADVANCED_QUESTION_ENABLED:'true',
    TEST_SERIES_MANAGEMENT_ENABLED:'true',
    TEST_SCHEDULING_ENABLED:'true',
    TEST_ACCESS_ENABLED:'true',
    ADVANCED_EXAM_ENABLED:'true',
    ADVANCED_STUDENT_EXAM_ENABLED:'true',
    AUTH_DEVICE_HMAC_SECRET:randomBytes(32).toString('hex'),
    SUPABASE_SERVICE_ROLE_KEY:config.SECRET_KEY ?? config.SERVICE_ROLE_KEY,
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
    if (registrationFailure) throw registrationFailure;
  } finally {
    try { await browser?.close(); } finally { server.kill(); }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
