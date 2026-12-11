<script lang="ts">
	import InstallGuide from '#lib/components/app/install-guide.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import SectionHeader from './section-header.svelte';
</script>

<SectionHeader title={m['install.title']({})} description={m['install.description']({})} />

<div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
	<InstallGuide />
</div>
