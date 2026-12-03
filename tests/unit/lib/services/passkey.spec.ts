import { afterEach, describe, expect, it, vi } from 'vitest';
import { startAuthentication } from '@simplewebauthn/browser';
import { PasskeyCancelled, signInWithPasskey } from '#lib/services/passkey.js';

vi.mock('#lib/paraglide/runtime.js', () => ({ getLocale: () => 'en' }));
vi.mock('@simplewebauthn/browser', async (original) => ({
	...(await original<typeof import('@simplewebauthn/browser')>()),
	startAuthentication: vi.fn()
}));

const json = (body: unknown) =>
	new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

describe('signInWithPasskey', { concurrent: false }, () => {
	afterEach(() => {
		vi.resetAllMocks();
		vi.unstubAllGlobals();
	});

	it('sends the signed assertion back with the challenge token', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(json({ token: 't1', options: { publicKey: { challenge: 'c' } } }))
			.mockResolvedValueOnce(new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);
		vi.mocked(startAuthentication).mockResolvedValue({ id: 'cred' } as never);

		await signInWithPasskey();

		expect(startAuthentication).toHaveBeenCalledWith({ optionsJSON: { challenge: 'c' } });
		const [url, init] = fetchMock.mock.calls[1];
		expect(url).toBe('/api/v1/auth/passkey/');
		expect(init?.body).toBe(JSON.stringify({ token: 't1', credential: { id: 'cred' } }));
	});

	it('reports a closed prompt as cancelled', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<typeof fetch>().mockResolvedValue(json({ token: 't', options: { publicKey: {} } }))
		);
		vi.mocked(startAuthentication).mockRejectedValue(
			Object.assign(new Error('closed'), { name: 'NotAllowedError' })
		);

		await expect(signInWithPasskey()).rejects.toBeInstanceOf(PasskeyCancelled);
	});
});
