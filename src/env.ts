import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_RECAPTCHA_SITE_KEY: {
		public: true,
		schema: (value) => value ?? '',
		description: 'reCAPTCHA v3 site key; empty turns reCAPTCHA off'
	}
});
