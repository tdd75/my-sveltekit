<script lang="ts">
	import { untrack } from 'svelte';
	import { ChevronDown } from '@lucide/svelte';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		countries,
		countryForDial,
		joinPhone,
		splitPhone,
		type CountryCode
	} from '#lib/phone.js';
	import { cn } from '#lib/utils.js';

	let {
		value = $bindable(''),
		id,
		disabled = false,
		placeholder = '',
		class: className = ''
	}: {
		value?: string;
		id?: string;
		disabled?: boolean;
		placeholder?: string;
		class?: string;
	} = $props();

	const locale = getLocale();
	const list = countries(locale);
	const fallback: CountryCode = locale === 'vi' ? 'VN' : 'US';
	const initial = splitPhone(
		untrack(() => value),
		fallback
	);

	let country = $state<CountryCode>(initial.country);
	let dial = $state(initial.dial);
	let national = $state(initial.national);
	const selected = $derived(list.find((item) => item.code === country));
	const box =
		'flex h-9 items-center rounded-md border border-input bg-transparent shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50';

	// Pick up values set from outside, e.g. a profile that loads later.
	$effect(() => {
		const next = value;
		untrack(() => {
			if (next !== joinPhone(dial, national))
				({ country, dial, national } = splitPhone(next, country));
		});
	});

	function sync() {
		value = joinPhone(dial, national);
	}

	function onCountry(event: Event & { currentTarget: HTMLSelectElement }) {
		country = event.currentTarget.value as CountryCode;
		dial = selected?.dialCode ?? dial;
		sync();
	}

	function onDial(event: Event & { currentTarget: HTMLInputElement }) {
		const digits = event.currentTarget.value.replace(/\D/g, '').slice(0, 4);
		dial = `+${digits}`;
		event.currentTarget.value = dial;
		country = countryForDial(dial, country) ?? country;
		sync();
	}

	function onNational(event: Event & { currentTarget: HTMLInputElement }) {
		national = event.currentTarget.value;
		sync();
	}
</script>

<div class={cn('flex w-full gap-2', disabled && 'pointer-events-none opacity-50', className)}>
	<div class={cn(box, 'shrink-0')}>
		<label
			class="relative flex h-full cursor-pointer items-center gap-1 rounded-l-md pr-1 pl-2.5 hover:bg-accent"
			title={selected?.name}
		>
			<span class="text-lg leading-none" aria-hidden="true">{selected?.flag}</span>
			<ChevronDown class="size-3.5 text-muted-foreground" />
			<select
				class="absolute inset-0 cursor-pointer opacity-0"
				aria-label={selected?.name}
				value={country}
				onchange={onCountry}
				{disabled}
			>
				{#each list as item (item.code)}
					<option value={item.code}>{item.flag} {item.name} {item.dialCode}</option>
				{/each}
			</select>
		</label>
		<input
			type="tel"
			inputmode="tel"
			autocomplete="tel-country-code"
			aria-label={selected ? `${selected.name} ${selected.dialCode}` : undefined}
			class="h-full w-14 bg-transparent pr-2 pl-1 text-base outline-none md:text-sm"
			{disabled}
			value={dial}
			oninput={onDial}
		/>
	</div>
	<div class={cn(box, 'min-w-0 flex-1')}>
		<input
			{id}
			type="tel"
			inputmode="tel"
			autocomplete="tel-national"
			class="h-full w-full min-w-0 bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground md:text-sm"
			{placeholder}
			{disabled}
			value={national}
			oninput={onNational}
		/>
	</div>
</div>
