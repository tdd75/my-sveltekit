<script lang="ts">
	// How to install the app, with this device's way first and a one-tap install where offered.
	import { CircleCheck, Download, Monitor, Smartphone, Tablet } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { install, type Platform } from '#lib/stores/install.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	/** On the public page the device is unknown until load, so nothing is marked as this one. */
	let { markDevice = true }: { markDevice?: boolean } = $props();

	const guides: Record<
		Platform,
		{ icon: typeof Monitor; title: () => string; steps: (() => string)[] }
	> = {
		ios: {
			icon: Tablet,
			title: () => m['install.ios_title']({}),
			steps: [
				() => m['install.ios_step1']({}),
				() => m['install.ios_step2']({}),
				() => m['install.ios_step3']({})
			]
		},
		android: {
			icon: Smartphone,
			title: () => m['install.android_title']({}),
			steps: [
				() => m['install.android_step1']({}),
				() => m['install.android_step2']({}),
				() => m['install.android_step3']({})
			]
		},
		desktop: {
			icon: Monitor,
			title: () => m['install.desktop_title']({}),
			steps: [
				() => m['install.desktop_step1']({}),
				() => m['install.desktop_step2']({}),
				() => m['install.desktop_step3']({})
			]
		}
	};

	const order = $derived<Platform[]>(
		markDevice
			? [
					install.platform,
					...(['ios', 'android', 'desktop'] as Platform[]).filter((p) => p !== install.platform)
				]
			: ['ios', 'android', 'desktop']
	);
</script>

<div class="space-y-4">
	{#if install.standalone}
		<p class="flex items-center gap-2 rounded-lg border bg-card p-4 text-sm">
			<CircleCheck class="size-5 shrink-0 text-green-600" />
			{m['install.installed']({})}
		</p>
	{:else if install.canPrompt}
		<Button class="rounded-full" onclick={() => install.prompt()}>
			<Download class="size-4" />
			{m['install.button']({})}
		</Button>
	{/if}

	<div class="grid gap-3 md:grid-cols-3">
		{#each order as platform (platform)}
			{@const guide = guides[platform]}
			{@const Icon = guide.icon}
			{@const current = markDevice && platform === install.platform}
			<div
				class="rounded-xl border bg-card p-4 {current
					? 'border-primary/50 ring-1 ring-primary/30'
					: ''}"
			>
				<p class="flex items-center gap-2 font-medium">
					<Icon class="size-4 text-muted-foreground" />
					{guide.title()}
					{#if current}
						<span class="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
							{m['install.this_device']({})}
						</span>
					{/if}
				</p>
				<ol class="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
					{#each guide.steps as step, index (index)}
						<li>{step()}</li>
					{/each}
				</ol>
			</div>
		{/each}
	</div>
</div>
