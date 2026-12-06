import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SortHeader from '#lib/components/app/sort-header.svelte';

describe('SortHeader', () => {
	it('flips the direction of the active column', async () => {
		const onSort = vi.fn();
		render(SortHeader, { label: 'Name', field: 'name', order: 'name', onSort });

		await page.getByRole('button', { name: 'Name' }).click();
		expect(onSort).toHaveBeenCalledWith('-name');
	});

	it('starts descending when asked', async () => {
		const onSort = vi.fn();
		render(SortHeader, { label: 'Size', field: 'size', order: 'name', onSort, descFirst: true });

		await page.getByRole('button', { name: 'Size' }).click();
		expect(onSort).toHaveBeenCalledWith('-size');
	});
});
