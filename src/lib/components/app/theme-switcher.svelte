<script lang="ts">
	import { Monitor, Moon, Sun } from '@lucide/svelte';
	import { themeStore, type ThemeMode } from '#lib/stores/theme.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';

	let { class: className = '' }: { class?: string } = $props();

	const modes: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
		{ value: 'light', label: m['nav.theme_light']({}), icon: Sun },
		{ value: 'dark', label: m['nav.theme_dark']({}), icon: Moon },
		{ value: 'system', label: m['nav.theme_system']({}), icon: Monitor }
	];
</script>

<div
	class={cn('flex h-9 items-center gap-1 rounded-md border bg-muted/50 p-1', className)}
	role="radiogroup"
	aria-label={m['nav.theme']({})}
>
	{#each modes as mode (mode.value)}
		{@const Icon = mode.icon}
		<button
			type="button"
			role="radio"
			aria-checked={themeStore.mode === mode.value}
			aria-label={mode.label}
			title={mode.label}
			class="flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-background"
			class:bg-background={themeStore.mode === mode.value}
			class:text-foreground={themeStore.mode === mode.value}
			class:text-muted-foreground={themeStore.mode !== mode.value}
			onclick={() => themeStore.setMode(mode.value)}
		>
			<Icon class="size-4" />
		</button>
	{/each}
</div>
