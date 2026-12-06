import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Cookies } from '@sveltejs/kit';
import { refreshSession } from '#lib/server/session.js';

function cookieJar(initial: Record<string, string>) {
	const jar = new Map(Object.entries(initial));
	const cookies = {
		get: (name: string) => jar.get(name),
		set: vi.fn((name: string, value: string) => void jar.set(name, value)),
		delete: vi.fn((name: string) => void jar.delete(name))
	};
	return { jar, cookies: cookies as unknown as Cookies & typeof cookies };
}

describe('refreshSession', { concurrent: false }, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('stores the renewed cookies when only the refresh token is left', async () => {
		const headers = new Headers();
		headers.append(
			'set-cookie',
			'access_token=new-a; Max-Age=1800; HttpOnly; SameSite=Lax; Path=/'
		);
		headers.append('set-cookie', 'refresh_token=new-r; Max-Age=604800; HttpOnly; Path=/');
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { headers }))
		);
		const { jar, cookies } = cookieJar({ refresh_token: 'old-r' });

		await refreshSession(cookies, {});

		expect(jar.get('access_token')).toBe('new-a');
		expect(jar.get('refresh_token')).toBe('new-r');
		expect(cookies.set).toHaveBeenCalledWith(
			'access_token',
			'new-a',
			expect.objectContaining({ maxAge: 1800, httpOnly: true, path: '/' })
		);
	});

	it('keeps the refresh token when the API is unreachable', async () => {
		vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('down')));
		const { jar, cookies } = cookieJar({ refresh_token: 'old-r' });

		await refreshSession(cookies, {});

		expect(jar.get('refresh_token')).toBe('old-r');
	});

	it('keeps a refresh token the API rejects until the user signs in again', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 }))
		);
		const { jar, cookies } = cookieJar({ refresh_token: 'old-r' });

		await refreshSession(cookies, {});

		expect(jar.get('refresh_token')).toBe('old-r');
	});
});
