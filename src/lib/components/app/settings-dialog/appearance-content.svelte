<script lang="ts">
	import { Monitor, Moon, Sun } from '@lucide/svelte';
	import { themeStore, type ThemeMode } from '#lib/stores/theme.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import SectionHeader from './section-header.svelte';

	const modes: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
		{ value: 'light', label: m['nav.theme_light']({}), icon: Sun },
		{ value: 'dark', label: m['nav.theme_dark']({}), icon: Moon },
		{ value: 'system', label: m['nav.theme_system']({}), icon: Monitor }
	];
</script>

<SectionHeader title={m['nav.theme']({})} description={m['settings.appearance_description']({})} />

<div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
	<p class="mb-3 text-sm font-medium">{m['settings.theme']({})}</p>
	<div
		class="grid grid-cols-3 gap-3 sm:max-w-lg"
		role="radiogroup"
		aria-label={m['settings.theme']({})}
	>
		{#each modes as mode (mode.value)}
			{@const Icon = mode.icon}
			<label
				class="flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-4 text-sm transition-colors hover:bg-accent/50 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring"
			>
				<input
					type="radio"
					name="theme"
					class="sr-only"
					value={mode.value}
					checked={themeStore.mode === mode.value}
					onchange={() => themeStore.setMode(mode.value)}
				/>
				<Icon class="size-5" />
				{mode.label}
			</label>
		{/each}
	</div>
</div>
