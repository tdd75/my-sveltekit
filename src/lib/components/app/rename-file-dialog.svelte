<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { LoaderCircle } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		/** File being renamed; null when closed. */
		file: StoredFile | null;
		onRenamed: (file: StoredFile) => void;
	}

	let { file = $bindable(), onRenamed }: Props = $props();

	let name = $state('');
	let saving = $state(false);
	let error = $state('');
	let input = $state<HTMLInputElement | null>(null);

	$effect(() => {
		if (file) {
			name = file.name;
			error = '';
		}
	});

	/** Selects the name up to its extension, as file managers do. */
	function focusName() {
		const dot = name.lastIndexOf('.');
		input?.focus();
		input?.setSelectionRange(0, dot > 0 ? dot : name.length);
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const target = file;
		const next = name.trim();
		if (!target || !next) return;
		if (next === target.name) {
			file = null;
			return;
		}
		saving = true;
		error = '';
		try {
			onRenamed(await fileService.rename(target.id, next));
			file = null;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			saving = false;
		}
	}
</script>

<Dialog.Root
	open={file !== null}
	onOpenChange={(open) => {
		if (!open && !saving) file = null;
	}}
>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[60] bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-[60] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 text-foreground shadow-xl outline-none"
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				focusName();
			}}
		>
			<Dialog.Title class="mb-4 text-lg font-semibold">{m['files.rename']({})}</Dialog.Title>
			<form onsubmit={save}>
				<input
					bind:this={input}
					bind:value={name}
					class="h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
					aria-label={m['files.name']({})}
					maxlength="255"
					required
				/>
				{#if error}<p class="mt-2 text-sm text-destructive">{error}</p>{/if}
				<div class="mt-6 flex justify-end gap-2">
					<Button type="button" variant="ghost" disabled={saving} onclick={() => (file = null)}>
						{m['files.cancel']({})}
					</Button>
					<Button type="submit" disabled={saving || !name.trim()}>
						{#if saving}<LoaderCircle class="size-4 animate-spin" />{/if}
						{m['files.save']({})}
					</Button>
				</div>
			</form>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
