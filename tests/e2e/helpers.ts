import { randomUUID } from 'node:crypto';
import { expect, type Page, type PlaywrightWorkerArgs } from '@playwright/test';

import { apiURL, frontendURL, mailURL } from './config';

export { apiURL };

export function newUser() {
	return {
		email: `e2e-${randomUUID()}@example.com`,
		password: 'E2e-password123@',
		first_name: 'John',
		last_name: 'Doe'
	};
}

export async function createUser(playwright: PlaywrightWorkerArgs['playwright']) {
	const user = newUser();
	const api = await playwright.request.newContext({ baseURL: apiURL });
	try {
		const response = await api.post('/api/v1/auth/register/', { data: user });
		await expect(response).toBeOK();
	} finally {
		await api.dispose();
	}
	return user;
}

export async function login(page: Page, user: { email: string; password: string }) {
	await page.goto('/auth/login');
	await page.getByLabel('Email').fill(user.email);
	await page.getByLabel('Password', { exact: true }).fill(user.password);
	const response = page.waitForResponse(
		(r) => r.url() === `${apiURL}/api/v1/auth/login/` && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Login', exact: true }).click();
	expect((await response).ok()).toBe(true);
	await expect(page).toHaveURL(`${frontendURL}/`);
}

export async function logout(page: Page) {
	await page.getByRole('button', { name: 'Account menu' }).click();
	const response = page.waitForResponse((r) => r.url() === `${apiURL}/api/v1/auth/logout/`);
	await page.getByRole('menuitem', { name: 'Logout' }).click();
	expect((await response).status()).toBe(204);
	await expect(page).toHaveURL(/\/auth\/login$/);
}

/** Waits for the newest email to `to` with `subject` in Mailpit and returns its 6-digit code. */
export async function readEmailCode(to: string, subject: string): Promise<string> {
	const query = encodeURIComponent(`to:"${to}" subject:"${subject}"`);
	let code = '';
	await expect
		.poll(
			async () => {
				const search = await fetch(`${mailURL}/api/v1/search?query=${query}&limit=1`);
				const [latest] = (await search.json()).messages ?? [];
				if (!latest) return '';
				const message = await (await fetch(`${mailURL}/api/v1/message/${latest.ID}`)).json();
				code = `${message.Text}`.match(/\b\d{6}\b/)?.[0] ?? '';
				return code;
			},
			{ timeout: 15_000 }
		)
		.not.toBe('');
	return code;
}
