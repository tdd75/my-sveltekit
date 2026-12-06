import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import { SelectionBar } from '#lib/components/app/selection-bar/index.js';

const children = createRawSnippet(() => ({ render: () => '<span>actions</span>' }));

describe('SelectionBar', () => {
	it('shows the count and clears the selection', async () => {
		const onClear = vi.fn();
		render(SelectionBar, { count: 2, total: 5, onToggleAll: vi.fn(), onClear, children });

		await expect.element(page.getByRole('toolbar')).toBeInTheDocument();
		await expect.element(page.getByText('2 selected')).toBeInTheDocument();
		await page.getByRole('button', { name: 'Clear' }).click();
		expect(onClear).toHaveBeenCalled();
	});

	it('hides when nothing is selected', async () => {
		render(SelectionBar, { count: 0, total: 5, onToggleAll: vi.fn(), onClear: vi.fn(), children });

		await expect.element(page.getByRole('toolbar')).not.toBeInTheDocument();
	});
});
