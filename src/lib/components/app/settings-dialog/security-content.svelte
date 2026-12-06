<script lang="ts">
	import { PasskeyList } from '#lib/components/app/passkey-list/index.js';
	import LinkedAccounts from '#lib/components/app/linked-accounts.svelte';
	import ChangePasswordCard from '#lib/components/app/change-password-card.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import SectionHeader from './section-header.svelte';

	let { inDialog = false }: { inDialog?: boolean } = $props();
</script>

{#if inDialog}
	<SectionHeader
		title={m['settings.security']({})}
		description={m['settings.security_description']({})}
	/>
{/if}

<div
	class={inDialog
		? 'min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6'
		: 'space-y-6'}
>
	<ChangePasswordCard />
	<LinkedAccounts />
	<PasskeyList />
</div>
