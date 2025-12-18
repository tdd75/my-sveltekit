<script lang="ts">
	import { cn } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		value?: string;
		length?: number;
		disabled?: boolean;
		invalid?: boolean;
		autofocus?: boolean;
		oncomplete?: (code: string) => void;
	}

	let {
		value = $bindable(''),
		length = 6,
		disabled = false,
		invalid = false,
		autofocus = false,
		oncomplete
	}: Props = $props();

	let inputs: HTMLInputElement[] = $state([]);
	const digits = $derived(Array.from({ length }, (_, i) => value[i] ?? ''));

	function setDigits(next: string[], focusAt: number) {
		value = next.join('').slice(0, length);
		inputs[Math.min(focusAt, length - 1)]?.focus();
		if (value.length === length && /^\d+$/.test(value)) oncomplete?.(value);
	}

	// Writes digits starting at `index`, so typing and pasting share one path.
	function fill(index: number, text: string) {
		const incoming = text.replace(/\D/g, '');
		if (!incoming) return;
		const next = [...digits];
		const start = incoming.length >= length ? 0 : index;
		for (let i = 0; i < incoming.length && start + i < length; i++) next[start + i] = incoming[i];
		// Keep the code contiguous so a gap never hides a digit.
		const firstGap = next.indexOf('');
		const packed = firstGap === -1 ? next : next.slice(0, firstGap);
		setDigits(packed, Math.min(start + incoming.length, length - 1));
	}

	function handleInput(index: number, event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const text = target.value;
		target.value = digits[index];
		// SMS/keychain autofill drops the whole code into one box; typing adds one digit.
		const typed = text.replace(/\D/g, '');
		fill(index, typed.length >= length ? typed : typed.slice(-1));
	}

	function handleKeydown(index: number, event: KeyboardEvent) {
		if (event.key === 'Backspace') {
			event.preventDefault();
			const next = [...digits];
			const at = next[index] ? index : Math.max(index - 1, 0);
			next.splice(at, 1);
			setDigits(next, at);
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			inputs[Math.max(index - 1, 0)]?.focus();
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			inputs[Math.min(index + 1, value.length, length - 1)]?.focus();
		}
	}

	function handlePaste(index: number, event: ClipboardEvent) {
		event.preventDefault();
		fill(index, event.clipboardData?.getData('text') ?? '');
	}

	// A click always lands on the next empty box, like a single field.
	function handleFocus(index: number) {
		const target = Math.min(value.length, length - 1);
		if (index > target) inputs[target]?.focus();
		else inputs[index]?.select();
	}

	$effect(() => {
		if (autofocus && !disabled) inputs[Math.min(value.length, length - 1)]?.focus();
	});
</script>

<div
	class="flex justify-between gap-2"
	role="group"
	aria-label={m['forgot_password.otp_label']({})}
>
	{#each digits as digit, index (index)}
		<input
			bind:this={inputs[index]}
			value={digit}
			type="text"
			inputmode="numeric"
			autocomplete={index === 0 ? 'one-time-code' : 'off'}
			maxlength={length}
			aria-label={m['forgot_password.otp_digit']({ n: index + 1 })}
			aria-invalid={invalid}
			{disabled}
			oninput={(e) => handleInput(index, e)}
			onkeydown={(e) => handleKeydown(index, e)}
			onpaste={(e) => handlePaste(index, e)}
			onfocus={() => handleFocus(index)}
			class={cn(
				'size-12 rounded-md border bg-background text-center font-mono text-xl font-semibold shadow-xs transition-[color,box-shadow] outline-none sm:size-14 sm:text-2xl',
				'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
				invalid && 'border-destructive ring-destructive/20'
			)}
		/>
	{/each}
</div>
