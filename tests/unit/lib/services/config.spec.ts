import { afterEach, describe, expect, it, vi } from 'vitest';
import { configService } from '#lib/services/config.js';

describe('configService', { concurrent: false }, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('updates a value and resets it to the default', async () => {
		const config = { key: 'export.queue_max', value: 7 };
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(JSON.stringify(config), { status: 200 }))
			.mockResolvedValueOnce(new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);

		expect(await configService.update('export.queue_max', 7)).toEqual(config);
		await configService.reset('export.queue_max');

		const [[updateUrl, update], [resetUrl, reset]] = fetchMock.mock.calls;
		expect(String(updateUrl)).toContain('/api/v1/admin/config/export.queue_max/');
		expect(update?.method).toBe('PATCH');
		expect(update?.body).toBe(JSON.stringify({ value: 7 }));
		expect(String(resetUrl)).toContain('/api/v1/admin/config/export.queue_max/');
		expect(reset?.method).toBe('DELETE');
	});
});
