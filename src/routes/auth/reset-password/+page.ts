import { redirect } from '@sveltejs/kit';

// Reset now happens inside the forgot-password flow.
export function load() {
	redirect(308, '/auth/forgot-password');
}
