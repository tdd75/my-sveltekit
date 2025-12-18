<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { BadgeCheck } from '@lucide/svelte';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.js';
	import { AvatarUploader } from '#lib/components/app/avatar-uploader/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { PhoneInput } from '#lib/components/app/phone-input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { authService, type UserProfile } from '#lib/services/auth.js';
	import {
		useUserProfile,
		useInvalidateUserProfile,
		useSetUserProfile
	} from '#lib/hooks/use-user-profile.svelte.js';
	import { createMutation } from '@tanstack/svelte-query';
	import * as m from '#lib/paraglide/messages.js';

	let profile: UserProfile | null = $state(null);
	let loading = $state(true);
	let error = $state('');
	let successMessage = $state('');

	const userProfileQuery = useUserProfile();
	const invalidateProfile = useInvalidateUserProfile();
	const setUserProfile = useSetUserProfile();

	function handleAvatarChange(updated: UserProfile) {
		profile = updated;
		setUserProfile(updated);
	}

	const updateProfileMutation = createMutation(() => ({
		mutationFn: (updates: Record<string, string | undefined>) => authService.updateProfile(updates),
		onSuccess: (updatedProfile: UserProfile) => {
			profile = updatedProfile;
			invalidateProfile();
			originalFirstName = firstName;
			originalLastName = lastName;
			originalPhone = phone;
			successMessage = m['profile.success_message']({});
			setTimeout(() => {
				successMessage = '';
			}, 3000);
		},
		onError: (err: Error) => {
			error = err instanceof Error ? err.message : 'Failed to update profile';
		}
	}));

	const saving = $derived(updateProfileMutation.isPending);

	// Form fields
	let firstName = $state('');
	let lastName = $state('');
	let phone = $state('');

	// Original values for comparison
	let originalFirstName = $state('');
	let originalLastName = $state('');
	let originalPhone = $state('');

	// Check if there are any changes
	let hasChanges = $derived(
		firstName !== originalFirstName || lastName !== originalLastName || phone !== originalPhone
	);

	onMount(async () => {
		// Wait for query to load
		if (userProfileQuery.data) {
			profile = userProfileQuery.data;
			initializeFormFields();
			loading = false;
		}
	});

	$effect(() => {
		if (userProfileQuery.data && !profile) {
			profile = userProfileQuery.data;
			initializeFormFields();
		}
		if (userProfileQuery.isError) {
			error = 'Failed to load profile';
		}
		loading = userProfileQuery.isLoading;
	});

	function initializeFormFields() {
		if (!profile) return;
		firstName = profile.first_name || '';
		lastName = profile.last_name || '';
		phone = profile.phone || '';
		// Store original values
		originalFirstName = firstName;
		originalLastName = lastName;
		originalPhone = phone;
	}

	async function handleSave() {
		if (!hasChanges) return;

		error = '';
		successMessage = '';

		// Only send changed fields
		const updates: Record<string, string | undefined> = {};
		if (firstName !== originalFirstName) updates.first_name = firstName;
		if (lastName !== originalLastName) updates.last_name = lastName;
		if (phone !== originalPhone) updates.phone = phone;

		updateProfileMutation.mutate(updates);
	}

	let sending = $state(false);
	let sentTo = $state('');
	let sendError = $state('');
	let cooldown = $state(0);
	let cooldownTimer: ReturnType<typeof setInterval> | undefined;

	async function sendVerification() {
		if (!profile) return;
		sending = true;
		sendError = '';
		try {
			await authService.sendVerificationEmail();
			sentTo = profile.email;
			cooldown = 60;
			clearInterval(cooldownTimer);
			cooldownTimer = setInterval(() => {
				cooldown -= 1;
				if (cooldown <= 0) clearInterval(cooldownTimer);
			}, 1000);
		} catch (err) {
			sendError = err instanceof Error ? err.message : String(err);
		} finally {
			sending = false;
		}
	}

	// Picks up a verification done from the email in another tab.
	function onVisible() {
		if (document.visibilityState !== 'visible' || !profile || profile.email_verified) return;
		authService
			.getUserProfile()
			.then((fresh) => {
				if (!fresh.email_verified) return;
				profile = fresh;
				setUserProfile(fresh);
			})
			.catch(() => {});
	}

	onDestroy(() => clearInterval(cooldownTimer));
</script>

<svelte:document onvisibilitychange={onVisible} />

<div class="container mx-auto max-w-4xl px-4 py-12">
	<div class="mb-8 flex items-center justify-between">
		<div>
			<h1 class="text-3xl font-bold">{m['profile.title']({})}</h1>
			<p class="mt-2 text-muted-foreground">{m['profile.description']({})}</p>
		</div>
		<div class="flex gap-2">
			<Button onclick={handleSave} disabled={saving || !hasChanges}>
				{saving ? m['profile.saving_button']({}) : m['profile.save_button']({})}
			</Button>
		</div>
	</div>

	{#if loading}
		<Card>
			<CardContent class="flex items-center justify-center py-12">
				<div class="flex items-center space-x-2">
					<div
						class="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent"
					></div>
					<span class="text-muted-foreground">Loading...</span>
				</div>
			</CardContent>
		</Card>
	{:else if error}
		<Card>
			<CardContent class="py-12">
				<div class="rounded-lg bg-red-50 p-4 text-sm text-red-800">
					{error}
				</div>
			</CardContent>
		</Card>
	{:else if profile}
		{#if successMessage}
			<div class="mb-6 rounded-lg bg-green-50 p-4 text-sm text-green-800">
				{successMessage}
			</div>
		{/if}

		{#if error}
			<div class="mb-6 rounded-lg bg-red-50 p-4 text-sm text-red-800">
				{error}
			</div>
		{/if}

		<div class="space-y-6">
			{#if profile}
				<Card>
					<CardHeader>
						<CardTitle>{m['profile.avatar.title']({})}</CardTitle>
						<CardDescription>{m['profile.avatar.description']({})}</CardDescription>
					</CardHeader>
					<CardContent>
						<AvatarUploader {profile} onchange={handleAvatarChange} />
					</CardContent>
				</Card>
			{/if}

			<!-- Personal Information -->
			<Card>
				<CardHeader>
					<CardTitle>{m['profile.personal_info']({})}</CardTitle>
				</CardHeader>
				<CardContent class="space-y-4">
					<div class="grid gap-4 md:grid-cols-2">
						<div class="space-y-2">
							<Label for="email">{m['profile.email_label']({})}</Label>
							<div class="relative">
								<Input id="email" value={profile.email} disabled class="bg-muted/50 pr-28" />
								<div class="absolute inset-y-0 right-1.5 flex items-center">
									{#if profile.email_verified}
										<span class="flex items-center gap-1 px-1.5 text-xs font-medium text-green-600">
											<BadgeCheck class="size-4" />
											{m['verify.badge']({})}
										</span>
									{:else}
										<Button
											size="sm"
											variant="outline"
											class="h-7 px-2.5 text-xs"
											disabled={sending || cooldown > 0}
											onclick={sendVerification}
										>
											{cooldown > 0 ? `${cooldown}s` : m['verify.send']({})}
										</Button>
									{/if}
								</div>
							</div>
							{#if !profile.email_verified && (sentTo || sendError)}
								<p class="text-xs {sendError ? 'text-destructive' : 'text-muted-foreground'}">
									{sendError || m['verify.sent']({ email: sentTo })}
								</p>
							{/if}
						</div>
						<div class="space-y-2">
							<Label for="phone">{m['profile.phone_label']({})}</Label>
							<PhoneInput id="phone" bind:value={phone} disabled={saving} />
						</div>
					</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div class="space-y-2">
							<Label for="firstName">{m['profile.first_name_label']({})}</Label>
							<Input id="firstName" type="text" bind:value={firstName} disabled={saving} />
						</div>
						<div class="space-y-2">
							<Label for="lastName">{m['profile.last_name_label']({})}</Label>
							<Input id="lastName" type="text" bind:value={lastName} disabled={saving} />
						</div>
					</div>
				</CardContent>
			</Card>
		</div>
	{/if}
</div>
