import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FileInfoDialog from '#lib/components/app/file-info-dialog.svelte';
import { folderService, type StoredFile } from '#lib/services/file.js';

const file = {
	id: 7,
	name: 'notes.pdf',
	folder_id: 3,
	content_type: 'application/pdf',
	size: 2048,
	created_at: '2026-12-01T10:00:00Z'
} as StoredFile;

describe('FileInfoDialog', () => {
	it('shows the details and where the file is', async () => {
		const get = vi.spyOn(folderService, 'get').mockResolvedValue({
			id: 3,
			name: 'Books',
			parent_id: null,
			created_at: file.created_at,
			path: [{ id: 3, name: 'Books' }]
		});
		render(FileInfoDialog, { file });

		await expect.element(page.getByRole('heading', { name: 'notes.pdf' })).toBeInTheDocument();
		await expect.element(page.getByText('application/pdf')).toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'Books' }))
			.toHaveAttribute('href', '/user/files?folder=3');
		await expect
			.element(page.getByRole('link', { name: 'notes.pdf' }))
			.toHaveAttribute('href', '/user/files?folder=3&highlight=7');
		get.mockRestore();
	});
});
