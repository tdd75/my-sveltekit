<script lang="ts">
	import { onMount } from 'svelte';
	import { KeyRound, Trash2 } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.js';
	import { useQueryClient } from '@tanstack/svelte-query';
	import {
		PasskeyCancelled,
		addPasskey,
		deletePasskey,
		passkeySupported,
		type Passkey
	} from '#lib/services/passkey.js';
	import { PASSKEYS_KEY, usePasskeys } from '#lib/hooks/use-passkeys.svelte.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import * as m from '#lib/paraglide/messages.js';

	const query = usePasskeys();
	const queryClient = useQueryClient();
	const passkeys = $derived(query.data ?? []);
	let supported = $state(false);
	let busy = $state(false);
	let error = $state('');

	const date = (value: string) => new Date(value).toLocaleDateString(getLocale());

	onMount(() => (supported = passkeySupported()));

	const setPasskeys = (list: Passkey[]) => queryClient.setQueryData(PASSKEYS_KEY, list);

	async function add() {
		busy = true;
		error = '';
		try {
			setPasskeys([...passkeys, await addPasskey()]);
		} catch (err) {
			if (!(err instanceof PasskeyCancelled)) error = (err as Error).message;
		} finally {
			busy = false;
		}
	}

	async function remove(passkey: Passkey) {
		busy = true;
		error = '';
		try {
			await deletePasskey(passkey.id);
			setPasskeys(passkeys.filter((p) => p.id !== passkey.id));
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>{m['passkey.title']({})}</CardTitle>
		<CardDescription>{m['passkey.description']({})}</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4">
		{#if error || query.error}
			<div class="rounded-lg bg-destructive/10 p-3 text-sm text-destructive" role="alert">
				{error || query.error?.message}
			</div>
		{/if}
		{#if passkeys.length === 0}
			<p class="text-sm text-muted-foreground">{m['passkey.empty']({})}</p>
		{:else}
			<ul class="divide-y rounded-md border">
				{#each passkeys as passkey (passkey.id)}
					<li class="flex items-center gap-3 px-3 py-2">
						<KeyRound class="size-4 shrink-0 text-muted-foreground" />
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium">{passkey.name}</p>
							<p class="text-xs text-muted-foreground">
								{passkey.last_used_at
									? m['passkey.last_used']({ date: date(passkey.last_used_at) })
									: m['passkey.added_on']({ date: date(passkey.created_at) })}
							</p>
						</div>
						<Button
							variant="ghost"
							size="icon"
							disabled={busy}
							aria-label={m['passkey.remove']({ name: passkey.name })}
							onclick={() => remove(passkey)}
						>
							<Trash2 class="size-4" />
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if supported}
			<Button variant="outline" disabled={busy} onclick={add}>
				<KeyRound class="size-4" />
				{busy ? m['passkey.adding']({}) : m['passkey.add']({})}
			</Button>
		{:else}
			<p class="text-sm text-muted-foreground">{m['passkey.unsupported']({})}</p>
		{/if}
	</CardContent>
</Card>
