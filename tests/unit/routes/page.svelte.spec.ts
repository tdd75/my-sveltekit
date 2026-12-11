import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from '../../../src/routes/+page.svelte';

describe('/+page.svelte', () => {
	it('introduces the app and offers to sign up', async () => {
		render(Page);

		await expect.element(page.getByRole('heading', { level: 1 })).toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'Create an account' }).first())
			.toHaveAttribute('href', '/auth/register');
	});
});
