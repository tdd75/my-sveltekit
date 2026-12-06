<script lang="ts">
	import { onMount } from 'svelte';
	import { BadgeCheck, LockKeyhole } from '@lucide/svelte';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.js';
	import { AvatarUploader } from '#lib/components/app/avatar-uploader/index.js';
	import { PasskeyList } from '#lib/components/app/passkey-list/index.js';
	import LinkedAccounts from '#lib/components/app/linked-accounts.svelte';
	import ChangePasswordCard from '#lib/components/app/change-password-card.svelte';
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
	import { Dialog } from 'bits-ui';
	import { X } from '@lucide/svelte';

	/** Inside the profile dialog: a fixed header with a close button and a scrolling body. */
	let { inDialog = false }: { inDialog?: boolean } = $props();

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
			displayNameInput = originalDisplayName = updatedProfile.display_name ?? '';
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
	let displayNameInput = $state('');
	let firstName = $state('');
	let lastName = $state('');
	let phone = $state('');

	// Original values for comparison
	let originalDisplayName = $state('');
	let originalFirstName = $state('');
	let originalLastName = $state('');
	let originalPhone = $state('');

	// Check if there are any changes
	let hasChanges = $derived(
		displayNameInput !== originalDisplayName ||
			firstName !== originalFirstName ||
			lastName !== originalLastName ||
			phone !== originalPhone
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
		displayNameInput = profile.display_name || '';
		firstName = profile.first_name || '';
		lastName = profile.last_name || '';
		phone = profile.phone || '';
		// Store original values
		originalDisplayName = displayNameInput;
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
		if (displayNameInput !== originalDisplayName) updates.display_name = displayNameInput;
		if (firstName !== originalFirstName) updates.first_name = firstName;
		if (lastName !== originalLastName) updates.last_name = lastName;
		if (phone !== originalPhone) updates.phone = phone;

		updateProfileMutation.mutate(updates);
	}
</script>

<div
	class={inDialog
		? 'flex items-center justify-between gap-4 border-b px-4 py-3 sm:px-6 sm:py-4'
		: 'mb-8 flex items-center justify-between gap-4'}
>
	<div class="min-w-0">
		{#if inDialog}
			<Dialog.Title class="text-xl font-bold sm:text-2xl">{m['profile.title']({})}</Dialog.Title>
			<Dialog.Description class="mt-1 hidden text-sm text-muted-foreground sm:block">
				{m['profile.description']({})}
			</Dialog.Description>
		{:else}
			<h1 class="text-3xl font-bold">{m['profile.title']({})}</h1>
			<p class="mt-2 text-muted-foreground">{m['profile.description']({})}</p>
		{/if}
	</div>
	<div class="flex shrink-0 items-center gap-2">
		<Button onclick={handleSave} disabled={saving || !hasChanges}>
			{saving ? m['profile.saving_button']({}) : m['profile.save_button']({})}
		</Button>
		{#if inDialog}
			<Dialog.Close
				class="flex size-9 items-center justify-center rounded-md hover:bg-accent"
				aria-label={m['files.close']({})}
			>
				<X class="size-5" />
			</Dialog.Close>
		{/if}
	</div>
</div>

<div class={inDialog ? 'min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6' : ''}>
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
		{#if profile.has_password === false}
			<div
				class="mb-6 flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center"
				role="status"
			>
				<LockKeyhole class="hidden size-5 shrink-0 text-amber-600 sm:block dark:text-amber-400" />
				<p class="flex-1 text-sm">{m['profile.no_password']({})}</p>
				<Button size="sm" href="#password">{m['profile.set_password']({})}</Button>
			</div>
		{/if}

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
					<div class="space-y-2">
						<Label for="displayName">{m['profile.display_name_label']({})}</Label>
						<Input
							id="displayName"
							type="text"
							bind:value={displayNameInput}
							placeholder={profile.email.split('@')[0]}
							disabled={saving}
						/>
					</div>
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
									{/if}
								</div>
							</div>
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

			<ChangePasswordCard />

			<LinkedAccounts />

			<PasskeyList />
		</div>
	{/if}
</div>
