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
	let saving = $state<string | null>(null);
	let error = $state('');
	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(async () => {
		try {
			configs = await configService.list();
			drafts = Object.fromEntries(configs.map((config) => [config.key, config.value]));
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

	function replace(next: SystemConfig) {
		configs = configs?.map((config) => (config.key === next.key ? next : config)) ?? null;
		drafts[next.key] = next.value;
		errors[next.key] = '';
	}

	async function save(event: SubmitEvent, config: SystemConfig) {
		event.preventDefault();
		saving = config.key;
		try {
			replace(await configService.update(config.key, Number(drafts[config.key])));
			showNotice(m['admin.updated']({}));
		} catch (err) {
			errors[config.key] = message(err);
		} finally {
			saving = null;
		}
	}

	async function reset(config: SystemConfig) {
		saving = config.key;
		try {
			await configService.reset(config.key);
			replace({ ...config, value: config.default_value, updated_at: null });
			showNotice(m['admin.config_reset_done']({}));
		} catch (err) {
			errors[config.key] = message(err);
		} finally {
			saving = null;
		}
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
		<div class="animate-pulse divide-y rounded-xl border" aria-busy="true">
			{#each { length: 6 }, index (index)}
				<div class="h-24 bg-muted/30"></div>
			{/each}
		</div>
	{:else}
		<ul class="divide-y rounded-xl border">
			{#each configs as config (config.key)}
				{@const changed = Number(drafts[config.key]) !== config.value}
				<li class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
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
					<form class="flex shrink-0 items-center gap-2" onsubmit={(event) => save(event, config)}>
						<Input
							type="number"
							required
							step="1"
							min={config.min}
							max={config.max}
							class="w-28"
							aria-label={m['admin.config_value']({ key: config.key })}
							bind:value={drafts[config.key]}
						/>
						<Button type="submit" size="sm" disabled={!changed || saving === config.key}>
							{m['admin.save']({})}
						</Button>
						<!-- Always rendered so the inputs line up whether or not a row can be reset. -->
						<Button
							type="button"
							variant="ghost"
							size="icon"
							class={config.updated_at ? '' : 'invisible'}
							aria-label={m['admin.config_reset']({})}
							title={m['admin.config_reset']({})}
							disabled={!config.updated_at || saving === config.key}
							onclick={() => reset(config)}
						>
							<RotateCcw class="size-4" />
						</Button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</div>

{#if notice}
	<div
		class="fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
		role="status"
	>
		{notice}
	</div>
{/if}
