<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { ProfileContent, SecurityContent } from '#lib/components/app/settings-dialog/index.js';
	import * as m from '#lib/paraglide/messages.js';
</script>

<PageTitle parts={[m['profile.title']({})]} />

<div class="app-container py-12 *:max-w-4xl">
	<ProfileContent />
	<div class="mt-6"><SecurityContent /></div>
</div>
