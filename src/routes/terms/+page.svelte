<script lang="ts">
	import { LegalPage } from '#lib/components/app/legal/index.js';
	import * as m from '#lib/paraglide/messages.js';
</script>

<LegalPage
	title={() => m['terms.title']({})}
	intro={() => m['terms.intro']({})}
	sections={[
		[() => m['terms.account_title']({}), () => m['terms.account_body']({})],
		[() => m['terms.content_title']({}), () => m['terms.content_body']({})],
		[() => m['terms.service_title']({}), () => m['terms.service_body']({})],
		[() => m['terms.changes_title']({}), () => m['terms.changes_body']({})]
	]}
/>
