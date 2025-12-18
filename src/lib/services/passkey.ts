import {
	WebAuthnError,
	browserSupportsWebAuthn,
	platformAuthenticatorIsAvailable,
	startAuthentication,
	startRegistration
} from '@simplewebauthn/browser';
import * as m from '#lib/paraglide/messages.js';
import { authService, withApiHeaders } from '#lib/services/auth.js';

import { API_BASE_URL } from './api-url';

export interface Passkey {
	id: number;
	name: string;
	created_at: string;
	last_used_at: string | null;
}

/** Thrown when the user closes the browser's passkey prompt, which is not worth an error message. */
export class PasskeyCancelled extends Error {}

export const passkeySupported = () => browserSupportsWebAuthn();

/** True when this device can keep a passkey itself (Touch ID, Windows Hello, screen lock). */
export const deviceCanHoldPasskey = () =>
	browserSupportsWebAuthn() ? platformAuthenticatorIsAvailable() : Promise.resolve(false);

async function failure(response: Response): Promise<Error> {
	const error = await response.json().catch(() => ({}));
	return new Error(error.message || m['passkey.error_generic']({}));
}

/** Turns a browser-side failure into a message; `PasskeyCancelled` when the prompt was closed. */
function browserError(err: unknown): Error {
	if (cancelled(err)) return new PasskeyCancelled();
	if (err instanceof WebAuthnError && err.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
		return new Error(m['passkey.already_on_device']({}));
	}
	return new Error(m['passkey.error_generic']({}));
}

function cancelled(err: unknown): boolean {
	const name = err instanceof WebAuthnError ? (err.cause as Error | undefined)?.name : undefined;
	return name === 'NotAllowedError' || (err instanceof Error && err.name === 'NotAllowedError');
}

/** A readable default name such as "Chrome on macOS". */
function deviceName(): string {
	const ua = navigator.userAgent;
	const browser = /Edg\//.test(ua)
		? 'Edge'
		: /Firefox\//.test(ua)
			? 'Firefox'
			: /Chrome\//.test(ua)
				? 'Chrome'
				: /Safari\//.test(ua)
					? 'Safari'
					: '';
	const os = /iPhone|iPad/.test(ua)
		? 'iOS'
		: /Android/.test(ua)
			? 'Android'
			: /Mac OS X/.test(ua)
				? 'macOS'
				: /Windows/.test(ua)
					? 'Windows'
					: /Linux/.test(ua)
						? 'Linux'
						: '';
	return [browser, os].filter(Boolean).join(' on ');
}

/** Signs in with a passkey the browser picks; the backend sets the auth cookies. */
export async function signInWithPasskey(): Promise<void> {
	const start = await fetch(`${API_BASE_URL}/api/v1/auth/passkey/options/`, {
		method: 'POST',
		headers: withApiHeaders(),
		credentials: 'include'
	});
	if (!start.ok) throw await failure(start);
	const { token, options } = await start.json();

	let credential;
	try {
		credential = await startAuthentication({ optionsJSON: options.publicKey });
	} catch (err) {
		throw browserError(err);
	}

	const finish = await fetch(`${API_BASE_URL}/api/v1/auth/passkey/`, {
		method: 'POST',
		headers: withApiHeaders({ 'Content-Type': 'application/json' }),
		credentials: 'include',
		body: JSON.stringify({ token, credential })
	});
	if (!finish.ok) throw await failure(finish);
}

export async function listPasskeys(): Promise<Passkey[]> {
	const response = await authService.authenticatedFetch(
		`${API_BASE_URL}/api/v1/user/profile/passkeys/`
	);
	if (!response.ok) throw await failure(response);
	return response.json();
}

export async function addPasskey(): Promise<Passkey> {
	const start = await authService.authenticatedFetch(
		`${API_BASE_URL}/api/v1/user/profile/passkeys/options/`,
		{ method: 'POST' }
	);
	if (!start.ok) throw await failure(start);
	const { token, options } = await start.json();

	let credential;
	try {
		credential = await startRegistration({ optionsJSON: options.publicKey });
	} catch (err) {
		throw browserError(err);
	}

	const finish = await authService.authenticatedFetch(
		`${API_BASE_URL}/api/v1/user/profile/passkeys/`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token, name: deviceName() || undefined, credential })
		}
	);
	if (!finish.ok) throw await failure(finish);
	return finish.json();
}

export async function deletePasskey(id: number): Promise<void> {
	const response = await authService.authenticatedFetch(
		`${API_BASE_URL}/api/v1/user/profile/passkeys/${id}/`,
		{ method: 'DELETE' }
	);
	if (!response.ok) throw await failure(response);
}
