import { expect, test } from '@playwright/test';

test('guest can navigate between home and auth pages @smoke', async ({ page }) => {
	await page.goto('/');

	await expect(page.getByRole('heading', { name: /welcome to myapp/i })).toBeVisible();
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

test('theme toggle persists dark mode preference', async ({ page }) => {
	await page.goto('/');

	const dark = page.getByRole('navigation').getByRole('radio', { name: 'Dark' });
	// Retries until hydration wires up the switcher.
	await expect(async () => {
		await dark.click();
		await expect(dark).toBeChecked({ timeout: 500 });
	}).toPass();

	await expect(page.locator('html')).toHaveClass(/dark/);
	await expect(page.evaluate(() => localStorage.getItem('theme'))).resolves.toBe('dark');
});
