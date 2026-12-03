<script lang="ts">
	import { cn } from '#lib/utils.js';

	let { locale, class: className = '' }: { locale: string; class?: string } = $props();
	const id = $props.id();
</script>

<svg
	class={cn('h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-black/10', className)}
	viewBox={locale === 'vi' ? '0 0 30 20' : '0 0 60 30'}
	preserveAspectRatio="xMidYMid slice"
	aria-hidden="true"
>
	{#if locale === 'vi'}
		<rect width="30" height="20" fill="#da251d" />
		<polygon
			fill="#ffff00"
			points="15,4 16.35,8.15 20.71,8.15 17.18,10.71 18.53,14.85 15,12.29 11.47,14.85 12.82,10.71 9.29,8.15 13.65,8.15"
		/>
	{:else}
		<clipPath id="{id}-t"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z" /></clipPath>
		<rect width="60" height="30" fill="#012169" />
		<path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6" />
		<path d="M0,0L60,30M60,0L0,30" clip-path="url(#{id}-t)" stroke="#c8102e" stroke-width="4" />
		<path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10" />
		<path d="M30,0v30M0,15h60" stroke="#c8102e" stroke-width="6" />
	{/if}
</svg>
