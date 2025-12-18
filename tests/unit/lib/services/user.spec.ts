import { afterEach, describe, expect, it, vi } from 'vitest';
import { userService } from '#lib/services/user.js';

vi.mock('#lib/paraglide/runtime.js', () => ({
	getLocale: () => 'en'
}));

describe('userService', { concurrent: false }, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('lists users with search and role filters', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValue(new Response(JSON.stringify({ items: [], count: 0 }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		await userService.list({
			page: 2,
			pageSize: 10,
			email: 'ann',
			role: 'admin',
			orderBy: 'email'
		});
		const url = String(fetchMock.mock.calls[0][0]);
		expect(url).toContain('page=2');
		expect(url).toContain('email=ann');
		expect(url).toContain('role=admin');
		expect(url).toContain('order_by=email');
	});

	it('surfaces the API error message', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockResolvedValue(new Response(JSON.stringify({ message: 'nope' }), { status: 400 }))
		);

		await expect(userService.remove(1)).rejects.toThrow('nope');
	});

	it('loads admin stats', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValue(new Response(JSON.stringify({ user_count: 3 }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		expect((await userService.stats()).user_count).toBe(3);
		expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/admin/stats/');
	});
});
