import { expect, test as base, type Page } from '@playwright/test';

/** Seeded demo accounts (apps/api/prisma/seed.ts), on the throwaway test database only. */
export const PASSWORD = 'Physio2026!';
export const USERS = {
  admin: 'admin@physiocare.dev',
  therapist: 'amina@physiocare.dev',
  frontdesk: 'frontdesk@physiocare.dev',
} as const;

export async function signIn(page: Page, email: string, password = PASSWORD, path = '/login') {
  await page.goto(path);
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** Signs in and waits until the app has loaded. */
export async function login(page: Page, email: string) {
  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(heading(page)).toBeVisible();
}

export const heading = (page: Page) => page.getByRole('heading', { level: 1 });
export const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Main' });

/**
 * Every test fails if the page throws, logs a console error, or the browser blocks something
 * under the Content Security Policy.
 */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      page.on('console', (m) => {
        // 401s are expected while signed out (the app checks the session); everything else counts.
        if (m.type() === 'error' && !/status of 401/.test(m.text())) problems.push(`console: ${m.text()}`);
      });
      await use(problems);
      expect(problems, 'browser errors during the test').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
