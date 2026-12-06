import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ cookies, route }) => {
	// Only a live access token counts, so a rejected refresh token still lets the user sign in again.
	// Verification links must work whether or not the user is signed in.
	if (cookies.get('access_token') && route.id !== '/auth/verify-email') {
		redirect(303, '/');
	}
};
