import { error, redirect } from '@sveltejs/kit';
import { isAdmin } from '#lib/services/auth.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, parent }) => {
	if (!locals.isAuthenticated) throw redirect(302, '/auth/login');

	// No profile means the token needs a refresh; the API still enforces the role.
	const { user } = await parent();
	if (user && !isAdmin(user)) throw error(403, 'Forbidden');

	return {};
};
