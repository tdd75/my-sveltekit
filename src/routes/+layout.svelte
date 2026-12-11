<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import InstallBanner from '#lib/components/app/install-banner.svelte';
	import { install } from '#lib/stores/install.svelte.js';
	import { page } from '$app/state';
	import { QueryClient, QueryClientProvider } from '@tanstack/svelte-query';
	import { locales, localizeHref } from '#lib/paraglide/runtime.js';
	import Navigation from '#lib/components/app/navigation.svelte';
	import UpdateBanner from '#lib/components/app/update-banner.svelte';
	import PasskeyPrompt from '#lib/components/app/passkey-prompt.svelte';
	import { SettingsDialog } from '#lib/components/app/settings-dialog/index.js';
	import { SiteFooter } from '#lib/components/app/legal/index.js';
	import { MediaPlayer } from '#lib/components/app/media-player/index.js';
	import SessionEndedBanner from '#lib/components/app/session-ended-banner.svelte';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { USER_PROFILE_KEY } from '#lib/hooks/use-user-profile.svelte.js';
	import type { UserProfile } from '#lib/services/auth.js';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';

	let { children, data } = $props();

	const queryClient = new QueryClient({
		defaultOptions: {
			queries: {
				retry: 1,
				refetchOnWindowFocus: false
			}
		}
	});

	// set synchronously so SSR renders the signed-in UI; SSR is sync, so no cross-request leak
	authStore.setAuthenticated(untrack(() => data.isAuthenticated));
	seedUserProfile(untrack(() => data.user));

	$effect(() => {
		authStore.setAuthenticated(data.isAuthenticated);
		seedUserProfile(data.user);
	});

	onMount(() => install.init());

	// The public landing page brings its own header.
	const appChrome = $derived(page.route.id !== '/' && !page.route.id?.startsWith('/admin'));

	function seedUserProfile(user: UserProfile | null) {
		if (user) {
			queryClient.setQueryData(USER_PROFILE_KEY, user);
		}
	}
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

<QueryClientProvider client={queryClient}>
	<div class="flex min-h-screen flex-col">
		{#if appChrome}
			<Navigation />
		{/if}

		<main class="flex flex-1 flex-col">
			{@render children()}
		</main>

		{#if !page.route.id?.startsWith('/admin')}
			<SiteFooter />
		{/if}
		{#if authStore.isAuthenticated}
			<MediaPlayer />
		{/if}
	</div>
	<UpdateBanner />
	<SessionEndedBanner />
	<PasskeyPrompt />
	{#if authStore.isAuthenticated}
		<InstallBanner />
	{/if}
	{#if authStore.isAuthenticated}
		<SettingsDialog />
	{/if}
</QueryClientProvider>

<div style="display:none">
	{#each locales as locale (locale)}
		<a data-sveltekit-reload href={localizeHref(page.url.pathname, { locale })}>
			{locale}
		</a>
	{/each}
</div>
