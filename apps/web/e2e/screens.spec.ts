// Design review screenshots. Runs only when SCREENSHOT_DIR is set.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

test.skip(!process.env.SCREENSHOT_DIR, 'Set SCREENSHOT_DIR to capture screenshots');

test('capture main pages', async ({ page }) => {
  const dir = process.env.SCREENSHOT_DIR!;
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto('/');
  await page.screenshot({ path: `${dir}/landing.png` });
  const email = `shots-${randomBytes(3).toString('hex')}@example.com`;
  await page.goto('/signup');
  await page.screenshot({ path: `${dir}/signup.png` });
  await page.getByLabel('Name').fill('Sara Ahmed');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct horse battery staple');
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const mails = readFileSync(`${process.env.E2E_MAIL_DIR}/outbox.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((m) => m.to === email);
  await page.goto(mails.at(-1).text.match(/https?:\/\/\S+/)[0].replace(/^https?:\/\/[^/]+/, ''));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct horse battery staple');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/app$/);
  await page.screenshot({ path: `${dir}/dashboard.png`, fullPage: true });
  await page.goto('/app/resumes');
  await page.screenshot({ path: `${dir}/resumes.png`, fullPage: true });
  await page.goto('/app/settings');
  await page.screenshot({ path: `${dir}/settings.png`, fullPage: true });
  await page.goto('/app/billing');
  await page.screenshot({ path: `${dir}/billing.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await page.screenshot({ path: `${dir}/dashboard-phone.png`, fullPage: true });
});
