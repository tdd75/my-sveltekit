<script lang="ts">
	import { page } from '$app/state';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import DocumentReader from '#lib/components/app/reader/document-reader.svelte';
	import * as m from '#lib/paraglide/messages.js';
</script>

<PageTitle parts={[m['media.documents']({})]} />

{#key page.params.id}
	<DocumentReader id={Number(page.params.id)} />
{/key}
