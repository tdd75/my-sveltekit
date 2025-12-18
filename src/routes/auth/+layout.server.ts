import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, route }) => {
	// Verification links must work whether or not the user is signed in.
	if (locals.isAuthenticated && route.id !== '/auth/verify-email') {
		redirect(303, '/');
	}
};
