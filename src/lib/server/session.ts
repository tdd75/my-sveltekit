import type { Cookies } from '@sveltejs/kit';

export const INTERNAL_API_URL = process.env.INTERNAL_API_URL || 'http://localhost:8000';

/**
 * Renews the session on the server when only the refresh token is left, so guarded pages
 * render signed in instead of bouncing to the login page.
 */
export async function refreshSession(
	cookies: Cookies,
	headers: Record<string, string>
): Promise<void> {
	const refreshToken = cookies.get('refresh_token');
	if (!refreshToken || cookies.get('access_token')) return;

	let response: Response;
	try {
		response = await fetch(`${INTERNAL_API_URL}/api/v1/auth/refresh-token/`, {
			method: 'POST',
			headers: {
				...headers,
				'content-type': 'application/json',
				cookie: `refresh_token=${refreshToken}`
			},
			body: '{}',
			signal: AbortSignal.timeout(3000)
		});
	} catch {
		// API unreachable (e.g. mid-deploy): keep the cookie and let the client retry.
		return;
	}

	// A rejected token stays until the user signs in again, so a brief outage cannot end the session.
	if (!response.ok) return;

	for (const header of response.headers.getSetCookie()) {
		const [pair, ...attributes] = header.split(';').map((part) => part.trim());
		const separator = pair.indexOf('=');
		const maxAge = attributes.find((a) => a.toLowerCase().startsWith('max-age='));
		cookies.set(pair.slice(0, separator), pair.slice(separator + 1), {
			path: '/',
			httpOnly: true,
			secure: true,
			sameSite: 'lax',
			maxAge: maxAge ? Number(maxAge.split('=')[1]) : undefined
		});
	}
}
