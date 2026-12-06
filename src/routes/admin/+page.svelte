<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { onMount } from 'svelte';
	import { Card, CardContent } from '#lib/components/ui/card/index.js';
	import { userService, type AdminStats } from '#lib/services/user.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { File, HardDrive, LayoutDashboard, Link, Users } from '@lucide/svelte';

	let stats = $state<AdminStats | null>(null);
	let error = $state('');

	onMount(async () => {
		try {
			stats = await userService.stats();
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		}
	});

	const cards = $derived(
		stats
			? [
					{
						label: m['admin.stats_users']({}),
						value: String(stats.user_count),
						hint: m['admin.stats_admins']({ count: stats.admin_count }),
						icon: Users,
						href: '/admin/users'
					},
					{ label: m['admin.stats_files']({}), value: String(stats.file_count), icon: File },
					{
						label: m['admin.stats_storage']({}),
						value: formatBytes(stats.used_bytes),
						icon: HardDrive
					},
					{ label: m['admin.stats_shared']({}), value: String(stats.shared_count), icon: Link }
				]
			: []
	);
</script>

<PageTitle parts={[m['admin.overview']({}), m['admin.panel']({})]} />

<div class="mx-auto max-w-5xl px-5 py-6 sm:px-6 sm:py-8">
	<h1 class="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
		<LayoutDashboard class="size-6 sm:size-7" />
		{m['admin.overview']({})}
	</h1>
	<p class="mt-1 mb-4 text-sm text-muted-foreground sm:mt-2 sm:mb-6 sm:text-base">
		{m['admin.overview_description']({})}
	</p>

	{#if error}
		<p class="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
	{:else if !stats}
		<div class="grid animate-pulse grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-busy="true">
			{#each { length: 4 }, index (index)}
				<div class="h-24 rounded-xl border bg-muted/50 sm:h-28"></div>
			{/each}
		</div>
	{:else}
		<div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
			{#each cards as card (card.label)}
				{@const Icon = card.icon}
				<svelte:element
					this={card.href ? 'a' : 'div'}
					href={card.href}
					class="block rounded-xl transition-colors {card.href ? 'hover:bg-accent/50' : ''}"
				>
					<Card class="h-full bg-transparent py-4 sm:py-6">
						<CardContent class="space-y-1 px-4 sm:space-y-2 sm:px-6">
							<div class="flex items-center justify-between text-sm text-muted-foreground">
								{card.label}
								<Icon class="size-4" />
							</div>
							<p class="text-2xl font-semibold tabular-nums sm:text-3xl">{card.value}</p>
							{#if card.hint}
								<p class="text-xs text-muted-foreground">{card.hint}</p>
							{/if}
						</CardContent>
					</Card>
				</svelte:element>
			{/each}
		</div>
	{/if}
</div>
