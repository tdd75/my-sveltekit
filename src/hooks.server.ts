import type { Handle } from '@sveltejs/kit/hooks';
import { sequence } from '@sveltejs/kit/hooks';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { refreshSession } from '#lib/server/session.js';

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) => {
		return resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) => html.replace('%paraglide.lang%', locale)
			}
		);
	});

const handleAuth: Handle = async ({ event, resolve }) => {
	const forwarded: Record<string, string> = { 'x-forwarded-for': event.getClientAddress() };
	const userAgent = event.request.headers.get('user-agent');
	if (userAgent) forwarded['user-agent'] = userAgent;
	await refreshSession(event.cookies, forwarded);

	event.locals.isAuthenticated = !!(
		event.cookies.get('access_token') || event.cookies.get('refresh_token')
	);

	return resolve(event);
};

// Sequence handlers
export const handle: Handle = sequence(handleAuth, handleParaglide);
