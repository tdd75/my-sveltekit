<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		open: boolean;
		title: string;
		initial?: string;
		submitLabel: string;
		onSubmit: (name: string) => Promise<void>;
	}

	let { open = $bindable(), title, initial = '', submitLabel, onSubmit }: Props = $props();

	let name = $state('');
	let saving = $state(false);
	let error = $state('');
	let input = $state<HTMLInputElement>();

	$effect(() => {
		if (!open) return;
		name = initial;
		error = '';
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		saving = true;
		error = '';
		try {
			await onSubmit(name);
			open = false;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			saving = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				input?.focus();
			}}
		>
			<Dialog.Title class="mb-4 text-lg font-semibold">{title}</Dialog.Title>
			<form onsubmit={submit}>
				<input
					bind:this={input}
					bind:value={name}
					class="h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
					aria-label={m['media.playlist_name']({})}
					placeholder={m['media.playlist_name']({})}
					maxlength="100"
					required
				/>
				{#if error}<p class="mt-2 text-sm text-destructive">{error}</p>{/if}
				<div class="mt-6 flex justify-end gap-2">
					<Button type="button" variant="ghost" onclick={() => (open = false)}>
						{m['media.cancel']({})}
					</Button>
					<Button type="submit" disabled={saving || !name.trim()}>{submitLabel}</Button>
				</div>
			</form>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
