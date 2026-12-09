import { redirect } from '@sveltejs/kit';

// Old links from before music and videos got their own pages.
export function load({ url }) {
	redirect(308, url.searchParams.get('tab') === 'video' ? '/user/videos' : '/user/music');
}
