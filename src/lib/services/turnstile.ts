import { PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';

interface RenderOptions {
	sitekey: string;
	action: string;
	size?: 'flexible';
	theme?: 'auto';
	appearance?: 'interaction-only';
	callback: (token: string) => void;
	'error-callback': () => void;
	'expired-callback'?: () => void;
	'timeout-callback': () => void;
}

interface Turnstile {
	render(container: HTMLElement, options: RenderOptions): string | undefined;
	reset(widgetId: string): void;
	remove(widgetId: string): void;
}

declare global {
	interface Window {
		turnstile?: Turnstile;
	}
}

export type TurnstileAction = 'login' | 'register' | 'forgot_password' | 'resend_verification';

// Long enough for a checkbox challenge, short enough that a blocked script cannot hang the form.
const TOKEN_TIMEOUT_MS = 30_000;

export const turnstileEnabled = !!PUBLIC_TURNSTILE_SITE_KEY;

let loading: Promise<Turnstile> | null = null;

function load(): Promise<Turnstile> {
	loading ??= new Promise((resolve, reject) => {
		const script = document.createElement('script');
		script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
		script.async = true;
		script.onload = () =>
			window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile missing'));
		script.onerror = () => {
			loading = null;
			reject(new Error('Turnstile failed to load'));
		};
		document.head.appendChild(script);
	});
	return loading;
}

/** Starts loading early so the first submit does not wait for Cloudflare. */
export function preloadTurnstile(): void {
	if (turnstileEnabled) load().catch(() => {});
}

interface Widget {
	take(): Promise<string>;
}

// Widgets shown in forms, by action; actions without one get a hidden widget per request.
const widgets = new Map<TurnstileAction, Widget>();

/** Renders the visible check into `container` and returns its cleanup. */
export function mountTurnstile(container: HTMLElement, action: TurnstileAction): () => void {
	let token: string | null = null;
	let waiter: ((token: string | null) => void) | null = null;
	let widgetId: string | undefined;
	let turnstile: Turnstile | undefined;
	let removed = false;

	// Tokens work once, so each one handed out is followed by a fresh check.
	const reset = () => {
		if (widgetId) turnstile?.reset(widgetId);
	};
	const handOver = (value: string | null) => {
		const resolve = waiter;
		waiter = null;
		resolve?.(value);
		return !!resolve;
	};

	widgets.set(action, {
		take() {
			if (token) {
				const value = token;
				token = null;
				reset();
				return Promise.resolve(value);
			}
			handOver(null);
			return new Promise((resolve, reject) => {
				const timer = setTimeout(() => handOver(null), TOKEN_TIMEOUT_MS);
				waiter = (value) => {
					clearTimeout(timer);
					if (value) resolve(value);
					else reject(new Error('Turnstile failed'));
				};
			});
		}
	});
	const widget = widgets.get(action);

	load()
		.then((loaded) => {
			if (removed) return;
			turnstile = loaded;
			widgetId = loaded.render(container, {
				sitekey: PUBLIC_TURNSTILE_SITE_KEY,
				action,
				size: 'flexible',
				theme: 'auto',
				callback: (value) => {
					if (handOver(value)) reset();
					else token = value;
				},
				'error-callback': () => handOver(null),
				'expired-callback': () => (token = null),
				'timeout-callback': () => handOver(null)
			});
		})
		.catch(() => handOver(null));

	return () => {
		removed = true;
		if (widgets.get(action) === widget) widgets.delete(action);
		if (widgetId) turnstile?.remove(widgetId);
	};
}

// Stays invisible unless Cloudflare needs a click, then shows at the bottom of the page.
function hiddenToken(turnstile: Turnstile, action: TurnstileAction): Promise<string> {
	return new Promise((resolve, reject) => {
		const container = document.createElement('div');
		container.style.cssText =
			'position:fixed;bottom:1rem;left:50%;transform:translateX(-50%);z-index:100';
		document.body.appendChild(container);
		const finish = (done: () => void) => {
			clearTimeout(timer);
			if (widgetId) turnstile.remove(widgetId);
			container.remove();
			done();
		};
		const fail = () => finish(() => reject(new Error('Turnstile failed')));
		const timer = setTimeout(fail, TOKEN_TIMEOUT_MS);
		const widgetId = turnstile.render(container, {
			sitekey: PUBLIC_TURNSTILE_SITE_KEY,
			action,
			appearance: 'interaction-only',
			callback: (token) => finish(() => resolve(token)),
			'error-callback': fail,
			'timeout-callback': fail
		});
	});
}

/** Adds a fresh token for `action`; without a site key (or if Cloudflare is blocked) the request goes as is. */
export async function withTurnstile(headers: Headers, action: TurnstileAction): Promise<Headers> {
	if (!turnstileEnabled) return headers;
	try {
		const widget = widgets.get(action);
		const token = widget ? await widget.take() : await hiddenToken(await load(), action);
		headers.set('X-Turnstile-Token', token);
	} catch {
		// The backend explains the rejection if a token was required.
	}
	return headers;
}
