<script lang="ts">
	import { API_BASE_URL } from '#lib/services/api-url.js';
	import * as m from '#lib/paraglide/messages.js';
	import GoogleLogo from '#lib/components/app/google-logo.svelte';
</script>

<div class="flex w-full items-center gap-3 text-xs text-muted-foreground uppercase">
	<span class="h-px flex-1 bg-border"></span>
	{m['auth.or']({})}
	<span class="h-px flex-1 bg-border"></span>
</div>
<a
	data-sveltekit-reload
	href="{API_BASE_URL}/api/v1/auth/google/"
	class="flex h-10 w-full items-center justify-center gap-3 rounded-md border bg-background text-sm font-medium transition-colors hover:bg-accent"
>
	<GoogleLogo />
	{m['auth.continue_google']({})}
</a>
