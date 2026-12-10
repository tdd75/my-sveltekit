<script lang="ts">
	import { onMount } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { X } from '@lucide/svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import GoogleDriveCard from '#lib/components/app/google-drive-card.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let notice = $state('');

	// The Google Drive callback comes back with `?connections=1`, plus `drive_error` on failure.
	onMount(() => {
		const url = page.url;
		if (!url.searchParams.has('connections')) return;
		const failure = url.searchParams.get('drive_error');
		notice =
			failure === 'unavailable'
				? m['drive.unavailable']({})
				: failure
					? m['drive.connect_failed']({})
					: '';
		open = true;
		const clean = new URL(url.href);
		clean.searchParams.delete('connections');
		clean.searchParams.delete('drive_error');
		replaceState(clean, page.state);
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			onOpenAutoFocus={(event) => event.preventDefault()}
			class="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none"
		>
			<div class="flex items-center justify-between gap-4 border-b p-4">
				<div class="min-w-0">
					<Dialog.Title class="text-lg font-semibold">{m['settings.connections']({})}</Dialog.Title>
					<Dialog.Description class="text-sm text-muted-foreground">
						{m['settings.connections_description']({})}
					</Dialog.Description>
				</div>
				<Dialog.Close
					class="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent"
					aria-label={m['files.close']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
			</div>
			<div class="min-h-0 overflow-y-auto p-4">
				<GoogleDriveCard {notice} />
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
