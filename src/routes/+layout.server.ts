import type { UserProfile } from '#lib/services/auth.js';

const INTERNAL_API_URL = process.env.INTERNAL_API_URL || 'http://localhost:8000';

export const load = async ({ locals, cookies, request }) => {
	return {
		isAuthenticated: locals.isAuthenticated,
		user: await loadUserProfile(cookies.get('access_token'), request.headers.get('accept-language'))
	};
};

// null lets the client fetch it (and refresh the token) itself
async function loadUserProfile(
	accessToken: string | undefined,
	acceptLanguage: string | null
): Promise<UserProfile | null> {
	if (!accessToken) return null;

	try {
		const response = await fetch(`${INTERNAL_API_URL}/api/v1/user/profile/`, {
			headers: {
				cookie: `access_token=${accessToken}`,
				...(acceptLanguage ? { 'accept-language': acceptLanguage } : {})
			},
			signal: AbortSignal.timeout(3000)
		});
		return response.ok ? ((await response.json()) as UserProfile) : null;
	} catch {
		return null;
	}
}
