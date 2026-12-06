<script lang="ts">
	import { LegalPage } from '#lib/components/app/legal/index.js';
	import * as m from '#lib/paraglide/messages.js';
</script>

<LegalPage
	title={() => m['cookies.title']({})}
	intro={() => m['cookies.intro']({})}
	sections={[
		[() => m['cookies.session_title']({}), () => m['cookies.session_body']({})],
		[() => m['cookies.preference_title']({}), () => m['cookies.preference_body']({})],
		[() => m['cookies.third_party_title']({}), () => m['cookies.third_party_body']({})]
	]}
/>
