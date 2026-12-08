<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { configService, type SystemConfig } from '#lib/services/config.js';
	import * as m from '#lib/paraglide/messages.js';
	import { RotateCcw, SlidersHorizontal } from '@lucide/svelte';

	let configs = $state<SystemConfig[] | null>(null);
	let drafts = $state<Record<string, number>>({});
	let errors = $state<Record<string, string>>({});
	let saving = $state(false);
	let error = $state('');
	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	const sectionLabels: Record<string, () => string> = {
		export: () => m['admin.config_section_export']({}),
		download: () => m['admin.config_section_download']({}),
		upload: () => m['admin.config_section_upload']({})
	};

	// Keys are grouped by their prefix, e.g. `export.queue_max` belongs to "export".
	const sections = $derived.by(() => {
		const groups: { name: string; items: SystemConfig[] }[] = [];
		for (const config of configs ?? []) {
			const name = config.key.split('.')[0];
			const group = groups.find((item) => item.name === name);
			if (group) group.items.push(config);
			else groups.push({ name, items: [config] });
		}
		return groups;
	});
	const changed = $derived(
		(configs ?? []).filter((config) => Number(drafts[config.key]) !== config.value)
	);

	onMount(async () => {
		try {
			configs = await configService.list();
			discard();
		} catch (err) {
			error = message(err);
		}
	});

	function message(err: unknown) {
		return err instanceof Error ? err.message : String(err);
	}

	function showNotice(text: string) {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = ''), 3000);
	}

	function discard() {
		drafts = Object.fromEntries((configs ?? []).map((config) => [config.key, config.value]));
		errors = {};
	}

	/** Saves every changed value; going back to the default drops the override instead. */
	async function save(event: SubmitEvent) {
		event.preventDefault();
		saving = true;
		errors = {};
		let failed = false;
		for (const config of changed) {
			const value = Number(drafts[config.key]);
			try {
				let next: SystemConfig;
				if (value === config.default_value && config.updated_at) {
					await configService.reset(config.key);
					next = { ...config, value, updated_at: null };
				} else {
					next = await configService.update(config.key, value);
				}
				configs = configs?.map((item) => (item.key === next.key ? next : item)) ?? null;
			} catch (err) {
				errors[config.key] = message(err);
				failed = true;
			}
		}
		saving = false;
		if (!failed) showNotice(m['admin.updated']({}));
	}
</script>

<PageTitle parts={[m['admin.config_title']({}), m['admin.panel']({})]} />

<div class="mx-auto max-w-5xl px-5 py-6 sm:px-6 sm:py-8">
	<h1 class="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
		<SlidersHorizontal class="size-6 sm:size-7" />
		{m['admin.config_title']({})}
	</h1>
	<p class="mt-1 mb-4 text-sm text-muted-foreground sm:mt-2 sm:mb-6 sm:text-base">
		{m['admin.config_description']({})}
	</p>

	{#if error}
		<p class="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
	{:else if !configs}
		<div class="animate-pulse space-y-6" aria-busy="true">
			{#each { length: 3 }, index (index)}
				<div class="h-40 rounded-xl border bg-muted/30"></div>
			{/each}
		</div>
	{:else}
		<form class="space-y-6" onsubmit={save}>
			{#each sections as section (section.name)}
				<section>
					<h2 class="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
						{sectionLabels[section.name]?.() ?? section.name}
					</h2>
					<ul class="divide-y rounded-xl border">
						{#each section.items as config (config.key)}
							{@const draft = Number(drafts[config.key])}
							<li
								class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between {draft !==
								config.value
									? 'bg-primary/5'
									: ''}"
							>
								<div class="min-w-0 space-y-1">
									<p class="flex flex-wrap items-center gap-2 font-medium">
										{config.description}
										{#if config.updated_at}
											<span
												class="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
											>
												{m['admin.config_custom']({})}
											</span>
										{/if}
									</p>
									<p class="font-mono text-xs text-muted-foreground">{config.key}</p>
									<p class="text-xs text-muted-foreground">
										{m['admin.config_default']({
											value: config.default_value,
											min: config.min,
											max: config.max
										})}
									</p>
									{#if errors[config.key]}
										<p class="text-sm text-destructive">{errors[config.key]}</p>
									{/if}
								</div>
								<div class="flex shrink-0 items-center gap-1">
									<Input
										type="number"
										required
										step="1"
										min={config.min}
										max={config.max}
										class="h-9 w-28"
										aria-label={m['admin.config_value']({ key: config.key })}
										bind:value={drafts[config.key]}
									/>
									<!-- Always rendered so the inputs line up whether or not a row can be reset. -->
									<Button
										type="button"
										variant="ghost"
										size="icon"
										class="size-9 {draft === config.default_value ? 'invisible' : ''}"
										aria-label={m['admin.config_reset']({})}
										title={m['admin.config_reset']({})}
										disabled={draft === config.default_value}
										onclick={() => (drafts[config.key] = config.default_value)}
									>
										<RotateCcw class="size-4" />
									</Button>
								</div>
							</li>
						{/each}
					</ul>
				</section>
			{/each}

			<div
				class="sticky bottom-0 -mx-5 flex justify-end gap-2 border-t bg-background/95 px-5 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4"
			>
				<Button
					type="button"
					variant="ghost"
					disabled={changed.length === 0 || saving}
					onclick={discard}
				>
					{m['admin.cancel']({})}
				</Button>
				<Button type="submit" disabled={changed.length === 0 || saving}>
					{m['admin.save']({})}
				</Button>
			</div>
		</form>
	{/if}
</div>

{#if notice}
	<div
		class="fixed bottom-20 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
		role="status"
	>
		{notice}
	</div>
{/if}
