<script lang="ts">
	import { onMount } from 'svelte';
	import { PUBLIC_RECAPTCHA_SITE_KEY } from '$app/env/public';
	import { preloadRecaptcha } from '#lib/services/recaptcha.js';
	import * as m from '#lib/paraglide/messages.js';

	const enabled = !!PUBLIC_RECAPTCHA_SITE_KEY;

	onMount(preloadRecaptcha);
</script>

<!-- Google requires this text when its floating badge is hidden. -->
{#if enabled}
	<p class="text-center text-xs text-muted-foreground">
		{m['recaptcha.before']({})}<a
			href="https://policies.google.com/privacy"
			target="_blank"
			rel="noopener noreferrer"
			class="underline hover:text-foreground"
		>
			{m['recaptcha.privacy']({})}
		</a>{m['recaptcha.between']({})}<a
			href="https://policies.google.com/terms"
			target="_blank"
			rel="noopener noreferrer"
			class="underline hover:text-foreground"
		>
			{m['recaptcha.terms']({})}
		</a>{m['recaptcha.after']({})}
	</p>
{/if}
