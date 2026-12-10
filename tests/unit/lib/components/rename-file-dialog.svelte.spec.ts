import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RenameFileDialog from '#lib/components/app/rename-file-dialog.svelte';
import { fileService, type StoredFile } from '#lib/services/file.js';

const file = { id: 7, name: 'notes.pdf' } as StoredFile;

describe('RenameFileDialog', () => {
	it('saves the new name and reports the renamed file', async () => {
		const rename = vi.spyOn(fileService, 'rename').mockResolvedValue({ ...file, name: 'book.pdf' });
		const onRenamed = vi.fn();
		render(RenameFileDialog, { file, onRenamed });

		const input = page.getByRole('textbox', { name: 'Name' });
		await expect.element(input).toHaveValue('notes.pdf');
		await input.fill('book.pdf');
		await page.getByRole('button', { name: 'Save' }).click();

		expect(rename).toHaveBeenCalledWith(7, 'book.pdf');
		await vi.waitFor(() => expect(onRenamed).toHaveBeenCalledWith({ ...file, name: 'book.pdf' }));
		rename.mockRestore();
	});
});
