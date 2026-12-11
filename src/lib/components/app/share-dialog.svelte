<!-- Shares a file or folder. Where the device has its own share sheet (which already copies the
link) that opens straight away; elsewhere a panel shows the link with a copy button. -->
<script lang="ts" module>
	export interface ShareTarget {
		kind: 'file' | 'folder';
		id: number;
		name: string;
		token?: string;
	}
</script>

<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { Check, Copy, LoaderCircle, Share2, X } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { fileService, folderService } from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';

	let {
		target = $bindable(),
		onChanged
	}: {
		/** What is being shared; null when closed. */
		target: ShareTarget | null;
		/** The new token, or undefined once sharing stopped. */
		onChanged?: (target: ShareTarget, token: string | undefined) => void;
	} = $props();

	let token = $state<string | undefined>();
	let busy = $state(false);
	let copied = $state(false);
	let error = $state('');
	/** The panel only shows without a share sheet, or when the sheet could not be opened. */
	let panel = $state(false);

	const service = $derived(target?.kind === 'folder' ? folderService : fileService);
	const url = $derived(token ? service.shareUrl(token) : '');
	const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

	// Opening the dialog turns the link on, so it is ready to copy or hand to another app.
	$effect(() => {
		const current = target;
		token = current?.token;
		copied = false;
		error = '';
		panel = !canShare;
		if (!current) return;
		if (current.token) {
			if (canShare) shareNative();
			return;
		}
		busy = true;
		service
			.share(current.id)
			.then((value) => {
				if (target !== current) return;
				token = value;
				onChanged?.(current, value);
				if (canShare) shareNative();
			})
			.catch((err) => {
				error = err.message;
				panel = true;
			})
			.finally(() => (busy = false));
	});

	async function copy() {
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			error = m['files.error_failed']({});
		}
	}

	async function shareNative() {
		try {
			await navigator.share({ title: target?.name, url });
			target = null;
		} catch (err) {
			// The sheet needs a fresh tap when creating the link took too long; offer a button for it.
			if (err instanceof DOMException && err.name === 'NotAllowedError') panel = true;
			else target = null;
		}
	}
</script>

<Dialog.Root open={target !== null && panel} onOpenChange={(open) => !open && (target = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[70] bg-black/50" />
		<Dialog.Content
			class="fixed inset-x-0 bottom-0 z-[70] rounded-t-2xl border bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-foreground shadow-xl outline-none sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
			onOpenAutoFocus={(event) => event.preventDefault()}
		>
			<div class="flex items-start gap-3">
				<div class="min-w-0 flex-1">
					<Dialog.Title class="text-lg font-semibold break-words">
						{m['files.share_title']({ name: target?.name ?? '' })}
					</Dialog.Title>
					<Dialog.Description class="mt-1 text-sm text-muted-foreground">
						{target?.kind === 'folder'
							? m['files.share_folder_hint']({})
							: m['files.share_file_hint']({})}
					</Dialog.Description>
				</div>
				<Dialog.Close
					class="-mt-1 -mr-2 flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
					aria-label={m['files.close']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
			</div>

			{#if !canShare}
				<div class="mt-4 flex items-center gap-2 rounded-lg border bg-muted/50 p-1.5 pl-3">
					{#if busy && !token}
						<LoaderCircle class="size-4 animate-spin text-muted-foreground" />
						<span class="flex-1"></span>
					{:else}
						<input
							readonly
							value={url}
							class="min-w-0 flex-1 truncate bg-transparent text-sm outline-none"
							aria-label={m['files.share_link']({})}
							onfocus={(event) => event.currentTarget.select()}
						/>
					{/if}
					<Button size="sm" variant="secondary" disabled={!token} onclick={copy}>
						{#if copied}<Check class="size-4" />{m['files.copied']({})}{:else}<Copy
								class="size-4"
							/>{m['files.copy']({})}{/if}
					</Button>
				</div>
			{/if}

			{#if error}<p class="mt-3 text-sm text-destructive">{error}</p>{/if}

			{#if canShare}
				<Button class="mt-4 w-full rounded-full" disabled={!token} onclick={shareNative}>
					<Share2 class="size-4" />
					{m['files.share_via']({})}
				</Button>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
