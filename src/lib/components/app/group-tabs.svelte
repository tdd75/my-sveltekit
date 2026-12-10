<script lang="ts">
	import SectionTabs from './section-tabs.svelte';
	import { GROUPS, type GroupKind } from '#lib/media-groups.js';

	let { kind }: { kind: GroupKind } = $props();

	const group = $derived(GROUPS[kind]);
</script>

<SectionTabs
	label={group.section()}
	tabs={[
		{ href: group.allHref, label: group.all() },
		{ href: group.listHref, label: group.groups() }
	]}
/>
