<script lang="ts">
	import { TurnstileCheck } from '#lib/components/app/turnstile/index.js';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { useHydrated } from '#lib/hooks/use-hydrated.svelte.js';
	import { LegalConsent } from '#lib/components/app/legal/index.js';
	import { VerifyEmailCode } from '#lib/components/app/verify-email-code/index.js';
	import { KeyRound } from '@lucide/svelte';
	import { PasskeyCancelled, passkeySupported, signInWithPasskey } from '#lib/services/passkey.js';
	import { goto, replaceState } from '$app/navigation';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { PasswordInput } from '#lib/components/app/password-input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.js';
	import { HttpError, authService, type LoginRequest } from '#lib/services/auth.js';
	import { setSignupDraft } from '#lib/stores/signup-draft.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import GoogleButton from '#lib/components/app/google-button.svelte';

	const hydrated = useHydrated();

	let email = '';
	let password = '';
	let remember = true;
	let loading = false;
	// Set by the Google sign-in redirect.
	const googleError = page.url.searchParams.get('error');
	let error =
		googleError === 'google_unavailable'
			? m['auth.google_unavailable']({})
			: googleError === 'google_failed'
				? m['auth.google_failed']({})
				: '';
	let notRegistered = false;
	// Set when the account still needs its emailed code.
	let pendingEmail = '';

	// Show the error once; a reload should not bring it back.
	onMount(() => {
		if (!googleError) return;
		const url = new URL(page.url.href);
		url.searchParams.delete('error');
		replaceState(url, page.state);
	});

	function registerNow() {
		setSignupDraft({ email, password });
		goto('/auth/register');
	}

	async function passkeySignIn() {
		error = '';
		notRegistered = false;
		loading = true;
		try {
			await signInWithPasskey();
			authStore.setAuthenticated(true);
			await goto('/user/files', { invalidateAll: true });
		} catch (err) {
			if (!(err instanceof PasskeyCancelled)) error = (err as Error).message;
		} finally {
			loading = false;
		}
	}

	async function handleSubmit() {
		error = '';
		notRegistered = false;
		loading = true;

		try {
			const data: LoginRequest = { email, password, remember };
			await authService.login(data);
			// Tokens are now in httpOnly cookies
			authStore.setAuthenticated(true);
			await goto('/user/files', { invalidateAll: true });
		} catch (err) {
			error = err instanceof Error ? err.message : 'Login failed';
			notRegistered = err instanceof HttpError && err.status === 404;
			if (err instanceof HttpError && err.status === 403) pendingEmail = email.trim();
		} finally {
			loading = false;
		}
	}
</script>

<PageTitle parts={[m['login.title']({})]} />

<div class="flex flex-1 items-center justify-center px-4 py-12">
	{#if pendingEmail}
		<VerifyEmailCode email={pendingEmail} />
	{:else}
		<Card class="w-full max-w-md">
			<CardHeader class="space-y-1">
				<CardTitle class="text-2xl font-bold">{m['login.title']({})}</CardTitle>
				<CardDescription>{m['login.description']({})}</CardDescription>
			</CardHeader>
			<form
				method="post"
				onsubmit={(event) => {
					event.preventDefault();
					handleSubmit();
				}}
			>
				<CardContent class="space-y-4 px-6 pb-4">
					{#if error}
						<div
							class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-red-50 p-4 text-sm text-red-800"
						>
							<span>{error}</span>
							{#if notRegistered}
								<button
									type="button"
									class="font-medium whitespace-nowrap underline-offset-2 hover:underline"
									onclick={registerNow}
								>
									{m['login.register_now']({})}
								</button>
							{/if}
						</div>
					{/if}
					<div class="space-y-2">
						<Label for="email">{m['login.email_label']({})}</Label>
						<Input
							id="email"
							type="email"
							name="username"
							autocomplete="username"
							bind:value={email}
							required
							disabled={loading}
						/>
					</div>
					<div class="space-y-2">
						<Label for="password">{m['login.password_label']({})}</Label>
						<PasswordInput
							id="password"
							name="password"
							autocomplete="current-password"
							bind:value={password}
							required
							disabled={loading}
						/>
					</div>
					<div class="flex items-center justify-between gap-2">
						<label class="flex items-center gap-2 text-sm">
							<input
								type="checkbox"
								name="remember"
								class="size-4 accent-primary"
								bind:checked={remember}
								disabled={loading}
							/>
							{m['login.remember_me']({})}
						</label>
						<a
							data-sveltekit-reload
							href="/auth/forgot-password"
							class="text-sm text-primary hover:underline"
						>
							{m['login.forgot_password']({})}
						</a>
					</div>
				</CardContent>
				<CardFooter class="flex flex-col space-y-4 px-6 pb-6">
					<TurnstileCheck action="login" />
					<LegalConsent />
					<Button type="submit" class="w-full" disabled={loading || !hydrated.current}>
						{loading ? m['login.button_loading']({}) : m['login.button_login']({})}
					</Button>
					<p class="text-center text-sm text-muted-foreground">
						{m['login.no_account']({})}
						<a
							data-sveltekit-reload
							href="/auth/register"
							class="font-medium text-primary hover:underline"
						>
							{m['login.register_link']({})}
						</a>
					</p>
					<GoogleButton />
					{#if hydrated.current && passkeySupported()}
						<Button
							type="button"
							variant="outline"
							class="w-full"
							disabled={loading}
							onclick={passkeySignIn}
						>
							<KeyRound class="size-4" />
							{m['passkey.sign_in']({})}
						</Button>
					{/if}
				</CardFooter>
			</form>
		</Card>
	{/if}
</div>
