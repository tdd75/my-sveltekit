<script lang="ts">
	// Tells phone users once that the app can live on their home screen; gone for good once closed.
	import { page } from '$app/state';
	import { Download, X } from '@lucide/svelte';
	import { openSettings } from '#lib/components/app/settings-dialog/settings-dialog.svelte.js';
	import { install } from '#lib/stores/install.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	const KEY = 'install-banner-dismissed';
	let dismissed = $state(true);

	$effect(() => {
		try {
			dismissed = localStorage.getItem(KEY) !== null;
		} catch {
			dismissed = false;
		}
	});

	const shown = $derived(
		!dismissed &&
			!install.standalone &&
			install.platform !== 'desktop' &&
			page.url.pathname.startsWith('/user')
	);

	function dismiss() {
		dismissed = true;
		try {
			localStorage.setItem(KEY, new Date().toISOString());
		} catch {
			// shown again next visit
		}
	}

	async function act() {
		if (install.canPrompt) {
			if (await install.prompt()) dismiss();
		} else openSettings('app');
	}
</script>

{#if shown}
	<div
		class="fixed inset-x-3 bottom-3 z-40 mb-(--player-h) flex items-center gap-3 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
		role="region"
		aria-label={m['install.title']({})}
	>
		<img src="/icon-192.png" alt="" class="size-10 shrink-0 rounded-lg" />
		<p class="min-w-0 flex-1 text-sm">{m['install.banner']({})}</p>
		<button
			class="flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
			onclick={act}
		>
			<Download class="size-4" />
			{install.canPrompt ? m['install.banner_action']({}) : m['install.banner_how']({})}
		</button>
		<button
			class="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
			aria-label={m['install.dismiss']({})}
			onclick={dismiss}
		>
			<X class="size-4" />
		</button>
	</div>
{/if}
