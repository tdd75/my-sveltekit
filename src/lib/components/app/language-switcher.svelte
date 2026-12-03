<script lang="ts">
	import { DropdownMenu } from 'bits-ui';
	import { Check, ChevronDown } from '@lucide/svelte';
	import LocaleFlag from '#lib/components/app/locale-flag.svelte';
	import { locales, getLocale, setLocale } from '#lib/paraglide/runtime.js';
	import * as m from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';

	let { class: className = '' }: { class?: string } = $props();

	// Each language is named in its own language.
	const names: Record<string, string> = { en: 'English', vi: 'Tiếng Việt' };
	const current = getLocale();

	function choose(locale: (typeof locales)[number]) {
		if (locale === current) return;
		setLocale(locale);
		window.location.reload();
	}
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		class={cn(
			'flex h-9 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
			className
		)}
		aria-label={m['nav.language']({})}
	>
		<LocaleFlag locale={current} />
		<span class="uppercase">{current}</span>
		<ChevronDown class="size-3.5 text-muted-foreground" />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content
		class="z-50 min-w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
		sideOffset={5}
		align="end"
	>
		{#each locales as locale (locale)}
			<DropdownMenu.Item
				class="flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
				onSelect={() => choose(locale)}
			>
				<LocaleFlag {locale} />
				<span class="flex-1">{names[locale] ?? locale}</span>
				{#if locale === current}<Check class="size-4" />{/if}
			</DropdownMenu.Item>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>
