import { expect, heading, mainNav, login, test, USERS } from './fixtures';

const ADMIN_PAGES: [link: string, path: string][] = [
  ['Schedule', '/schedule'],
  ['Patients', '/patients'],
  ['Exercise library', '/exercises'],
  ['Billing', '/billing'],
  ['Reports', '/reports'],
  ['Staff', '/staff'],
  ['Audit log', '/audit'],
  ['Clinic settings', '/settings'],
  ['Dashboard', '/dashboard'],
];

test('an administrator can open every area of the app without errors', async ({ page }) => {
  await login(page, USERS.admin);
  await expect(heading(page)).toBeVisible();
  for (const [link, path] of ADMIN_PAGES) {
    await mainNav(page).getByRole('link', { name: link }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(heading(page)).toBeVisible();
    await expect(page.getByText('Something went wrong')).toHaveCount(0);
  }
});

test('front desk sees only booking, patients and billing', async ({ page }) => {
  await login(page, USERS.frontdesk);
  await expect(heading(page)).toBeVisible();
  const nav = mainNav(page);
  for (const visible of ['Dashboard', 'Schedule', 'Patients', 'Billing']) await expect(nav.getByRole('link', { name: visible })).toBeVisible();
  for (const hidden of ['Reports', 'Staff', 'Audit log', 'Clinic settings', 'Exercise library', 'Notes to sign']) {
    await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0);
  }
  // Typing the address directly doesn't get around it.
  await page.goto('/settings');
  await expect(page.getByText("You don't have access to this page")).toBeVisible();
});

test('a physiotherapist gets the clinical areas', async ({ page }) => {
  await login(page, USERS.therapist);
  await expect(heading(page)).toBeVisible();
  await mainNav(page).getByRole('link', { name: /Notes to sign/ }).click();
  await expect(page).toHaveURL(/\/notes$/);
  await expect(mainNav(page).getByRole('link', { name: 'Billing' })).toHaveCount(0);
});
