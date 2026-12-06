import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { SiteFooter } from '#lib/components/app/legal/index.js';

describe('SiteFooter', () => {
	it('links the legal pages and shows the copyright', async () => {
		render(SiteFooter);

		await expect
			.element(page.getByRole('link', { name: 'Terms of Service' }))
			.toHaveAttribute('href', '/terms');
		await expect
			.element(page.getByRole('link', { name: 'Cookie Policy' }))
			.toHaveAttribute('href', '/cookies');
		expect(document.body.textContent).toContain(`© ${new Date().getFullYear()} Antaru`);
	});
});
