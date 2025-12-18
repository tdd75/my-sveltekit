import { afterEach, describe, expect, it, vi } from 'vitest';
import { load } from '../../../src/routes/+layout.server.js';

type LoadEvent = Parameters<typeof load>[0];

function loadEvent(accessToken?: string): LoadEvent {
	return {
		locals: { isAuthenticated: Boolean(accessToken) },
		cookies: { get: (name: string) => (name === 'access_token' ? accessToken : undefined) },
		request: new Request('https://example.com/', { headers: { 'accept-language': 'vi' } })
	} as unknown as LoadEvent;
}

describe('root layout server load', { concurrent: false }, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('loads the profile with the access token during SSR', async () => {
		const profile = { id: 1, email: 'user@example.com' };
		const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(profile));
		vi.stubGlobal('fetch', fetchMock);

		const data = await load(loadEvent('token-123'));

		expect(data).toEqual({ isAuthenticated: true, user: profile });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('http://localhost:8000/api/v1/user/profile/');
		expect(init?.headers).toMatchObject({
			cookie: 'access_token=token-123',
			'accept-language': 'vi'
		});
	});

	it('skips the backend without an access token', async () => {
		const fetchMock = vi.fn<typeof fetch>();
		vi.stubGlobal('fetch', fetchMock);

		const data = await load(loadEvent());

		expect(data).toEqual({ isAuthenticated: false, user: null });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
