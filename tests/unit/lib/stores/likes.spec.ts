import { describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({
	likes: vi.fn(async () => [1]),
	like: vi.fn(async () => {}),
	unlike: vi.fn(async () => {
		throw new Error('offline');
	})
}));
vi.mock('#lib/services/playlist.js', () => ({ playlistService: service }));

const { likes } = await import('#lib/stores/likes.svelte.js');

describe('likes', () => {
	it('likes right away and puts the heart back when saving fails', async () => {
		await likes.load();
		expect(likes.has(1)).toBe(true);

		await likes.toggle(2);
		expect(service.like).toHaveBeenCalledWith(2);
		expect(likes.has(2)).toBe(true);

		await likes.toggle(1);
		expect(likes.has(1)).toBe(true);
	});
});
