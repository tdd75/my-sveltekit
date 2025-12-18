import { expect, test } from '@playwright/test';
import {
	apiURL,
	createUser,
	login,
	logout,
	newUser,
	readEmailCode,
	readVerifyLink
} from './helpers';
import { frontendURL } from './config';

test('login displays the real API error message @smoke', async ({ page, playwright }) => {
	const user = await createUser(playwright);
	await page.goto('/auth/login');
	await page.getByLabel('Email').fill(user.email);
	await page.getByLabel('Password').fill('wrong-password');
	const response = page.waitForResponse((r) => r.url() === `${apiURL}/api/v1/auth/login/`);
	await page.getByRole('button', { name: 'Login', exact: true }).click();
	expect((await response).status()).toBe(401);
	await expect(page.getByText('Password is incorrect', { exact: true })).toBeVisible();
});

test('user registers, enters the emailed code and lands signed in', async ({ page }) => {
	const user = newUser();
	await page.goto('/auth/register');
	await page.getByLabel('Email *').fill(user.email);
	await page.getByLabel('First Name').fill(user.first_name);
	await page.getByLabel('Last Name').fill(user.last_name);
	await page.getByLabel('Password *', { exact: true }).fill(user.password);
	await page.getByLabel('Confirm Password *', { exact: true }).fill(user.password);
	const response = page.waitForResponse((r) => r.url() === `${apiURL}/api/v1/auth/register/`);
	await page.getByRole('button', { name: 'Register', exact: true }).click();
	expect((await response).status()).toBe(202);
	await expect(page.getByText('Check your email')).toBeVisible();

	await page.getByLabel('Digit 1').click();
	await page.keyboard.type(await readEmailCode(user.email, 'Confirm your email'));
	await expect(page).toHaveURL(`${frontendURL}/`);
	await page.goto('/user/profile');
	await expect(page.getByLabel('Email', { exact: true })).toHaveValue(user.email);
	await expect(page.getByLabel('First Name')).toHaveValue(user.first_name);
	const cookies = await page.context().cookies();
	expect(cookies.find((cookie) => cookie.name === 'access_token')?.httpOnly).toBe(true);
});

test('unconfirmed login asks for the code, and the emailed link also works', async ({
	page,
	playwright
}) => {
	const user = newUser();
	const api = await playwright.request.newContext({ baseURL: apiURL });
	await expect(await api.post('/api/v1/auth/register/', { data: user })).toBeOK();
	await api.dispose();

	await page.goto('/auth/login');
	await page.getByLabel('Email').fill(user.email);
	await page.getByLabel('Password', { exact: true }).fill(user.password);
	await page.getByRole('button', { name: 'Login', exact: true }).click();
	await expect(page.getByText('Check your email')).toBeVisible();

	await page.goto(await readVerifyLink(user.email));
	await expect(page).toHaveURL(`${frontendURL}/`);
});

test('user can log in and log out with real session cookies @smoke', async ({
	page,
	playwright
}) => {
	const user = await createUser(playwright);
	await login(page, user);
	await page.goto('/user/profile');
	await expect(page.getByLabel('Email', { exact: true })).toHaveValue(user.email);
	await logout(page);
	const cookies = await page.context().cookies();
	expect(cookies.some((cookie) => ['access_token', 'refresh_token'].includes(cookie.name))).toBe(
		false
	);
	await page.goto('/user/profile');
	await expect(page).toHaveURL(/\/auth\/login$/);
});

test('register validates password confirmation before calling the API', async ({ page }) => {
	const requests: string[] = [];
	page.on('request', (request) => {
		if (request.url() === `${apiURL}/api/v1/auth/register/` && request.method() === 'POST') {
			requests.push(request.url());
		}
	});
	await page.goto('/auth/register');
	await page.getByLabel('Email *').fill(newUser().email);
	await page.getByLabel('Password *', { exact: true }).fill('password-1');
	await page.getByLabel('Confirm Password *', { exact: true }).fill('password-2');
	await page.getByRole('button', { name: 'Register', exact: true }).click();
	await expect(page.getByText('Passwords do not match')).toBeVisible();
	expect(requests).toHaveLength(0);
});

test('forgot password moves to the code step even for an unknown email', async ({ page }) => {
	await page.goto('/auth/forgot-password');
	await page.getByLabel('Email').fill(newUser().email);
	const response = page.waitForResponse(
		(r) => r.url() === `${apiURL}/api/v1/auth/forgot-password/`
	);
	await page.getByRole('button', { name: 'Send code' }).click();
	expect((await response).status()).toBe(204);
	await expect(page.getByText('Enter the code')).toBeVisible();
});

test('user resets a forgotten password with the emailed code and is signed in', async ({
	page,
	playwright
}) => {
	const user = await createUser(playwright);
	const newPassword = 'E2e-reset-password456@';
	await page.goto('/auth/forgot-password');
	await page.getByLabel('Email').fill(user.email);
	await page.getByRole('button', { name: 'Send code' }).click();
	const code = await readEmailCode(user.email, 'reset code');
	await page.getByRole('group').locator('input').first().fill(code);
	await page.getByLabel('New password', { exact: true }).fill(newPassword);
	await page.getByLabel('Confirm new password', { exact: true }).fill(newPassword);
	await page.getByRole('button', { name: 'Save password' }).click();
	await expect(page).toHaveURL(`${frontendURL}/`);
	await page.goto('/user/profile');
	await expect(page.getByLabel('Email', { exact: true })).toHaveValue(user.email);
});
