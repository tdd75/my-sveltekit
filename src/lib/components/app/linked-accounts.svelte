<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.js';
	import GoogleLogo from '#lib/components/app/google-logo.svelte';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { API_BASE_URL } from '#lib/services/api-url.js';
	import * as m from '#lib/paraglide/messages.js';

	const profile = useUserProfile();
</script>

{#snippet status(on: boolean, label: string)}
	<span
		class="rounded-full px-2 py-0.5 text-xs font-medium {on
			? 'bg-green-500/10 text-green-700 dark:text-green-400'
			: 'bg-muted text-muted-foreground'}"
	>
		{label}
	</span>
{/snippet}

<Card>
	<CardHeader>
		<CardTitle>{m['linked.title']({})}</CardTitle>
		<CardDescription>{m['linked.description']({})}</CardDescription>
	</CardHeader>
	<CardContent>
		{#if profile.data}
			{@const user = profile.data}
			<ul class="divide-y rounded-md border">
				<li class="flex items-center gap-3 px-3 py-3">
					<GoogleLogo class="size-5 shrink-0" />
					<div class="min-w-0 flex-1">
						<p class="text-sm font-medium">{m['linked.google']({})}</p>
						{#if !user.google_linked}
							<p class="truncate text-xs text-muted-foreground">
								{m['linked.google_hint']({ email: user.email })}
							</p>
						{/if}
					</div>
					{@render status(
						!!user.google_linked,
						user.google_linked ? m['linked.google_linked']({}) : m['linked.google_not_linked']({})
					)}
					{#if !user.google_linked}
						<Button
							variant="ghost"
							size="sm"
							href="{API_BASE_URL}/api/v1/auth/google/"
							data-sveltekit-reload
						>
							{m['linked.link']({})}
						</Button>
					{/if}
				</li>
			</ul>
		{/if}
	</CardContent>
</Card>
