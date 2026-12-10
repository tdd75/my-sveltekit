<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { APP_NAME } from '#lib/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { Clapperboard, FileText, Folder, Image, Music } from '@lucide/svelte';

	const features = $derived([
		{ href: '/user/files', label: m['nav.files']({}), icon: Folder },
		{ href: '/user/documents', label: m['media.documents']({}), icon: FileText },
		{ href: '/user/photos', label: m['media.photos']({}), icon: Image },
		{ href: '/user/music', label: m['media.music']({}), icon: Music },
		{ href: '/user/videos', label: m['media.videos']({}), icon: Clapperboard }
	]);
</script>

<PageTitle />

<div class="app-container flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center py-12">
	<h1 class="text-3xl font-semibold">{APP_NAME}</h1>
	<div class="mt-10 grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-5">
		{#each features as feature (feature.href)}
			{@const Icon = feature.icon}
			<a
				href={feature.href}
				class="flex flex-col items-center gap-3 rounded-xl border bg-card p-6 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			>
				<Icon class="size-8" stroke-width={1.5} />
				{feature.label}
			</a>
		{/each}
	</div>
</div>
