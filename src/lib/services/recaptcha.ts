import { PUBLIC_RECAPTCHA_SITE_KEY } from '$app/env/public';

interface Grecaptcha {
	ready(callback: () => void): void;
	execute(siteKey: string, options: { action: string }): Promise<string>;
}

declare global {
	interface Window {
		grecaptcha?: Grecaptcha;
	}
}

export type RecaptchaAction = 'login' | 'register' | 'forgot_password' | 'resend_verification';

// A slow Google must not leave the submit button spinning forever.
const TOKEN_TIMEOUT_MS = 10_000;

let loading: Promise<Grecaptcha> | null = null;

function siteKey(): string {
	return PUBLIC_RECAPTCHA_SITE_KEY;
}

function load(key: string): Promise<Grecaptcha> {
	loading ??= new Promise((resolve, reject) => {
		const script = document.createElement('script');
		script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(key)}`;
		script.async = true;
		script.onload = () => window.grecaptcha?.ready(() => resolve(window.grecaptcha!));
		script.onerror = () => {
			loading = null;
			reject(new Error('reCAPTCHA failed to load'));
		};
		document.head.appendChild(script);
	});
	return loading;
}

/** Starts loading early so the first submit does not wait for Google. */
export function preloadRecaptcha(): void {
	const key = siteKey();
	if (key) load(key).catch(() => {});
}

/** Adds a fresh token for `action`; without a site key (or if Google is blocked) the request goes as is. */
export async function withRecaptcha(headers: Headers, action: RecaptchaAction): Promise<Headers> {
	const key = siteKey();
	if (!key) return headers;
	try {
		const token = load(key).then((grecaptcha) => grecaptcha.execute(key, { action }));
		const timeout = new Promise<never>((_, reject) =>
			setTimeout(() => reject(new Error('reCAPTCHA timed out')), TOKEN_TIMEOUT_MS)
		);
		headers.set('X-Recaptcha-Token', await Promise.race([token, timeout]));
	} catch {
		// The backend explains the rejection if a token was required.
	}
	return headers;
}
