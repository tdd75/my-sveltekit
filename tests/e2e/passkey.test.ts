import { expect, test } from '@playwright/test';
import { apiURL, createUser, login, logout, openSettings } from './helpers';

test('sign-in suggests a passkey, which then signs the user in', async ({ page, playwright }) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true
		}
	});

	const user = await createUser(playwright);
	await login(page, user);
	const prompt = page.getByRole('dialog', { name: 'Sign in faster with a passkey' });
	await prompt.getByRole('button', { name: 'Add a passkey' }).click();
	await expect(prompt).toBeHidden();
	await openSettings(page, 'Security');
	await expect(page.getByText(/^Added /)).toBeVisible();

	await logout(page);
	const signIn = page.waitForResponse((r) => r.url() === `${apiURL}/api/v1/auth/passkey/`);
	await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
	expect((await signIn).status()).toBe(204);
	await expect(page).toHaveURL(/\/$/);

	await openSettings(page, 'Security');
	await expect(page.getByText(/^Last used /)).toBeVisible();
});

test('dismissed passkey suggestion stays away', async ({ page, playwright }) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true
		}
	});
	const user = await createUser(playwright);
	await login(page, user);
	const prompt = page.getByRole('dialog', { name: 'Sign in faster with a passkey' });
	await prompt.getByRole('button', { name: 'Not now' }).click();
	await expect(prompt).toBeHidden();

	await openSettings(page, 'Security');
	await expect(page.getByRole('listitem').filter({ hasText: 'Google' })).toContainText(
		'Not linked'
	);

	await logout(page);
	await login(page, user);
	await page.waitForTimeout(1000);
	await expect(prompt).toBeHidden();
});
