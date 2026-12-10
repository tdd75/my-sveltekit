<script lang="ts">
	import { page } from '$app/state';
	import MediaGroup from '#lib/components/app/media-group.svelte';
</script>

<MediaGroup kind="album" id={Number(page.params.id)} />
