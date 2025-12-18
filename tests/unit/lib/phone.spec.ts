import { describe, expect, it } from 'vitest';
import { countries, countryForDial, isValidPhone, joinPhone, splitPhone } from '#lib/phone.js';

describe('phone', () => {
	it('joins the dial code and local number into E.164', () => {
		expect(joinPhone('+84', '0912 345 678')).toBe('+84912345678');
		expect(joinPhone('+39', '06 1234 5678')).toBe('+390612345678');
		expect(joinPhone('+84', '')).toBe('');
	});

	it('picks the country for a typed dial code', () => {
		expect(countryForDial('+84', 'US')).toBe('VN');
		expect(countryForDial('+44', 'VN')).toBe('GB');
		expect(countryForDial('+1', 'CA')).toBe('CA');
		expect(countryForDial('+', 'VN')).toBeUndefined();
	});

	it('splits a stored number back into its parts', () => {
		expect(splitPhone('+84912345678', 'US')).toEqual({
			country: 'VN',
			dial: '+84',
			national: '912345678'
		});
		expect(splitPhone('', 'VN')).toEqual({ country: 'VN', dial: '+84', national: '' });
	});

	it('validates numbers and lists countries with dial codes', () => {
		expect(isValidPhone('+84912345678')).toBe(true);
		expect(isValidPhone('+8412')).toBe(false);
		expect(countries('vi').find((item) => item.code === 'VN')).toMatchObject({
			dialCode: '+84',
			flag: '🇻🇳'
		});
	});
});
