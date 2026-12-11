const PAGES = ['/', '/auth/register', '/auth/login', '/privacy', '/terms', '/cookies'];

export const GET = ({ url }) =>
	new Response(
		`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map((path) => `\t<url><loc>${url.origin}${path}</loc></url>`).join('\n')}
</urlset>
`,
		{ headers: { 'content-type': 'application/xml; charset=utf-8' } }
	);
