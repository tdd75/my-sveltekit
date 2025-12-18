<script lang="ts">
	import type { UserProfile } from '#lib/services/auth.js';
	import { cn } from '#lib/utils.js';

	let { profile, class: className = '' }: { profile: UserProfile | null; class?: string } =
		$props();

	// Falls back to initials when the image URL cannot be loaded.
	let failedSrc = $state<string | null>(null);
	const src = $derived(profile?.avatar && profile.avatar !== failedSrc ? profile.avatar : null);

	const initials = $derived.by(() => {
		if (!profile) return 'U';
		const first = profile.first_name?.[0] ?? '';
		const last = profile.last_name?.[0] ?? '';
		return (first + last || profile.email[0]).toUpperCase();
	});
</script>

<span
	class={cn(
		'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary font-medium text-primary-foreground select-none',
		className
	)}
>
	{#if src}
		<img
			{src}
			alt=""
			referrerpolicy="no-referrer"
			class="h-full w-full object-cover"
			onerror={() => (failedSrc = src)}
		/>
	{:else}
		{initials}
	{/if}
</span>
