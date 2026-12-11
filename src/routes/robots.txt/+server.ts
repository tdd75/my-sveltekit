// The app itself sits behind sign-in, so only the public pages are worth crawling.
export const GET = ({ url }) =>
	new Response(
		[
			'User-agent: *',
			'Allow: /',
			'Disallow: /user/',
			'Disallow: /admin',
			'Disallow: /api/',
			'Disallow: /s/',
			`Sitemap: ${url.origin}/sitemap.xml`,
			''
		].join('\n'),
		{ headers: { 'content-type': 'text/plain; charset=utf-8' } }
	);
