<script lang="ts">
	import * as m from '#lib/paraglide/messages.js';
</script>

<p class="text-xs text-muted-foreground">
	{m['legal.consent_before']({})}<a href="/terms" class="underline hover:text-foreground">
		{m['legal.consent_terms']({})}
	</a>{m['legal.consent_comma']({})}<a href="/privacy" class="underline hover:text-foreground">
		{m['legal.consent_privacy']({})}
	</a>{m['legal.consent_and']({})}<a href="/cookies" class="underline hover:text-foreground">
		{m['legal.consent_cookies']({})}
	</a>{m['legal.consent_after']({})}
</p>
