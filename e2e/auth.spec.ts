import { expect, heading, login, signIn, test, USERS } from './fixtures';

test('signed-out visitors are sent to sign in, then back to where they were going', async ({ page }) => {
  await page.goto('/patients');
  await expect(page).toHaveURL(/\/login\?next=%2Fpatients/);
  await signIn(page, USERS.admin, undefined, page.url());
  await expect(page).toHaveURL(/\/patients$/);
  await expect(heading(page)).toHaveText('Patients');
});

test('a wrong password shows a clear error and stays on the sign-in page', async ({ page }) => {
  await signIn(page, USERS.admin, 'not-the-password');
  await expect(page.getByRole('alert').filter({ hasText: 'Incorrect email or password' })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('the sign-in form checks the email before sending', async ({ page }) => {
  await signIn(page, 'not-an-email', 'whatever');
  await expect(page.getByText('Enter a valid email')).toBeVisible();
});

test('never redirects to another site after sign-in', async ({ page }) => {
  await signIn(page, USERS.admin, undefined, '/login?next=//evil.example/steal');
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('signing out ends the session', async ({ page }) => {
  await login(page, USERS.admin);
  await page.getByRole('button', { name: /Leila Mansour/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login/);
});
