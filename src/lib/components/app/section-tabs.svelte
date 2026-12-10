<script lang="ts">
	import { page } from '$app/state';

	let {
		label,
		tabs
	}: {
		label: string;
		/** The first tab matches its path exactly, the others also match the pages under them. */
		tabs: { href: string; label: string }[];
	} = $props();

	const path = $derived(page.url.pathname);
</script>

<nav class="mb-6 flex gap-2" aria-label={label}>
	{#each tabs as tab, index (tab.href)}
		{@const active = index === 0 ? path === tab.href : path.startsWith(tab.href)}
		<a
			href={tab.href}
			class="rounded-full px-4 py-1.5 text-sm font-medium transition-colors {active
				? 'bg-primary text-primary-foreground'
				: 'bg-muted text-muted-foreground hover:text-foreground'}"
			aria-current={active ? 'page' : undefined}
		>
			{tab.label}
		</a>
	{/each}
</nav>
