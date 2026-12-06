<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';

	type Message = () => string;

	let {
		title,
		intro,
		sections
	}: { title: Message; intro: Message; sections: [Message, Message][] } = $props();
</script>

<PageTitle parts={[title()]} />

<div class="app-container space-y-6 py-12 *:max-w-3xl">
	<h1 class="text-3xl font-bold">{title()}</h1>
	<p class="text-muted-foreground">{intro()}</p>
	{#each sections as [heading, body], i (i)}
		<section class="space-y-2">
			<h2 class="text-xl font-semibold">{heading()}</h2>
			<p class="text-muted-foreground">{body()}</p>
		</section>
	{/each}
</div>
