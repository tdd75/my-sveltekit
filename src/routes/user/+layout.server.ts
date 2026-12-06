import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

// The refresh token alone counts: if it could not be renewed yet, the client retries or asks to sign in.
export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.isAuthenticated) {
		throw redirect(302, '/auth/login');
	}

	return {};
};
