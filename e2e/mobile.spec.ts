import { expect, heading, mainNav, login, test, USERS } from './fixtures';

test('works on a phone: menu, navigation and no sideways scrolling', async ({ page }) => {
  await login(page, USERS.admin);
  await expect(heading(page)).toBeVisible();

  for (const [link, path] of [['Patients', '/patients'], ['Billing', '/billing'], ['Schedule', '/schedule']] as const) {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await mainNav(page).getByRole('link', { name: link }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(heading(page)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(1);
  }
});
