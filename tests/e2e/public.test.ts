import { expect, test } from '@playwright/test';
import { createUser, login } from './helpers';

test('guest can navigate between home and auth pages @smoke', async ({ page }) => {
	await page.goto('/');

	await expect(page.getByRole('heading', { name: 'Antaru', level: 1 })).toBeVisible();
	await expect(page.getByRole('navigation').getByRole('link', { name: 'Login' })).toBeVisible();

	await page.getByRole('link', { name: 'Get Started' }).click();
	await expect(page).toHaveURL(/\/auth\/register$/);
	await expect(page.getByText('Create a new account to get started')).toBeVisible();

	await page.getByRole('main').getByRole('link', { name: 'Login' }).click();
	await expect(page).toHaveURL(/\/auth\/login$/);
	await expect(page.getByText('Enter your email and password to login')).toBeVisible();

	await page.getByRole('link', { name: 'Forgot password?' }).click();
	await expect(page).toHaveURL(/\/auth\/forgot-password$/);
	await expect(
		page.getByText("Enter your account email and we'll send you a 6-digit code.")
	).toBeVisible();
});

test('appearance in the account menu persists dark mode', async ({ page, playwright }) => {
	await login(page, await createUser(playwright));

	await page.getByRole('button', { name: 'Account menu' }).click();
	await page.getByRole('menuitem', { name: 'Appearance' }).click();
	const dark = page.getByRole('menuitemradio', { name: 'Dark' });
	await dark.click();
	await expect(dark).toBeChecked();

	await expect(page.locator('html')).toHaveClass(/dark/);
	await expect(page.evaluate(() => localStorage.getItem('theme'))).resolves.toBe('dark');
});

test('language dropdown switches the locale', async ({ page }) => {
	await page.goto('/');
	const trigger = page.getByRole('navigation').getByRole('button', { name: 'Language' });
	await expect(async () => {
		await trigger.click();
		await expect(page.getByRole('menuitem', { name: 'Tiếng Việt' })).toBeVisible({ timeout: 500 });
	}).toPass();
	await page.getByRole('menuitem', { name: 'Tiếng Việt' }).click();
	await expect(
		page.getByRole('navigation').getByRole('button', { name: 'Ngôn ngữ' })
	).toBeVisible();
});
