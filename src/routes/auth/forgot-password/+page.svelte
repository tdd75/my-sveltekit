<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { useHydrated } from '#lib/hooks/use-hydrated.svelte.js';
	import { RecaptchaNotice } from '#lib/components/app/recaptcha-notice/index.js';
	import { goto } from '$app/navigation';
	import { onDestroy } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { PasswordInput } from '#lib/components/app/password-input/index.js';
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

	const hydrated = useHydrated();

	const RESEND_SECONDS = 60;

	type Step = 'email' | 'otp' | 'password' | 'done';

	let step = $state<Step>('email');
	let email = $state('');
	let otp = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let loading = $state(false);
	let error = $state('');
	let notice = $state('');
	let resendIn = $state(0);
	let timer: ReturnType<typeof setInterval> | undefined;

	const passwordsMatch = $derived(newPassword === confirmPassword);
	const canSave = $derived(newPassword.length >= 8 && passwordsMatch && !loading);

	const titles: Record<Step, () => string> = {
		email: () => m['forgot_password.title']({}),
		otp: () => m['forgot_password.otp_title']({}),
		password: () => m['forgot_password.password_title']({}),
		done: () => m['forgot_password.done_title']({})
	};

	function message(err: unknown) {
		return err instanceof Error ? err.message : m['forgot_password.error_generic']({});
	}

	function startCooldown() {
		resendIn = RESEND_SECONDS;
		clearInterval(timer);
		timer = setInterval(() => {
			resendIn -= 1;
			if (resendIn <= 0) clearInterval(timer);
		}, 1000);
	}
	onDestroy(() => clearInterval(timer));

	async function sendCode() {
		error = '';
		notice = '';
		loading = true;
		try {
			await authService.forgotPassword({ email: email.trim() });
			otp = '';
			step = 'otp';
			startCooldown();
		} catch (err) {
			error = message(err);
		} finally {
			loading = false;
		}
	}

	async function resend() {
		await sendCode();
		if (!error) notice = m['forgot_password.resent']({});
	}

	async function verifyCode() {
		if (otp.length !== 6 || loading) return;
		error = '';
		notice = '';
		loading = true;
		try {
			await authService.verifyResetOtp({ email: email.trim(), otp });
			step = 'password';
		} catch (err) {
			error = message(err);
			otp = '';
		} finally {
			loading = false;
		}
	}

	async function savePassword() {
		error = '';
		if (!passwordsMatch) {
			error = m['forgot_password.password_mismatch']({});
			return;
		}
		loading = true;
		try {
			await authService.resetPassword({ email: email.trim(), otp, new_password: newPassword });
			step = 'done';
			await signIn();
		} catch (err) {
			error = message(err);
		} finally {
			loading = false;
		}
	}

	// Uses the password just set, so the user lands in the app without retyping it.
	async function signIn() {
		try {
			await authService.login({ email: email.trim(), password: newPassword });
			authStore.setAuthenticated(true);
			await goto('/', { invalidateAll: true });
		} catch {
			await goto('/auth/login', { invalidateAll: true });
		}
	}

	function changeEmail() {
		step = 'email';
		otp = '';
		error = '';
		notice = '';
	}
</script>

<PageTitle parts={[m['forgot_password.title']({})]} />

<div class="flex min-h-screen items-center justify-center px-4 py-12">
	<Card class="w-full max-w-md">
		<CardHeader class="space-y-1">
			<CardTitle class="text-2xl font-bold">{titles[step]()}</CardTitle>
			<CardDescription>
				{#if step === 'email'}
					{m['forgot_password.description']({})}
				{:else if step === 'otp'}
					{m['forgot_password.otp_description']({ email: email.trim() })}
				{:else if step === 'password'}
					{m['forgot_password.password_description']({ email: email.trim() })}
				{:else}
					{m['forgot_password.done_message']({})}
				{/if}
			</CardDescription>
		</CardHeader>

		{#if step !== 'done'}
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

				{#if step === 'email'}
					<form
						method="post"
						id="email-form"
						class="space-y-2"
						onsubmit={(e) => {
							e.preventDefault();
							sendCode();
						}}
					>
						<Label for="email">{m['forgot_password.email_label']({})}</Label>
						<Input
							id="email"
							type="email"
							name="username"
							autocomplete="username"
							placeholder={m['forgot_password.email_placeholder']({})}
							bind:value={email}
							required
							disabled={loading}
						/>
					</form>
				{:else if step === 'otp'}
					<OtpInput
						bind:value={otp}
						disabled={loading}
						invalid={!!error}
						autofocus
						oncomplete={verifyCode}
					/>
					<div class="flex items-center justify-between text-sm">
						<button
							type="button"
							class="text-muted-foreground hover:text-foreground"
							onclick={changeEmail}
						>
							{m['forgot_password.change_email']({})}
						</button>
						{#if resendIn > 0}
							<span class="text-muted-foreground">
								{m['forgot_password.resend_in']({ seconds: resendIn })}
							</span>
						{:else}
							<button
								type="button"
								class="font-medium text-primary hover:underline disabled:opacity-50"
								disabled={loading}
								onclick={resend}
							>
								{m['forgot_password.resend']({})}
							</button>
						{/if}
					</div>
				{:else}
					<form
						method="post"
						id="password-form"
						class="space-y-4"
						onsubmit={(e) => {
							e.preventDefault();
							savePassword();
						}}
					>
						<input
							type="email"
							name="username"
							autocomplete="username"
							value={email.trim()}
							readonly
							hidden
						/>
						<div class="space-y-2">
							<Label for="new-password">{m['forgot_password.new_password_label']({})}</Label>
							<PasswordInput
								id="new-password"
								autocomplete="new-password"
								bind:value={newPassword}
								required
								minlength={8}
								disabled={loading}
							/>
							<p class="text-xs text-muted-foreground">{m['forgot_password.password_hint']({})}</p>
						</div>
						<div class="space-y-2">
							<Label for="confirm-password">
								{m['forgot_password.confirm_password_label']({})}
							</Label>
							<PasswordInput
								id="confirm-password"
								autocomplete="new-password"
								bind:value={confirmPassword}
								required
								disabled={loading}
								aria-invalid={confirmPassword.length > 0 && !passwordsMatch}
							/>
							{#if confirmPassword.length > 0 && !passwordsMatch}
								<p class="text-xs text-destructive">
									{m['forgot_password.password_mismatch']({})}
								</p>
							{/if}
						</div>
					</form>
				{/if}
			</CardContent>

			<CardFooter class="flex flex-col space-y-4 px-6 pb-6">
				{#if step === 'email'}
					<Button
						type="submit"
						form="email-form"
						class="w-full"
						disabled={loading || !hydrated.current}
					>
						{loading
							? m['forgot_password.button_loading']({})
							: m['forgot_password.button_send']({})}
					</Button>
				{:else if step === 'otp'}
					<Button class="w-full" disabled={loading || otp.length !== 6} onclick={verifyCode}>
						{loading ? m['forgot_password.verifying']({}) : m['forgot_password.verify_button']({})}
					</Button>
				{:else}
					<Button
						type="submit"
						form="password-form"
						class="w-full"
						disabled={!canSave || !hydrated.current}
					>
						{loading ? m['forgot_password.saving']({}) : m['forgot_password.save_button']({})}
					</Button>
				{/if}
				<a
					data-sveltekit-reload
					href="/auth/login"
					class="text-center text-sm font-medium text-primary hover:underline"
				>
					{m['forgot_password.back_to_login']({})}
				</a>
				{#if step === 'email'}
					<RecaptchaNotice />
				{/if}
			</CardFooter>
		{/if}
	</Card>
</div>
