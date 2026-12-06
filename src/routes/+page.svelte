<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { APP_NAME } from '#lib/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import { openSettings } from '#lib/components/app/settings-dialog/index.js';

	const isAuthenticated = $derived(authStore.isAuthenticated);
</script>

<PageTitle />

<div class="app-container py-16 *:max-w-2xl">
	<h1 class="text-3xl font-semibold">{APP_NAME}</h1>
	<p class="mt-3 text-muted-foreground">{m['home.description']({})}</p>

	<ul class="mt-6 list-disc space-y-1 pl-5 text-sm">
		<li>{m['home.point_files']({})}</li>
		<li>{m['home.point_share']({})}</li>
		<li>{m['home.point_sign_in']({})}</li>
	</ul>

	<div class="mt-8 flex gap-3">
		{#if isAuthenticated}
			<Button href="/user/files">{m['home.open_files']({})}</Button>
			<Button variant="outline" onclick={() => openSettings('profile')}>
				{m['home.open_profile']({})}
			</Button>
		{:else}
			<Button href="/auth/register">{m['home.get_started']({})}</Button>
			<Button variant="outline" href="/auth/login">{m['home.login']({})}</Button>
		{/if}
	</div>

	<p class="mt-16 text-sm text-muted-foreground">
		<a href="/privacy" class="hover:underline">{m['home.privacy']({})}</a>
	</p>
</div>
