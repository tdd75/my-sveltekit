<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { CircleCheck, CircleX, LoaderCircle } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card, CardContent } from '#lib/components/ui/card/index.js';
	import { useInvalidateUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { authService } from '#lib/services/auth.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	const invalidateProfile = useInvalidateUserProfile();
	let status = $state<'checking' | 'success' | 'failed'>('checking');
	let error = $state('');

	onMount(async () => {
		try {
			const params = page.url.searchParams;
			const { signed_in } = await authService.verifyEmailCode({
				email: params.get('email') ?? '',
				code: params.get('code') ?? ''
			});
			if (signed_in) {
				authStore.setAuthenticated(true);
				await goto('/user/files', { invalidateAll: true });
				return;
			}
			status = 'success';
			invalidateProfile();
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
			status = 'failed';
		}
	});
</script>

<PageTitle parts={[m['verify.title']({})]} />

<div class="flex flex-1 items-center justify-center px-4 py-12">
	<Card class="w-full max-w-md">
		<CardContent class="flex flex-col items-center gap-4 py-6 text-center">
			{#if status === 'checking'}
				<LoaderCircle class="size-12 animate-spin text-muted-foreground" />
				<p class="text-muted-foreground">{m['verify.checking']({})}</p>
			{:else if status === 'success'}
				<CircleCheck class="size-12 text-green-600" />
				<h1 class="text-xl font-semibold">{m['verify.verified']({})}</h1>
				<p class="text-muted-foreground">{m['verify.success']({})}</p>
				<Button href={authStore.isAuthenticated ? '/user/files' : '/auth/login'}>
					{authStore.isAuthenticated ? m['verify.go_files']({}) : m['nav.login']({})}
				</Button>
			{:else}
				<CircleX class="size-12 text-destructive" />
				<h1 class="text-xl font-semibold">{m['verify.failed']({})}</h1>
				<p class="text-muted-foreground">{error}</p>
				<Button variant="outline" href={authStore.isAuthenticated ? '/user/files' : '/'}>
					{authStore.isAuthenticated ? m['verify.go_files']({}) : m['verify.go_home']({})}
				</Button>
			{/if}
		</CardContent>
	</Card>
</div>
