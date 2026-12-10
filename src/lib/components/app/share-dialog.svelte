<!-- Shares a file or folder: its public link, a copy button and the device's own share sheet. -->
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
	import { Check, Copy, Link2Off, LoaderCircle, Share2, X } from '@lucide/svelte';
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

	const service = $derived(target?.kind === 'folder' ? folderService : fileService);
	const url = $derived(token ? service.shareUrl(token) : '');
	const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

	// Opening the dialog turns the link on, so it is ready to copy or hand to another app.
	$effect(() => {
		const current = target;
		token = current?.token;
		copied = false;
		error = '';
		if (!current || current.token) return;
		busy = true;
		service
			.share(current.id)
			.then((value) => {
				if (target !== current) return;
				token = value;
				onChanged?.(current, value);
			})
			.catch((err) => (error = err.message))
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
		} catch {
			// closed without picking an app
		}
	}

	async function stop() {
		if (!target) return;
		const current = target;
		busy = true;
		try {
			await service.unshare(current.id);
			onChanged?.(current, undefined);
			target = null;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			busy = false;
		}
	}
</script>

<Dialog.Root open={target !== null} onOpenChange={(open) => !open && (target = null)}>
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

			{#if error}<p class="mt-3 text-sm text-destructive">{error}</p>{/if}

			<div class="mt-4 flex flex-wrap items-center gap-2">
				{#if canShare}
					<Button class="flex-1 rounded-full" disabled={!token} onclick={shareNative}>
						<Share2 class="size-4" />
						{m['files.share_via']({})}
					</Button>
				{/if}
				<Button
					variant="ghost"
					class="rounded-full text-destructive hover:text-destructive {canShare ? '' : 'ml-auto'}"
					disabled={!token || busy}
					onclick={stop}
				>
					<Link2Off class="size-4" />
					{m['files.stop_sharing']({})}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
