<script lang="ts">
	import SectionTabs from './section-tabs.svelte';
	import * as m from '#lib/paraglide/messages.js';
</script>

<SectionTabs
	label={m['media.music']({})}
	tabs={[
		{ href: '/user/music', label: m['media.songs']({}) },
		{ href: '/user/music/playlists', label: m['media.playlists']({}) }
	]}
/>
