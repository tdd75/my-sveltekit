<script lang="ts">
	import { TurnstileCheck } from '#lib/components/app/turnstile/index.js';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { useHydrated } from '#lib/hooks/use-hydrated.svelte.js';
	import { LegalConsent } from '#lib/components/app/legal/index.js';
	import { VerifyEmailCode } from '#lib/components/app/verify-email-code/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { PasswordInput } from '#lib/components/app/password-input/index.js';
	import { PhoneInput } from '#lib/components/app/phone-input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.js';
	import { authService, type RegisterRequest } from '#lib/services/auth.js';
	import { takeSignupDraft } from '#lib/stores/signup-draft.js';
	import * as m from '#lib/paraglide/messages.js';
	import GoogleButton from '#lib/components/app/google-button.svelte';

	const hydrated = useHydrated();

	const draft = takeSignupDraft();
	let email = draft?.email ?? '';
	let password = draft?.password ?? '';
	let confirmPassword = draft?.password ?? '';
	let firstName = '';
	let lastName = '';
	let phone = '';
	let loading = false;
	let error = '';
	let sentTo = '';

	async function handleSubmit() {
		error = '';

		// Validate passwords match
		if (password !== confirmPassword) {
			error = m['register.error_password_mismatch']({});
			return;
		}

		loading = true;

		try {
			const data: RegisterRequest = {
				email,
				password,
				first_name: firstName || undefined,
				last_name: lastName || undefined,
				phone: phone || undefined
			};
			await authService.register(data);
			// No session yet: the emailed code or link confirms the address and signs in.
			sentTo = email.trim();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Registration failed';
		} finally {
			loading = false;
		}
	}
</script>

<PageTitle parts={[m['register.title']({})]} />

<div class="flex flex-1 items-center justify-center px-4 py-12">
	{#if sentTo}
		<VerifyEmailCode email={sentTo} />
	{:else}
		<Card class="w-full max-w-md">
			<CardHeader class="space-y-1">
				<CardTitle class="text-2xl font-bold">{m['register.title']({})}</CardTitle>
				<CardDescription>{m['register.description']({})}</CardDescription>
			</CardHeader>
			<form method="post" on:submit|preventDefault={handleSubmit}>
				<CardContent class="space-y-4 px-6 pb-4">
					{#if error}
						<div class="rounded-lg bg-red-50 p-4 text-sm text-red-800">
							{error}
						</div>
					{/if}
					<div class="space-y-2">
						<Label for="email">{m['register.email_label']({})}</Label>
						<Input
							id="email"
							type="email"
							name="username"
							autocomplete="username"
							placeholder={m['register.email_placeholder']({})}
							bind:value={email}
							required
							disabled={loading}
						/>
					</div>
					<div class="grid grid-cols-2 gap-4">
						<div class="space-y-2">
							<Label for="firstName">{m['register.first_name_label']({})}</Label>
							<Input
								id="firstName"
								type="text"
								placeholder={m['register.first_name_placeholder']({})}
								bind:value={firstName}
								disabled={loading}
							/>
						</div>
						<div class="space-y-2">
							<Label for="lastName">{m['register.last_name_label']({})}</Label>
							<Input
								id="lastName"
								type="text"
								placeholder={m['register.last_name_placeholder']({})}
								bind:value={lastName}
								disabled={loading}
							/>
						</div>
					</div>
					<div class="space-y-2">
						<Label for="phone">{m['register.phone_label']({})}</Label>
						<PhoneInput id="phone" bind:value={phone} disabled={loading} />
					</div>
					<div class="space-y-2">
						<Label for="password">{m['register.password_label']({})}</Label>
						<PasswordInput
							id="password"
							name="new-password"
							autocomplete="new-password"
							bind:value={password}
							required
							disabled={loading}
						/>
						<p class="text-xs text-muted-foreground">{m['register.password_hint']({})}</p>
					</div>
					<div class="space-y-2">
						<Label for="confirmPassword">{m['register.confirm_password_label']({})}</Label>
						<PasswordInput
							id="confirmPassword"
							autocomplete="new-password"
							bind:value={confirmPassword}
							required
							disabled={loading}
						/>
					</div>
				</CardContent>
				<CardFooter class="flex flex-col space-y-4 px-6 pb-6">
					<TurnstileCheck action="register" />
					<LegalConsent />
					<Button type="submit" class="w-full" disabled={loading || !hydrated.current}>
						{loading ? m['register.button_loading']({}) : m['register.button_register']({})}
					</Button>
					<p class="text-center text-sm text-muted-foreground">
						{m['register.have_account']({})}
						<a
							data-sveltekit-reload
							href="/auth/login"
							class="font-medium text-primary hover:underline"
						>
							{m['register.login_link']({})}
						</a>
					</p>
					<GoogleButton />
				</CardFooter>
			</form>
		</Card>
	{/if}
</div>
