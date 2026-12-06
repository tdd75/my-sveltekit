<script lang="ts">
	import * as m from '#lib/paraglide/messages.js';

	const links = [
		{ href: '/terms', label: m['legal.terms'] },
		{ href: '/privacy', label: m['legal.privacy'] },
		{ href: '/cookies', label: m['legal.cookies'] }
	];
</script>

<footer class="border-t">
	<div
		class="app-container flex flex-col items-center gap-3 py-6 text-sm text-muted-foreground md:flex-row md:justify-between"
	>
		<p>{m['legal.copyright']({ year: new Date().getFullYear() })}</p>
		<nav class="flex flex-wrap justify-center gap-x-6 gap-y-2">
			{#each links as link (link.href)}
				<a href={link.href} class="hover:text-foreground">{link.label({})}</a>
			{/each}
		</nav>
	</div>
</footer>
