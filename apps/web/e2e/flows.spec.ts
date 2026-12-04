// Every user flow in the web app, end to end in a real browser.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import WebSocket from 'ws';
import { CHANNEL, encodeAudioFrame } from '@interviewly/contracts';
import { pdfWithText } from '../../api/test/helpers/files';

const API = process.env.E2E_API!;
const PASSWORD = 'correct horse battery staple';

function lastMail(to: string, contains: string): string {
  const file = `${process.env.E2E_MAIL_DIR}/outbox.jsonl`;
  if (!existsSync(file)) return '';
  const mails = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((m) => m.to === to && m.text.includes(contains));
  return mails.at(-1)?.text.match(/https?:\/\/\S+/)?.[0] ?? '';
}
async function waitMail(to: string, contains: string) {
  for (let i = 0; i < 50; i++) { const l = lastMail(to, contains); if (l) return l; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(`no ${contains} email for ${to}`);
}
const newEmail = () => `web-${randomBytes(4).toString('hex')}@example.com`;

async function signUpAndVerify(page: Page, email: string, name = 'Sara Ahmed') {
  await page.goto('/signup');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const link = await waitMail(email, 'verify-email');
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.waitForURL(/\/signin/);
}

/** The app's own form error (Next.js also renders an empty role="alert" route announcer). */
const formError = (page: Page) => page.locator('.alert-error');

/** Signs in; by default waits until the app has left the sign-in page. */
async function signIn(page: Page, email: string, password = PASSWORD, expectSuccess = true) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  if (expectSuccess) await page.waitForURL((u) => !u.pathname.startsWith('/signin'));
  else await expect(formError(page)).toBeVisible();
}

async function apiToken(email: string, password = PASSWORD) {
  const r = await fetch(`${API}/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  return (await r.json()).accessToken as string;
}

test('landing page, sign-up with email confirmation, sign-in, dashboard checklist, sign-out', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Walk into every interview already rehearsed.');
  await page.getByRole('link', { name: 'Start practising free' }).first().click();
  await expect(page).toHaveURL(/\/signup$/);

  const email = newEmail();
  await signUpAndVerify(page, email);
  await expect(page.getByText('Email confirmed. Sign in to continue.')).toBeVisible();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: 'Welcome, Sara' })).toBeVisible();
  await expect(page.getByText('4 of 4 setup steps left')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/app/settings');
  await expect(page).toHaveURL(/\/signin\?next=%2Fapp%2Fsettings/);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/app\/settings$/); // returns to the page asked for
});

test('sign-up and sign-in mistakes are explained', async ({ page }) => {
  const email = newEmail();
  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('short');
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  // The browser blocks a too-short password before anything is sent.
  expect(await page.getByLabel('Password').evaluate((el: HTMLInputElement) => el.validity.tooShort)).toBe(true);
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();

  // An address that is already registered is refused by the server.
  const taken = newEmail();
  await signUpAndVerify(page, taken);
  await page.goto('/signup');
  await page.getByLabel('Email').fill(taken);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(formError(page)).toContainText('already exists');

  await page.goto('/signin');
  await signIn(page, 'nobody@example.com', 'whatever password 1', false);
  await expect(formError(page)).toContainText(/match/i);
});

test('resumes: paste a job description, upload a PDF resume, both get read; delete one', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  await page.getByRole('link', { name: 'Resume and jobs' }).click();

  await page.getByLabel('Job description').check();
  await page.getByLabel('Title').fill('Acme backend role');
  await page.getByRole('tab', { name: 'Paste text' }).click();
  await page.getByLabel('Text').fill('Acme is hiring a backend engineer to build payments services with Node.js, PostgreSQL and Kafka. You will own reliability.');
  await page.getByRole('button', { name: 'Add document' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toBeVisible();

  await page.getByLabel('Resume', { exact: true }).check();
  await page.getByRole('tab', { name: 'Upload a file' }).click();
  await page.getByLabel('File').setInputFiles({ name: 'Sara Ahmed CV.pdf', mimeType: 'application/pdf', buffer: pdfWithText(['Sara Ahmed', 'Senior Backend Engineer at Indus Ledger, 2021 to present', 'Cut checkout latency from 900 ms to 250 ms', 'Skills: Node.js, PostgreSQL, Redis']) });
  await page.getByRole('button', { name: 'Add document' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toBeVisible();

  const list = page.getByRole('region', { name: 'Your documents' });
  await expect(list.getByText('Sara Ahmed CV')).toBeVisible();
  await expect(list.getByText('Ready')).toHaveCount(2, { timeout: 15_000 });

  await page.goto('/app');
  await expect(page.getByText('2 of 4 setup steps left')).toBeVisible();

  await page.goto('/app/resumes');
  await page.getByRole('button', { name: 'Delete Acme backend role' }).click();
  await expect(page.getByRole('region', { name: 'Your documents' }).getByText('Acme backend role')).toHaveCount(0);
});

test('desktop sign-in approval hands a one-time code to the app, which exchanges it with its verifier', async ({ page }) => {
  const email = newEmail();
  const verifier = randomBytes(48).toString('base64url');
  const q = new URLSearchParams({ challenge: createHash('sha256').update(verifier).digest('base64url'), method: 'S256', state: randomBytes(16).toString('base64url'), fingerprint: randomBytes(16).toString('hex'), platform: 'MACOS', appVersion: '0.1.0', label: 'Test Mac' });
  // Signed out: the page sends the user to sign in first and comes back.
  await page.goto(`/desktop/authorize?${q}`);
  await expect(page).toHaveURL(/\/signin\?next=/);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  const link = await waitMail(email, 'verify-email');
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
  await page.goto(`/signin?next=${encodeURIComponent(`/desktop/authorize?${q}`)}`);
  await signIn(page, email);

  await expect(page.getByRole('heading', { name: 'Sign in to the desktop app?' })).toBeVisible();
  await expect(page.getByText('Test Mac')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in on this computer' }).click();
  const open = page.getByRole('link', { name: 'Open Interviewly' });
  await expect(open).toBeVisible();
  const href = (await open.getAttribute('href'))!;
  expect(href).toMatch(/^interviewly:\/\/auth\?code=[^&]+&state=/);
  expect(new URL(href).searchParams.get('state')).toBe(q.get('state'));

  const r = await fetch(`${API}/v1/auth/desktop/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: new URL(href).searchParams.get('code'), codeVerifier: verifier }) });
  expect(r.status).toBe(200);
  expect((await r.json()).refreshToken).toBeTruthy();

  // The approval page hands over to the interviewly:// link; check the device list in a fresh tab.
  const settings = await page.context().newPage();
  await settings.goto('/app/settings');
  const computers = settings.getByRole('region', { name: 'Signed-in computers' });
  await expect(computers.getByText('Test Mac')).toBeVisible();
  await computers.getByRole('button', { name: 'Sign out' }).click();
  await expect(settings.getByText('No computers yet')).toBeVisible();
});

test('history shows a live session with its transcript and suggested answer; other users cannot open it', async ({ page, browser }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  // Run a short live session over the real-time API, as the desktop app would.
  const token = await apiToken(email);
  const s = await (await fetch(`${API}/v1/sessions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ company: 'Acme', role: 'Backend engineer', recordingReminderAccepted: true, policyVersion: '2026-12' }) })).json();
  const ws = new WebSocket(`${s.ws.url}?ticket=${s.ws.ticket}`);
  const events: any[] = [];
  ws.on('message', (d) => events.push(JSON.parse(String(d))));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ type: 'session.start', data: { clientVersion: 'e2e', platform: 'WINDOWS', sttMode: 'CLOUD' } }));
  const RATE = 16000, frame = (amp: number) => { const p = new Int16Array(640); for (let i = 0; i < 640; i++) p[i] = Math.round(Math.sin((2 * Math.PI * 220 * i) / RATE) * amp * 32767); return p; };
  let seq = 0;
  for (let i = 0; i < 38; i++) ws.send(encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq, captureMs: seq++ * 40, pcm: frame(0.3) }));
  for (let i = 0; i < 20; i++) ws.send(encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq, captureMs: seq++ * 40, pcm: frame(0) }));
  for (let i = 0; i < 100 && !events.some((e) => e.type === 'answer.done'); i++) await new Promise((r) => setTimeout(r, 50));
  ws.send(JSON.stringify({ type: 'session.end', data: {} }));
  await new Promise((r) => ws.once('close', r));

  await page.getByRole('link', { name: 'History', exact: true }).click();
  await page.getByRole('link', { name: 'Acme, Backend engineer' }).click();
  await expect(page.getByRole('heading', { name: 'Acme, Backend engineer' })).toBeVisible();
  await expect(page.getByText('Tell me about a time you handled a production incident under pressure.')).toBeVisible();
  await expect(page.getByText('Suggested answer', { exact: true })).toBeVisible();
  const url = page.url();

  const other = await browser.newPage();
  const otherEmail = newEmail();
  await signUpAndVerify(other, otherEmail, 'Other Person');
  await signIn(other, otherEmail);
  const res = await other.goto(url);
  expect(res?.status()).toBe(404);
  await other.close();
});

test('settings: profile and answer preferences are saved', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  await page.goto('/app/settings');
  await page.getByLabel('Name').fill('Sara A.');
  await page.getByLabel('Answer style').selectOption('star');
  await page.getByLabel('Your instructions for answers').fill('Mention my AWS certification when relevant.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Name')).toHaveValue('Sara A.');
  await expect(page.getByLabel('Answer style')).toHaveValue('star');
  await expect(page.getByLabel('Your instructions for answers')).toHaveValue('Mention my AWS certification when relevant.');
});

test('forgot password: reset link, new password works, old one does not', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const link = await waitMail(email, 'reset-password');
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await page.getByLabel('New password').fill('a brand new passphrase 42');
  await page.getByRole('button', { name: 'Save password' }).click();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.waitForURL(/\/signin/);
  await signIn(page, email, PASSWORD, false);
  await signIn(page, email, 'a brand new passphrase 42');
  await expect(page).toHaveURL(/\/app$/);
});

test('delete account asks for confirmation, then signs out', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  await page.goto('/app/settings');
  // Download my data first.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download my data first' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^interviewly-data-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(readFileSync((await download.path())!, 'utf8'));
  expect(data.account.email).toBe(email);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('region', { name: 'Delete account' }).locator('.alert-error')).toContainText('Type DELETE');
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL(/\/\?deleted=1$/);
  await page.goto('/signin');
  await signIn(page, email, PASSWORD, false);
});

test('security headers are set and tokens are not readable by page scripts', async ({ page }) => {
  const email = newEmail();
  const res = await page.goto('/');
  const h = res!.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  await signUpAndVerify(page, email);
  await signIn(page, email);
  expect(await page.evaluate(() => document.cookie)).not.toMatch(/iv_at|iv_rt/);
  const cookies = await page.context().cookies();
  expect(cookies.filter((c) => c.name.startsWith('iv_')).every((c) => c.httpOnly && c.sameSite === 'Lax')).toBe(true);
});

test('billing: buy an hour pack on the hosted checkout, see the hours, request a refund; a declined card charges nothing', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  await page.getByRole('link', { name: 'Hours and billing' }).click();
  await expect(page.getByTestId('balance')).toHaveText('20 min'); // free trial
  await page.getByRole('button', { name: 'Buy Hour pack, 3 h' }).click();
  await expect(page.getByRole('heading', { name: 'Test payment' })).toBeVisible();
  await expect(page.getByText('PKR 2,000')).toBeVisible();
  await page.getByRole('button', { name: 'Pay' }).click();
  await page.waitForURL(/\/app\/billing\?checkout=done/);
  await expect(page.getByText('Payment confirmed. Your hours are ready.')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('balance')).toHaveText('3 h 20 min');

  await page.getByRole('button', { name: 'Request refund' }).click();
  await expect(page.getByText('Refund requested.')).toBeVisible();

  await page.getByRole('button', { name: 'Buy Hour pack, 10 h' }).click();
  await page.getByRole('button', { name: 'Decline card' }).click();
  await page.waitForURL(/checkout=canceled/);
  await expect(page.getByText('The payment was not completed. Nothing was charged.')).toBeVisible();
});

test('billing: subscribe to Pro, then cancel in one click', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  await page.goto('/app/billing');
  await page.getByRole('button', { name: 'Choose Pro' }).click();
  await page.getByRole('button', { name: 'Pay' }).click();
  await page.waitForURL(/checkout=done/);
  await expect(page.getByText('Payment confirmed. Your hours are ready.')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('region', { name: 'Your plan' })).toContainText('Pro: 15 h a month');
  await page.getByRole('button', { name: 'Cancel plan' }).click();
  await expect(page.getByText('Canceled. Your hours stay usable until they expire.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Canceled. Your hours stay usable until they expire.')).toBeVisible();
  await expect(page.getByText(/^Ends /)).toBeVisible();
});

test('mock interview pages: start, the interview room, finish early, and the report', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  await page.getByRole('link', { name: 'Mock interviews' }).click();
  await expect(page.getByText('0 of 1 used')).toBeVisible();
  await page.getByLabel('Questions').selectOption('3');
  await page.getByLabel('Role').fill('Backend engineer');
  await page.getByRole('button', { name: 'Start mock interview' }).click();
  await page.waitForURL(/\/app\/mock\/[0-9a-f-]+$/);
  await expect(page.getByText('Question 1 of 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start answering' })).toBeVisible();
  await page.goto('/app/mock');
  await expect(page.getByText('1 of 1 used')).toBeVisible();
  const href = await page.getByRole('link', { name: 'Report' }).first().getAttribute('href');
  const id = href!.split('/')[3];
  // Finishing without answering still gives a report that says so.
  const token = await apiToken(email);
  await fetch(`${API}/v1/mock-sessions/${id}/finish`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' });
  await page.goto(`/app/mock/${id}/report`);
  await expect(page.getByRole('heading', { name: /report$/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('0 of 3 questions answered')).toBeVisible();
  await expect(page.getByText('No answer was recorded.').first()).toBeVisible();
  await page.goto('/app/sessions');
  await expect(page.getByRole('cell', { name: 'Mock' }).first()).toBeVisible();
});
