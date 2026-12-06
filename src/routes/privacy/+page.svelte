<script lang="ts">
	import { LegalPage } from '#lib/components/app/legal/index.js';
	import * as m from '#lib/paraglide/messages.js';
</script>

<LegalPage
	title={() => m['privacy.title']({})}
	intro={() => m['privacy.intro']({})}
	sections={[
		[() => m['privacy.collect_title']({}), () => m['privacy.collect_body']({})],
		[() => m['privacy.use_title']({}), () => m['privacy.use_body']({})],
		[() => m['privacy.google_title']({}), () => m['privacy.google_body']({})],
		[() => m['privacy.delete_title']({}), () => m['privacy.delete_body']({})]
	]}
/>
