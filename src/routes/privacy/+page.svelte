<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import * as m from '#lib/paraglide/messages.js';

	const sections = [
		[m['privacy.collect_title'], m['privacy.collect_body']],
		[m['privacy.use_title'], m['privacy.use_body']],
		[m['privacy.google_title'], m['privacy.google_body']],
		[m['privacy.delete_title'], m['privacy.delete_body']]
	];
</script>

<PageTitle parts={[m['privacy.title']({})]} />

<div class="container mx-auto max-w-3xl space-y-6 px-4 py-12">
	<h1 class="text-3xl font-bold">{m['privacy.title']({})}</h1>
	<p class="text-muted-foreground">{m['privacy.intro']({})}</p>
	{#each sections as [title, body], i (i)}
		<section class="space-y-2">
			<h2 class="text-xl font-semibold">{title({})}</h2>
			<p class="text-muted-foreground">{body({})}</p>
		</section>
	{/each}
</div>
