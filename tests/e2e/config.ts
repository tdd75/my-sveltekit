import { loadEnv } from 'vite';

const env = loadEnv('test', process.cwd(), 'E2E_');
export const frontendURL = (process.env.E2E_FE_URL ?? env.E2E_FE_URL ?? '')
	.trim()
	.replace(/\/+$/, '');
export const apiURL = (process.env.E2E_BE_URL ?? env.E2E_BE_URL ?? '').trim().replace(/\/+$/, '');
// Mailpit the backend sends to (http://localhost:8025); accounts are confirmed through it.
export const mailURL = (process.env.E2E_MAIL_URL ?? env.E2E_MAIL_URL ?? '')
	.trim()
	.replace(/\/+$/, '');
export const e2eEnabled = Boolean(frontendURL && apiURL && mailURL);
