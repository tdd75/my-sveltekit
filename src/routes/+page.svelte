<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import { APP_NAME } from '#lib/index.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import InstallGuide from '#lib/components/app/install-guide.svelte';
	import LanguageSwitcher from '#lib/components/app/language-switcher.svelte';
	import {
		BookOpen,
		Clapperboard,
		CloudDownload,
		FolderOpen,
		Image,
		KeyRound,
		Music,
		Share2,
		Smartphone
	} from '@lucide/svelte';

	const features = [
		{ icon: FolderOpen, title: m['home.files_title'], body: m['home.files_body'] },
		{ icon: Share2, title: m['home.share_title'], body: m['home.share_body'] },
		{ icon: Music, title: m['home.music_title'], body: m['home.music_body'] },
		{ icon: Clapperboard, title: m['home.video_title'], body: m['home.video_body'] },
		{ icon: Image, title: m['home.photos_title'], body: m['home.photos_body'] },
		{ icon: BookOpen, title: m['home.books_title'], body: m['home.books_body'] },
		{ icon: CloudDownload, title: m['home.drive_title'], body: m['home.drive_body'] },
		{ icon: KeyRound, title: m['home.security_title'], body: m['home.security_body'] },
		{ icon: Smartphone, title: m['home.everywhere_title'], body: m['home.everywhere_body'] }
	];
	const faq = [
		[m['home.faq_install_q'], m['home.faq_install_a']],
		[m['home.faq_types_q'], m['home.faq_types_a']],
		[m['home.faq_share_q'], m['home.faq_share_a']],
		[m['home.faq_drive_q'], m['home.faq_drive_a']]
	];

	const url = $derived(`${page.url.origin}/`);
	const image = $derived(`${page.url.origin}/icon-512.png`);
	// Tells search engines what the app is and answers the questions below in results.
	const structured = $derived(
		JSON.stringify([
			{
				'@context': 'https://schema.org',
				'@type': 'WebApplication',
				name: APP_NAME,
				url,
				image,
				description: m['home.meta_description']({}),
				applicationCategory: 'MultimediaApplication',
				operatingSystem: 'Web, iOS, Android, Windows, macOS, Linux',
				inLanguage: getLocale(),
				featureList: features.map((feature) => feature.title({}))
			},
			{
				'@context': 'https://schema.org',
				'@type': 'FAQPage',
				mainEntity: faq.map(([question, answer]) => ({
					'@type': 'Question',
					name: question({}),
					acceptedAnswer: { '@type': 'Answer', text: answer({}) }
				}))
			}
		]).replace(/</g, '\\u003c')
	);
	// Split so the tag doesn't close this block.
	const jsonLd = $derived(`<script type="application/ld+json">${structured}</` + 'script>');
</script>

<svelte:head>
	<title>{m['home.meta_title']({})}</title>
	<meta name="description" content={m['home.meta_description']({})} />
	<link rel="canonical" href={url} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={APP_NAME} />
	<meta property="og:title" content={m['home.meta_title']({})} />
	<meta property="og:description" content={m['home.meta_description']({})} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content={image} />
	<meta property="og:locale" content={getLocale() === 'vi' ? 'vi_VN' : 'en_US'} />
	<meta name="twitter:card" content="summary" />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html jsonLd}
</svelte:head>

{#snippet header()}
	<header class="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
		<div class="app-container flex h-16 items-center gap-6">
			<a href="/" class="flex items-center gap-2 font-semibold" aria-label={APP_NAME}>
				<img src="/svelte-logo.svg" alt="" class="size-8" />
				<span class="max-sm:hidden">{APP_NAME}</span>
			</a>
			<nav class="flex items-center gap-5 text-sm text-muted-foreground max-md:hidden">
				<a href="#features" class="hover:text-foreground">{m['home.nav_features']({})}</a>
				<a href="#install" class="hover:text-foreground">{m['home.nav_install']({})}</a>
				<a href="#faq" class="hover:text-foreground">{m['home.nav_faq']({})}</a>
			</nav>
			<div class="ml-auto flex items-center gap-2">
				<LanguageSwitcher />
				{#if authStore.isAuthenticated}
					<Button size="sm" class="rounded-full" href="/user/files">
						{m['home.open_app']({})}
					</Button>
				{:else}
					<Button size="sm" variant="ghost" class="rounded-full max-sm:hidden" href="/auth/login">
						{m['home.sign_in']({})}
					</Button>
					<Button size="sm" class="rounded-full" href="/auth/register">
						{m['home.get_started']({})}
					</Button>
				{/if}
			</div>
		</div>
	</header>
{/snippet}

{#snippet actions()}
	<div class="flex flex-wrap items-center justify-center gap-3">
		{#if authStore.isAuthenticated}
			<Button size="lg" class="rounded-full px-6" href="/user/files">
				{m['home.open_app']({})}
			</Button>
		{:else}
			<Button size="lg" class="rounded-full px-6" href="/auth/register">
				{m['home.get_started']({})}
			</Button>
			<Button size="lg" variant="outline" class="rounded-full px-6" href="/auth/login">
				{m['home.sign_in']({})}
			</Button>
		{/if}
	</div>
{/snippet}

{@render header()}

<section class="relative overflow-hidden">
	<div
		class="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[32rem] bg-[radial-gradient(ellipse_at_center,rgb(255_62_0/0.16),transparent_65%)]"
		aria-hidden="true"
	></div>
	<div class="app-container flex flex-col items-center py-20 text-center sm:py-28">
		<span
			class="mb-6 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground"
		>
			{m['home.badge']({})}
		</span>
		<h1 class="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
			{m['home.title']({})}
		</h1>
		<p class="mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
			{m['home.subtitle']({})}
		</p>
		<div class="mt-10">{@render actions()}</div>
	</div>
</section>

<section class="app-container scroll-mt-16 py-16" aria-labelledby="features">
	<div class="mx-auto max-w-2xl text-center">
		<h2 id="features" class="scroll-mt-24 text-3xl font-semibold tracking-tight">
			{m['home.features_title']({})}
		</h2>
		<p class="mt-3 text-muted-foreground">{m['home.features_subtitle']({})}</p>
	</div>
	<ul class="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each features as feature (feature.title)}
			{@const Icon = feature.icon}
			<li class="rounded-xl border bg-card p-6">
				<span
					class="mb-4 flex size-10 items-center justify-center rounded-lg bg-[rgb(255_62_0/0.12)] text-[#ff3e00]"
				>
					<Icon class="size-5" />
				</span>
				<h3 class="font-semibold">{feature.title({})}</h3>
				<p class="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body({})}</p>
			</li>
		{/each}
	</ul>
</section>

<section class="app-container scroll-mt-16 py-16" aria-labelledby="install-title" id="install">
	<div class="mx-auto max-w-2xl text-center">
		<h2 id="install-title" class="text-3xl font-semibold tracking-tight">
			{m['home.install_title']({})}
		</h2>
		<p class="mt-3 text-muted-foreground">{m['home.install_body']({})}</p>
	</div>
	<div class="mt-10">
		<InstallGuide markDevice={false} />
	</div>
</section>

<section class="app-container scroll-mt-16 py-16" aria-labelledby="faq">
	<h2 id="faq" class="scroll-mt-24 text-center text-3xl font-semibold tracking-tight">
		{m['home.faq_title']({})}
	</h2>
	<div class="mx-auto mt-10 max-w-3xl divide-y rounded-xl border bg-card">
		{#each faq as [question, answer] (question)}
			<details class="group px-6 py-4">
				<summary
					class="flex cursor-pointer list-none items-center justify-between gap-4 font-medium"
				>
					{question({})}
					<span class="text-muted-foreground transition-transform group-open:rotate-45">+</span>
				</summary>
				<p class="mt-3 text-sm leading-relaxed text-muted-foreground">{answer({})}</p>
			</details>
		{/each}
	</div>
</section>

<section class="app-container py-20 text-center">
	<h2 class="text-3xl font-semibold tracking-tight">{m['home.cta_title']({})}</h2>
	<p class="mt-3 text-muted-foreground">{m['home.cta_body']({})}</p>
	<div class="mt-8">{@render actions()}</div>
</section>
