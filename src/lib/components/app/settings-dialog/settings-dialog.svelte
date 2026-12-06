<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { ShieldCheck, SunMoon, UserRound } from '@lucide/svelte';
	import ProfileContent from './profile-content.svelte';
	import AppearanceContent from './appearance-content.svelte';
	import SecurityContent from './security-content.svelte';
	import { settingsDialog } from './settings-dialog.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	// Groups are split by a line in the sidebar: the account first, then the app.
	const groups = [
		[
			{ id: 'profile', label: m['profile.title']({}), icon: UserRound },
			{ id: 'security', label: m['settings.security']({}), icon: ShieldCheck }
		],
		[{ id: 'appearance', label: m['nav.theme']({}), icon: SunMoon }]
	] as const;
</script>

<Dialog.Root bind:open={settingsDialog.open}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			onOpenAutoFocus={(event) => event.preventDefault()}
			class="fixed top-1/2 left-1/2 z-50 flex h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg border bg-background shadow-xl outline-none sm:h-[min(48rem,calc(100dvh-4rem))] sm:flex-row"
		>
			<nav
				class="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-3 py-2 sm:w-56 sm:flex-col sm:items-stretch sm:border-r sm:border-b-0 sm:bg-muted/30 sm:p-3"
			>
				<Dialog.Title class="sr-only px-2 pt-1 pb-3 text-lg font-semibold sm:not-sr-only">
					{m['settings.title']({})}
				</Dialog.Title>
				{#each groups as sections, index (index)}
					{#if index > 0}
						<div
							role="separator"
							class="mx-1 h-5 w-px shrink-0 bg-border sm:mx-2 sm:my-2 sm:h-px sm:w-auto"
						></div>
					{/if}
					{#each sections as section (section.id)}
						{@const Icon = section.icon}
						<button
							type="button"
							class="flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent sm:py-2 {settingsDialog.section ===
							section.id
								? 'bg-accent'
								: 'text-muted-foreground'}"
							aria-current={settingsDialog.section === section.id ? 'page' : undefined}
							onclick={() => (settingsDialog.section = section.id)}
						>
							<Icon class="size-4" />
							{section.label}
						</button>
					{/each}
				{/each}
			</nav>
			<div class="flex min-h-0 min-w-0 flex-1 flex-col">
				{#if settingsDialog.section === 'profile'}
					<ProfileContent inDialog />
				{:else if settingsDialog.section === 'security'}
					<SecurityContent inDialog />
				{:else if settingsDialog.section === 'appearance'}
					<AppearanceContent />
				{/if}
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
