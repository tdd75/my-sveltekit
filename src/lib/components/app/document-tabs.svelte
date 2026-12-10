<script lang="ts">
	import SectionTabs from './section-tabs.svelte';
	import * as m from '#lib/paraglide/messages.js';
</script>

<SectionTabs
	label={m['media.documents']({})}
	tabs={[
		{ href: '/user/documents', label: m['media.all_documents']({}) },
		{ href: '/user/documents/shelves', label: m['media.shelves']({}) }
	]}
/>
