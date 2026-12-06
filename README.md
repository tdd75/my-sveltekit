# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

This app uses SvelteKit 3 and Svelte 5. SvelteKit configuration, including the Node adapter,
preprocessors, and supported file extensions, lives in the `sveltekit(...)` plugin in
`vite.config.ts`. Shared code uses `#lib` subpath imports, declared in `package.json`.

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project in the current directory
npx sv create

# create a new project in my-app
npx sv create my-app
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

> To deploy your app, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.

### Docker

The `Dockerfile` builds the Node adapter output and serves it on port `3000`. The production bundle calls the API on its own origin (`/api`, `/ws`), so the same image works behind any reverse proxy that routes those paths to the backend. Set `VITE_API_URL` at build time only when the backend lives on a different origin. In development, Vite proxies `/api`, `/ws`, and `/docs` to `INTERNAL_API_URL` (default `http://localhost:8000`), so the dev server also works behind a tunnel.

Deploy it on its own with `docker-compose.prod.yml`. It joins the external Docker network `web` and is reachable there as `frontend:3000`, so a reverse proxy on the same network can serve it next to the API:

```sh
docker network create web 2>/dev/null || true
ORIGIN=https://example.com docker compose -f docker-compose.prod.yml up -d --build
```

`ORIGIN` must be the public URL; you can also put it in a `.env` file next to the compose file. `PUBLIC_TURNSTILE_SITE_KEY` (declared in `src/env.ts`, read at runtime) turns on Cloudflare Turnstile for login, register and forgot password; it stays invisible unless Cloudflare asks for a click. Leave it empty to disable. `make docker-prod` runs the same steps. For later releases use `make deploy`: it builds the image while the old container keeps serving, starts a new container next to it with `scripts/rollout.sh`, waits for its healthcheck, points the backend's nginx at it and only then stops the old one gracefully, so there is no downtime. The same `make deploy` runs the stack on a workstation next to the backend's local production stack, built from the working tree; set `ORIGIN` in `.env` to the URL it is served on.

The `Makefile` wraps the common commands (`make setup`, `make dev`, `make prod`, `make check`, `make lint`, `make test`, `make ci`, `make test-e2e`, `make commit-amend`, `make docker-prod`, `make deploy`). `make ci` runs the GitHub CI steps on a clean copy of `HEAD` without `.env`; the husky pre-push hook runs it.

Pages are server-rendered. During SSR the root layout fetches the signed-in user's profile from `INTERNAL_API_URL` (default `http://localhost:8000`; `http://api:8000` in `docker-compose.prod.yml`), so the first HTML already shows the signed-in navigation. If that call fails, the client loads the profile itself. When only the refresh token cookie is left (the access cookie expires after 30 minutes), `hooks.server.ts` refreshes the session before rendering so guarded pages don't bounce to the login page. In the browser, requests that hit `401` together share a single refresh, and only a refresh the API rejects signs the user out; network or `5xx` errors (e.g. during a deploy) don't.

## Testing

Unit and component tests live in `tests/unit/`, mirroring the source layout.
Playwright E2E tests live in `tests/e2e/` and call the real backend; API responses are not mocked. The passkey test uses Chromium's virtual authenticator, so `E2E_FE_URL` must be on the backend's `APP_URL` host (the WebAuthn relying party).
There is no separate integration test suite.

Start or deploy FE and BE separately before running E2E. Playwright only connects to
running services; it does not build, start, or stop either service. Install Chromium once
with `pnpm exec playwright install chromium`.

| Variable       | Required value | Purpose                                                                   |
| -------------- | -------------- | ------------------------------------------------------------------------- |
| `E2E_FE_URL`   | Frontend URL   | Frontend to test                                                          |
| `E2E_BE_URL`   | Backend URL    | Backend for real requests and test account setup                          |
| `E2E_MAIL_URL` | Mailpit URL    | Reads confirmation codes, links and reset codes (`http://localhost:8025`) |

Set all three variables in the shell, `.env.test`, or `.env`; shell values take priority. There
are no fallback URLs. If any value is missing or blank, E2E logs a skip message and exits
successfully without contacting services. When all are set, the suite checks the frontend and backend
and fails if either is unavailable. URLs can point to local, dev, or test environments.

The running frontend must already reach the same backend as `E2E_BE_URL` (in dev, through
the Vite proxy to `INTERNAL_API_URL`). E2E variables select test targets; they do not change a deployed
frontend's configuration. Backend CORS and authentication cookies must support the selected
frontend origin. For local cookie authentication, use the same hostname for FE and BE.

Tests register unique users and update their profiles/passwords in the supplied backend.
Use a test environment; this suite does not reset or remove its data.

CI runs type checks, lint, unit/component tests, and a build. E2E is currently run
manually from the local machine against the configured FE and BE URLs.

The suite covers real registration, login/logout, profile persistence, and password changes,
plus browser navigation and validation. Accounts must confirm their email before signing in, so every run reads the confirmation code or link
from Mailpit; the backend must send its mail there (the backend `.env.example` defaults do). The
target backend must also leave `TURNSTILE_SECRET_KEY` empty, because test accounts are created
straight through the API.

```sh
pnpm test:unit
pnpm test:e2e
# Test a running dev/test environment
E2E_FE_URL=https://app.test.example.com E2E_BE_URL=https://api.test.example.com E2E_MAIL_URL=http://localhost:8025 pnpm test:e2e
# Run only the browser smoke tests
pnpm test:e2e:smoke
```

`pnpm test` runs unit tests first, then E2E if unit tests pass.

### Parallel and sequential tests

Playwright runs independent E2E tests in parallel, including tests in the same file,
with up to four workers. Each test gets a separate browser context and creates its own
users. Override the limit with `pnpm test:e2e --workers=2`.

For a group that must run in order, configure that group locally:

```ts
import { test } from '@playwright/test';

test.describe('ordered workflow', () => {
	test.describe.configure({ mode: 'serial' });
	// Declare the dependent tests here in execution order.
});
```

Use `test.describe.configure({ mode: 'serial' })` at the top of a file to serialize
that file. A failed serial test skips subsequent tests in its group; use `mode: 'default'`
when tests should run sequentially but continue independently after a failure.
These modes only serialize their own group/file; other groups/files can still run in parallel.
To run the whole E2E suite sequentially, use `pnpm test:e2e --workers=1`.

Vitest runs test files in parallel with up to four workers. Node unit tests also run
concurrently within a file. Use `describe(name, { concurrent: false }, ...)` or `test(name, { concurrent: false }, ...)`
for cases that share mutable state; the auth service suite uses this because it replaces
`fetch` and mocks a shared service instance. Browser component tests remain sequential
within each file because they share DOM state, while separate files can run in parallel.
`pnpm test` still runs the unit suite before the E2E suite.
