<script lang="ts">
	import { goto } from '$app/navigation';
	import { onDestroy, onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { OtpInput } from '#lib/components/app/otp-input/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.js';
	import { authService } from '#lib/services/auth.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		email: string;
	}

	let { email }: Props = $props();

	const RESEND_SECONDS = 60;

	let code = $state('');
	let loading = $state(false);
	let error = $state('');
	let notice = $state('');
	let resendIn = $state(0);
	let timer: ReturnType<typeof setInterval> | undefined;

	function message(err: unknown) {
		return err instanceof Error ? err.message : m['verify_code.error_generic']({});
	}

	function startCooldown() {
		resendIn = RESEND_SECONDS;
		clearInterval(timer);
		timer = setInterval(() => {
			resendIn -= 1;
			if (resendIn <= 0) clearInterval(timer);
		}, 1000);
	}
	// A code was just emailed, so resending starts on cooldown.
	onMount(startCooldown);
	onDestroy(() => clearInterval(timer));

	async function confirm() {
		if (code.length !== 6 || loading) return;
		error = '';
		notice = '';
		loading = true;
		try {
			await authService.verifyEmailCode({ email, code });
			authStore.setAuthenticated(true);
			await goto('/user/files', { invalidateAll: true });
		} catch (err) {
			error = message(err);
			code = '';
		} finally {
			loading = false;
		}
	}

	async function resend() {
		error = '';
		notice = '';
		loading = true;
		try {
			await authService.resendVerification(email);
			code = '';
			notice = m['verify_code.resent']({});
			startCooldown();
		} catch (err) {
			error = message(err);
		} finally {
			loading = false;
		}
	}
</script>

<Card class="w-full max-w-md">
	<CardHeader class="space-y-1">
		<CardTitle class="text-2xl font-bold">{m['verify_code.title']({})}</CardTitle>
		<CardDescription>{m['verify_code.description']({ email })}</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4 px-6 pb-4">
		{#if error}
			<div class="rounded-lg bg-destructive/10 p-3 text-sm text-destructive" role="alert">
				{error}
			</div>
		{:else if notice}
			<div class="rounded-lg bg-muted p-3 text-sm text-muted-foreground" role="status">
				{notice}
			</div>
		{/if}
		<OtpInput
			bind:value={code}
			disabled={loading}
			invalid={!!error}
			autofocus
			oncomplete={confirm}
		/>
		<div class="flex justify-end text-sm">
			{#if resendIn > 0}
				<span class="text-muted-foreground">
					{m['verify_code.resend_in']({ seconds: resendIn })}
				</span>
			{:else}
				<button
					type="button"
					class="font-medium text-primary hover:underline disabled:opacity-50"
					disabled={loading}
					onclick={resend}
				>
					{m['verify_code.resend']({})}
				</button>
			{/if}
		</div>
	</CardContent>
	<CardFooter class="flex flex-col space-y-4 px-6 pb-6">
		<Button class="w-full" disabled={loading || code.length !== 6} onclick={confirm}>
			{loading ? m['verify_code.verifying']({}) : m['verify_code.verify_button']({})}
		</Button>
		<a
			data-sveltekit-reload
			href="/auth/login"
			class="text-center text-sm font-medium text-primary hover:underline"
		>
			{m['verify_code.back_to_login']({})}
		</a>
	</CardFooter>
</Card>
