// Mock interview with a real microphone path: Chrome's fake capture device plays tone bursts, the browser
// streams them to the API, the fake speech provider turns them into an answer. Run with E2E_MEDIA=1.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const PASSWORD = 'correct horse battery staple';
const newEmail = () => `media-${randomBytes(4).toString('hex')}@example.com`;
function lastMail(to: string, contains: string): string {
  const file = `${process.env.E2E_MAIL_DIR}/outbox.jsonl`;
  if (!existsSync(file)) return '';
  return readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((m) => m.to === to && m.text.includes(contains)).at(-1)?.text.match(/https?:\/\/\S+/)?.[0] ?? '';
}
async function signUpAndVerify(page: Page, email: string) {
  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  let link = '';
  for (let i = 0; i < 50 && !link; i++) { link = lastMail(email, 'verify-email'); if (!link) await new Promise((r) => setTimeout(r, 100)); }
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
}
async function signIn(page: Page, email: string) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/signin'));
}

test('mock interview in the browser: answer out loud with the microphone, then read the scored report', async ({ page }) => {
  const email = newEmail();
  await signUpAndVerify(page, email);
  await signIn(page, email);
  await page.getByRole('link', { name: 'Mock interviews' }).click();
  await expect(page.getByText('1 of 1 used').or(page.getByText('0 of 1 used'))).toBeVisible();
  await page.getByLabel('Questions').selectOption('3');
  await page.getByLabel('Role').fill('Backend engineer');
  await page.getByRole('button', { name: 'Start mock interview' }).click();
  await page.waitForURL(/\/app\/mock\/[0-9a-f-]+$/);
  await expect(page.getByText('Question 1 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Start answering' }).click();
  // The fake microphone plays e2e/fixtures/speech.wav (tone bursts); the fake speech provider turns them into an answer.
  await expect(page.getByLabel('What we heard')).toContainText('measuring where the time goes', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText('Question 2 of 3')).toBeVisible();
  await expect(page.getByLabel('What we heard')).toContainText('measuring where the time goes', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Finish early' }).click();
  await page.waitForURL(/\/report$/);
  await expect(page.getByRole('heading', { name: /report$/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('overall')).not.toHaveText('–');
  await expect(page.getByText('2 of 3 questions answered')).toBeVisible();
  await expect(page.getByText('A stronger answer').first()).toBeVisible();
  await expect(page.getByText('No answer was recorded.')).toBeVisible();
});
