import {
	getCountries,
	getCountryCallingCode,
	parsePhoneNumberFromString,
	type CountryCode
} from 'libphonenumber-js';
// Lists the main country first for each shared dial code.
import metadata from 'libphonenumber-js/min/metadata';

export type { CountryCode };

export interface Country {
	code: CountryCode;
	name: string;
	dialCode: string;
	flag: string;
}

function flagOf(code: string) {
	return String.fromCodePoint(...[...code].map((char) => 0x1f1a5 + char.charCodeAt(0)));
}

/** Every country with its localized name, sorted by name. */
export function countries(locale: string): Country[] {
	const names = new Intl.DisplayNames([locale], { type: 'region' });
	return getCountries()
		.map((code) => ({
			code,
			name: names.of(code) ?? code,
			dialCode: `+${getCountryCallingCode(code)}`,
			flag: flagOf(code)
		}))
		.sort((a, b) => a.name.localeCompare(b.name, locale));
}

/** Country for a typed dial code like `+84`, preferring `current` when it shares the code. */
export function countryForDial(dial: string, current: CountryCode): CountryCode | undefined {
	const code = dial.replace(/\D/g, '');
	if (!code) return undefined;
	if (getCountryCallingCode(current) === code) return current;
	return metadata.country_calling_codes[code]?.[0] as CountryCode | undefined;
}

/** Builds E.164 from a dial code and the local number; a leading trunk `0` is dropped except in Italy. */
export function joinPhone(dial: string, national: string): string {
	const code = dial.replace(/\D/g, '');
	let digits = national.replace(/\D/g, '');
	if (code !== '39') digits = digits.replace(/^0+/, '');
	return code && digits ? `+${code}${digits}` : '';
}

/** Splits E.164 into country, dial code and local number. */
export function splitPhone(
	value: string | null | undefined,
	fallback: CountryCode
): { country: CountryCode; dial: string; national: string } {
	const parsed = value ? parsePhoneNumberFromString(value) : undefined;
	const country = parsed?.country ?? fallback;
	return {
		country,
		dial: `+${parsed?.countryCallingCode ?? getCountryCallingCode(country)}`,
		national: parsed?.nationalNumber ?? value?.replace(/^\+/, '') ?? ''
	};
}

export function isValidPhone(value: string): boolean {
	return !value || (parsePhoneNumberFromString(value)?.isValid() ?? false);
}
