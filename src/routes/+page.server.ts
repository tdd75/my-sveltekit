import { redirect } from '@sveltejs/kit';

// Files is the start page; signed-out visitors go on to the login.
export const load = () => redirect(307, '/user/files');
