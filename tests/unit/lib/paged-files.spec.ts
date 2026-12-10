import { describe, expect, it } from 'vitest';
import { PagedFiles } from '#lib/paged-files.svelte.js';
import type { StoredFile } from '#lib/services/file.js';

const file = (id: number): StoredFile => ({
	id,
	name: `${id}.jpg`,
	content_type: 'image/jpeg',
	size: 1,
	created_at: ''
});

describe('PagedFiles', () => {
	it('loads the next page and swaps in a changed file', async () => {
		const pages: number[] = [];
		const list = new PagedFiles(async (page) => {
			pages.push(page);
			return {
				items: [file(page * 2 - 1), file(page * 2)],
				count: 3,
				used_bytes: 0,
				extensions: [],
				quota_bytes: null
			};
		}, 2);

		await list.load();
		expect(list.hasMore).toBe(true);
		list.loadMore();
		await Promise.resolve();
		await Promise.resolve();
		expect(pages).toEqual([1, 2]);
		expect(list.items.map((item) => item.id)).toEqual([1, 2, 3, 4]);

		list.replace({ ...file(2), thumbnail_url: 'cover.jpg' });
		expect(list.items[1].thumbnail_url).toBe('cover.jpg');
	});
});
