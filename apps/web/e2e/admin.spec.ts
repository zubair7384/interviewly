// Staff journey in the browser: two-factor setup is required, then support tickets are solved in the admin
// pages and show up in the audit log.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { totp } from '../../api/src/platform/totp';

const PASSWORD = 'correct horse battery staple';
const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://interviewly:interviewly@127.0.0.1:5432/interviewly_test' } } });
test.afterAll(() => db.$disconnect());

const mailLink = (to: string, path: string) => readFileSync(`${process.env.E2E_MAIL_DIR}/outbox.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((m) => m.to === to && m.text.includes(path)).at(-1)?.text.match(/https?:\/\/\S+/)?.[0].replace(/^https?:\/\/[^/]+/, '');

async function signUp(page: Page, email: string) {
  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.goto(mailLink(email, 'verify-email')!);
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
}
async function signIn(page: Page, email: string, code?: string) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  if (code !== undefined) {
    await page.getByLabel('Code from your authenticator app').fill(code);
    await page.getByRole('button', { name: 'Sign in' }).click();
  }
  await page.waitForURL((u) => !u.pathname.startsWith('/signin'));
}

test('staff need two-factor sign-in, then solve tickets in the admin area, all audited', async ({ page, browser }) => {
  const ticket = `Ticket ${randomBytes(3).toString('hex')}`; // unique per run: the audit log is shared across runs
  // A customer with a session to look into.
  const customerEmail = `cust-${randomBytes(3).toString('hex')}@example.com`;
  const cpage = await browser.newPage();
  await signUp(cpage, customerEmail);
  await cpage.close();
  const customer = await db.user.findUniqueOrThrow({ where: { email: customerEmail } });
  await db.interviewSession.create({ data: { userId: customer.id, mode: 'LIVE', company: 'Orbit Health', status: 'ENDED', billableSeconds: 600 } });

  // The admin account.
  const adminEmail = `admin-${randomBytes(3).toString('hex')}@example.com`;
  await signUp(page, adminEmail);
  await db.user.update({ where: { email: adminEmail }, data: { role: 'ADMIN' } });
  await signIn(page, adminEmail);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Two-factor sign-in needed' })).toBeVisible();

  await page.goto('/app/settings');
  await page.getByRole('button', { name: 'Set up two-factor sign-in' }).click();
  const secret = (await page.getByLabel('Setup key').textContent())!.replace(/\s/g, '');
  await page.getByLabel('Code', { exact: true }).fill(totp(secret));
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByText('Two-factor sign-in is on.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, adminEmail, totp(secret));

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Monthly recurring revenue')).toBeVisible();
  if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/admin-overview.png` });

  // Ticket: "my session failed": find the customer, add 30 minutes.
  await page.getByRole('link', { name: 'Users', exact: true }).click();
  await page.getByLabel('Search users').fill(customerEmail);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('link', { name: customerEmail }).click();
  await expect(page.getByRole('heading', { name: customerEmail })).toBeVisible();
  const credit = page.locator('form.admin-form').filter({ has: page.getByRole('button', { name: 'Adjust time' }) });
  await credit.getByRole('button', { name: 'Adjust time' }).click();
  await expect(credit.locator('input[name=reason]')).toHaveJSProperty('validity.valueMissing', true); // reason is required
  await credit.getByLabel('Reason').fill(`${ticket}: session dropped`);
  await credit.getByRole('button', { name: 'Adjust time' }).click();
  await expect(credit.getByText('Added 30 minutes.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('50 min', { exact: true })).toBeVisible(); // 20-minute trial plus 30
  if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/admin-user.png` });

  // Ticket: "answers were wrong": open the transcript with a reason.
  await page.getByRole('button', { name: 'Open transcript…' }).click();
  const tf = page.locator('form.admin-form').filter({ has: page.getByRole('button', { name: 'Open transcript' }) });
  await tf.getByLabel('Reason').fill('Ticket 502: answer quality');
  await tf.getByRole('button', { name: 'Open transcript' }).click();
  await expect(tf.getByText('Opened. This view is in the audit log.')).toBeVisible();

  // Kill switch for answers.
  await page.getByRole('link', { name: 'Feature flags' }).click();
  const flag = page.locator('li').filter({ hasText: 'ai.answers_enabled' });
  await flag.getByLabel('Value').selectOption('false');
  await flag.getByLabel('Reason').fill('Provider incident drill');
  await flag.getByRole('button', { name: 'Save' }).click();
  await expect(flag.getByText('Flag saved.')).toBeVisible();
  await flag.getByLabel('Value').selectOption('true');
  await flag.getByLabel('Reason').fill('Drill over');
  await flag.getByRole('button', { name: 'Save' }).click();

  // Everything is in the audit log.
  await page.getByRole('link', { name: 'Audit log' }).click();
  for (const a of ['admin.credit_granted', 'admin.transcript_viewed', 'admin.flag_changed']) await expect(page.getByRole('cell', { name: a }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: `${ticket}: session dropped` })).toBeVisible();

  // A customer cannot open the admin area.
  const c2 = await browser.newPage();
  await signIn(c2, customerEmail);
  const res = await c2.goto('/admin');
  expect(res?.status()).toBe(404);
  await c2.close();
});
