import { expect, heading, login, test, USERS } from './fixtures';

test('front desk registers a new patient and finds them again', async ({ page }) => {
  const lastName = `Browser${Date.now().toString(36)}`;
  await login(page, USERS.frontdesk);
  await page.goto('/patients');
  await page.getByRole('link', { name: 'New patient' }).first().click();
  await expect(page).toHaveURL(/\/patients\/new$/);

  // Submitting empty shows what's missing.
  await page.getByRole('button', { name: 'Register patient' }).click();
  await expect(page.getByText('Please fix the highlighted fields.')).toBeVisible();

  await page.getByLabel('First name').fill('Nadia');
  await page.getByLabel('Last name').fill(lastName);
  await page.getByLabel('Date of birth').fill('1990-05-17');
  await page.getByLabel('Sex').selectOption('FEMALE');
  await page.getByLabel('Mobile phone').fill('+1 555 0142');
  await page.getByLabel('Email').fill(`nadia.${lastName.toLowerCase()}@example.test`);
  await page.getByRole('button', { name: 'Register patient' }).click();

  await expect(page).toHaveURL(/\/patients\/[a-f\d]{24}$/);
  await expect(heading(page)).toContainText(lastName);

  await page.goto('/patients');
  await page.getByRole('searchbox').first().fill(lastName);
  await expect(page.getByRole('link', { name: new RegExp(lastName) }).first()).toBeVisible();
});
