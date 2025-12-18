<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { KeyRound } from '@lucide/svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { Button } from '#lib/components/ui/button/index.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { PASSKEYS_KEY } from '#lib/hooks/use-passkeys.svelte.js';
	import {
		PasskeyCancelled,
		addPasskey,
		deviceCanHoldPasskey,
		listPasskeys,
		type Passkey
	} from '#lib/services/passkey.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	const profile = useUserProfile();
	const queryClient = useQueryClient();

	let open = $state(false);
	let busy = $state(false);
	let error = $state('');
	let checked: number | null = null;

	const dismissKey = (id: number) => `passkey-prompt-dismissed:${id}`;

	function dismissed(id: number) {
		try {
			return localStorage.getItem(dismissKey(id)) !== null;
		} catch {
			return true;
		}
	}

	// Offer a passkey once per sign-in to users who have none on a device that can hold one.
	$effect(() => {
		const id = authStore.isAuthenticated ? profile.data?.id : undefined;
		if (id === undefined || id === checked || dismissed(id)) return;
		checked = id;
		(async () => {
			if (!(await deviceCanHoldPasskey())) return;
			const passkeys = await queryClient.fetchQuery({
				queryKey: PASSKEYS_KEY,
				queryFn: listPasskeys
			});
			open = passkeys.length === 0;
		})().catch(() => {});
	});

	function notNow() {
		const id = profile.data?.id;
		try {
			if (id !== undefined) localStorage.setItem(dismissKey(id), new Date().toISOString());
		} catch {
			// Private mode: the prompt may come back next time.
		}
		open = false;
	}

	async function add() {
		busy = true;
		error = '';
		try {
			const passkey = await addPasskey();
			queryClient.setQueryData<Passkey[]>(PASSKEYS_KEY, (list = []) => [...list, passkey]);
			open = false;
		} catch (err) {
			if (!(err instanceof PasskeyCancelled)) error = (err as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Dialog.Root {open} onOpenChange={(value) => !value && notNow()}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			<div class="mb-4 flex size-10 items-center justify-center rounded-full bg-primary/10">
				<KeyRound class="size-5 text-primary" />
			</div>
			<Dialog.Title class="text-lg font-semibold">{m['passkey.prompt_title']({})}</Dialog.Title>
			<Dialog.Description class="mt-2 text-sm text-muted-foreground">
				{m['passkey.prompt_description']({})}
			</Dialog.Description>
			{#if error}
				<p class="mt-3 text-sm text-destructive" role="alert">{error}</p>
			{/if}
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" disabled={busy} onclick={notNow}>
					{m['passkey.prompt_later']({})}
				</Button>
				<Button disabled={busy} onclick={add}>
					{busy ? m['passkey.adding']({}) : m['passkey.add']({})}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
