<script lang="ts">
	import { Camera, LoaderCircle } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { UserAvatar } from '#lib/components/app/user-avatar/index.js';
	import { authService, type UserProfile } from '#lib/services/auth.js';
	import { uploadService } from '#lib/services/upload.js';
	import * as m from '#lib/paraglide/messages.js';

	const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
	const MAX_BYTES = 5 * 1024 * 1024;

	let { profile, onchange }: { profile: UserProfile; onchange: (profile: UserProfile) => void } =
		$props();

	let input = $state<HTMLInputElement | null>(null);
	let busy = $state(false);
	let errorMessage = $state('');
	let successMessage = $state('');

	async function run(action: () => Promise<UserProfile>, success: string) {
		busy = true;
		errorMessage = '';
		successMessage = '';
		try {
			onchange(await action());
			successMessage = success;
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : String(err);
		} finally {
			busy = false;
		}
	}

	function handleFileChange(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const file = target.files?.[0];
		target.value = '';
		if (!file) return;

		successMessage = '';
		if (!ACCEPTED_TYPES.includes(file.type)) {
			errorMessage = m['profile.avatar.error_invalid_type']({});
			return;
		}
		if (file.size > MAX_BYTES) {
			errorMessage = m['profile.avatar.error_too_large']({});
			return;
		}

		run(async () => {
			const uploadId = await uploadService.uploadFile(file, 'avatar');
			return authService.updateProfile({ avatar_upload_id: uploadId });
		}, m['profile.avatar.updated']({}));
	}

	function handleRemove() {
		run(
			() => authService.updateProfile({ avatar_upload_id: null }),
			m['profile.avatar.removed']({})
		);
	}
</script>

<div class="flex flex-col items-center gap-6 sm:flex-row">
	<button
		type="button"
		class="group relative rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
		onclick={() => input?.click()}
		disabled={busy}
		aria-label={m['profile.avatar.change']({})}
	>
		<UserAvatar {profile} class="h-24 w-24 text-3xl" />
		<span
			class="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white transition-opacity {busy
				? 'opacity-100'
				: 'opacity-0 group-hover:opacity-100'}"
		>
			{#if busy}
				<LoaderCircle class="h-6 w-6 animate-spin" />
			{:else}
				<Camera class="h-6 w-6" />
			{/if}
		</span>
	</button>

	<div class="space-y-2 text-center sm:text-left">
		<div class="flex flex-wrap justify-center gap-2 sm:justify-start">
			<Button variant="outline" size="sm" onclick={() => input?.click()} disabled={busy}>
				{busy ? m['profile.avatar.uploading']({}) : m['profile.avatar.change']({})}
			</Button>
			{#if profile.avatar}
				<Button variant="ghost" size="sm" onclick={handleRemove} disabled={busy}>
					{m['profile.avatar.remove']({})}
				</Button>
			{/if}
		</div>
		<p class="text-xs text-muted-foreground">{m['profile.avatar.hint']({})}</p>
		{#if errorMessage}
			<p class="text-sm text-red-600" role="alert">{errorMessage}</p>
		{:else if successMessage}
			<p class="text-sm text-green-600" role="status">{successMessage}</p>
		{/if}
	</div>

	<input
		bind:this={input}
		type="file"
		accept={ACCEPTED_TYPES.join(',')}
		class="sr-only"
		tabindex="-1"
		aria-label={m['profile.avatar.change']({})}
		onchange={handleFileChange}
	/>
</div>
