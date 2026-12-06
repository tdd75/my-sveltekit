<script lang="ts">
	import { Dialog } from 'bits-ui';
	import ProfileContent from './profile-content.svelte';
	import { profileDialog } from './profile-dialog.svelte.js';
</script>

<Dialog.Root bind:open={profileDialog.open}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none sm:max-h-[calc(100dvh-4rem)]"
		>
			<ProfileContent inDialog />
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
