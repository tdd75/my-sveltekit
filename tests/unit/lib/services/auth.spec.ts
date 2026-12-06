import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	HttpError,
	authService,
	canStoreFiles,
	withApiHeaders,
	type UserProfile
} from '#lib/services/auth.js';
import { session } from '#lib/stores/session.svelte.js';

vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
	...(await importOriginal<object>()),
	getLocale: () => 'vi'
}));

function jsonResponse(body: unknown, init: ResponseInit = {}) {
	return new Response(JSON.stringify(body), {
		headers: { 'Content-Type': 'application/json' },
		...init
	});
}

describe('withApiHeaders', () => {
	it('preserves existing headers and adds the active locale', () => {
		const headers = withApiHeaders({ 'Content-Type': 'application/json' });

		expect(headers.get('Content-Type')).toBe('application/json');
		expect(headers.get('Accept-Language')).toBe('vi');
	});
});

// These tests replace global fetch and mock the shared service instance.
describe('authService', { concurrent: false }, () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('sends login credentials to the API with cookies enabled', async () => {
		const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);

		await authService.login({ email: 'user@example.com', password: 'secret', remember: false });

		expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/login/', {
			method: 'POST',
			headers: expect.any(Headers),
			credentials: 'include',
			body: JSON.stringify({ email: 'user@example.com', password: 'secret', remember: false })
		});
		const [, init] = fetchMock.mock.calls[0];
		expect(new Headers(init?.headers).get('Accept-Language')).toBe('vi');
	});

	it('throws the API error message when login fails', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValue(jsonResponse({ message: 'Invalid credentials' }, { status: 401 }));
		vi.stubGlobal('fetch', fetchMock);

		await expect(
			authService.login({ email: 'user@example.com', password: 'wrong-password' })
		).rejects.toThrow('Invalid credentials');
	});

	it('refreshes the access token and retries authenticated requests after a 401', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, { status: 401 }))
			.mockResolvedValueOnce(new Response(null, { status: 204 }))
			.mockResolvedValueOnce(jsonResponse({ ok: true }, { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		const response = await authService.authenticatedFetch('/api/v1/user/profile/');

		expect(response.status).toBe(200);
		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/user/profile/');
		expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/refresh-token/');
		expect(fetchMock.mock.calls[2][0]).toBe('/api/v1/user/profile/');
		expect(fetchMock.mock.calls[0][1]?.credentials).toBe('include');
	});

	it('shares one refresh between requests that hit 401 together', async () => {
		let calls = 0;
		const fetchMock = vi.fn<typeof fetch>((url) => {
			calls += 1;
			if (String(url).includes('refresh-token')) {
				return Promise.resolve(new Response(null, { status: 204 }));
			}
			return Promise.resolve(new Response(null, { status: calls <= 2 ? 401 : 200 }));
		});
		vi.stubGlobal('fetch', fetchMock);

		await Promise.all([
			authService.authenticatedFetch('/api/v1/user/profile/'),
			authService.authenticatedFetch('/api/v1/file/')
		]);

		const refreshes = fetchMock.mock.calls.filter(([url]) => String(url).includes('refresh'));
		expect(refreshes).toHaveLength(1);
	});

	it('stays signed in when the refresh fails with a server error', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, { status: 401 }))
			.mockResolvedValueOnce(new Response(null, { status: 502 }));
		vi.stubGlobal('fetch', fetchMock);

		await expect(authService.authenticatedFetch('/api/v1/user/profile/')).rejects.toThrow();

		expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/v1/auth/logout/');
		expect(session.ended).toBe(false);
	});

	it('asks to sign in again instead of signing out when the refresh is rejected', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, { status: 401 }))
			.mockResolvedValueOnce(new Response(null, { status: 401 }));
		vi.stubGlobal('fetch', fetchMock);

		await expect(authService.authenticatedFetch('/api/v1/user/profile/')).rejects.toThrow();

		expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/v1/auth/logout/');
		expect(session.ended).toBe(true);
		session.ended = false;
	});

	it('returns false when the auth check request fails', async () => {
		vi.spyOn(authService, 'authenticatedFetch').mockRejectedValue(new Error('network error'));

		await expect(authService.checkAuth()).resolves.toBe(false);
	});
});

describe('canStoreFiles', () => {
	const base = { id: 1, email: 'a@b.c', created_at: '', updated_at: '' };

	it('needs a verified email, even for admins', () => {
		expect(canStoreFiles({ ...base, role: 'user', email_verified: false } as UserProfile)).toBe(
			false
		);
		expect(canStoreFiles({ ...base, role: 'user', email_verified: true } as UserProfile)).toBe(
			true
		);
		expect(canStoreFiles({ ...base, role: 'admin', email_verified: false } as UserProfile)).toBe(
			false
		);
	});
});

describe('verifyEmailCode', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('posts the email and code and reports whether it signed in', async () => {
		const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ signed_in: true }));
		vi.stubGlobal('fetch', fetchMock);

		const data = { email: 'x@y.z', code: '123456' };
		expect(await authService.verifyEmailCode(data)).toEqual({ signed_in: true });
		expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/auth/verify-email-code/');
		expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify(data));
	});

	it('surfaces the backend message for a wrong code', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockResolvedValue(jsonResponse({ message: 'bad code' }, { status: 400 }))
		);

		const error = await authService
			.verifyEmailCode({ email: 'x@y.z', code: '000000' })
			.catch((e) => e);
		expect(error.message).toBe('bad code');
	});
});

describe('login', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('keeps the status of a failed login', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ message: 'nope' }, { status: 404 }))
		);

		const error = await authService.login({ email: 'x@y.z', password: 'p' }).catch((e) => e);
		expect(error).toBeInstanceOf(HttpError);
		expect(error.status).toBe(404);
	});
});
