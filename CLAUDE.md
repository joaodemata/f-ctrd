# F-CTRD

F-CTRD is the web frontend of C-TRD (`C:\Users\pc\projects\C-TRD`). It consumes the C-TRD HTTP API and, as the only exception, the public biquote API (economic calendar and market movers, see below); it has no backend or database of its own.

## Stack

- Node 18.17 (pinned versions below are the last ones that support it: Vite 5, plugin-react 4)
- No UI kit, router, state or data-fetching library: plain React + `src/styles.css`

## Commands

C-TRD must be running on `VITE_API_BASE_URL` (default `http://localhost:8080`): `go run .` inside C-TRD.

`npm test` runs the unit tests (Vitest, `*.test.ts` next to the code, Node environment: pure functions only, no DOM).

## Configuration

Copy `.env.example` to `.env.local`:

- `VITE_API_BASE_URL`: base URL of the C-TRD server
- `VITE_POLL_INTERVAL_MS`: dashboard fallback refresh while the `/ws` websocket is down, `0` disables it. Polling pauses while the tab is hidden
- `VITE_BIQUOTE_BASE_URL`: base URL of the public biquote API (default `https://biquote.io`)
- `VITE_MOCK_BACKTEST_BARS`: `true` simulates the candles of a backtest run (`api/mocks/backtestBars.ts`) while C-TRD lacks `/list/backtest_run_bars`; development only

CORS lives in C-TRD (`common/cors.go`). The allowed origins come from `JM_CTRD_CORS_ORIGINS` (comma-separated) and default to `http://localhost:5173`. Serving the frontend from another origin means adding it there.

## Deployment

Same branches and promotion flow as C-TRD: `develop` → `qa` → `sandbox` (pre-production) → `production`. A push to one of them runs `.github/workflows/deploy.yml` on the self-hosted runner in the VPS (label `fctrd-vps`): it builds with `VITE_API_BASE_URL` of that environment and publishes `dist/` to `/opt/ctrd/web/<env>`, served by Caddy (`dev.app.`, `qa.app.`, `sandbox.app.`, `app.<domain>`). VPS setup lives in C-TRD `deploy/README.md`.

## Project layout

- `src/api/`: the only place that talks to the network
  - `types.ts`: `ApiResponse<T>` (mirror of C-TRD `APIResponse`), `ApiResult<T>`, `RequestOptions`
  - `errors.ts`: `ApiError` and the converters from a FAIL response or from a fetch exception
  - `client.ts`: `request()` / `api.get|post|put|patch|delete`: timeout, abort, query serialization, response parsing. `externalGet()` is the same for public external APIs (no envelope, no session token)
  - `config.ts`: reads `VITE_*` env vars
  - `session.ts`: session token in `localStorage` (`fctrd.session`); `client.ts` sends it as `Authorization: Bearer` and clears it when C-TRD answers an invalid-session tracking (`INVALID_SESSION_TRACKINGS`)
  - `biquote.ts`: biquote endpoints (`listCalendarEvents`, `listMarketGainers`, `listMarketLosers`); models in `models/biquote.ts`
  - `events.ts`: the `/ws` websocket (URL derived from `VITE_API_BASE_URL`). One shared socket for every subscriber, reconnects with exponential backoff (max 30 s); `ServerEventType` mirrors the C-TRD event constants
  - `<resource>.ts`: one file per C-TRD resource (e.g. `opportunities.ts`) with typed endpoint functions
- `src/models/`: TypeScript mirrors of the C-TRD models (`models/*.go` json tags) and catalogs (`common/constants.go`)
- `src/hooks/useApiQuery.ts`: standard hook for reads: loading/refreshing/error state, abort on unmount, polling
- `src/hooks/useApiMutation.ts`: standard hook for writes (create, upload): `run(input)`, pending/error/data, abort on unmount
- `src/hooks/useServerEvent.ts`: `useServerEvent(typeEvent, onEvent)` calls `onEvent` on that event and after a reconnect (events may have been lost); returns whether the socket is open
- `src/hooks/useMediaQuery.ts`: `useMediaQuery(query)` for layouts that change markup (not just CSS) on small screens
- `src/hooks/useAuth.tsx`: `AuthProvider` (in `main.tsx`) and `useAuth()`: `status`, `user`, `isSuperUser`, `login`, `logout`, `changePassword` (saves the new token C-TRD returns), `updateProfile` (`PUT /auth/update/me`, saves the returned user), `applyUser` (the super user edited themself from the users list). Validates the stored token with `/auth/me` on load
- `src/hooks/useHashRoute.ts`: hash navigation (`#/triggers/nuevo`); `useHashParams()` reads params after the path (`#/triggers/versiones?id=...`). Routes and navbar items are the `ROUTES` table in `App.tsx`; routes with `navPath` are detail views hidden from the navbar; routes with `superUser` are hidden from the navbar and render `RestrictedPage` unless the session is the super user; routes with `portfolioUser` do the same unless `canUsePortfolio(user)` (super user or generic user, not the agent); routes with `sessionUser` (`#/perfil`) only need a session. Admin flows (`group: 'admin'` + `description`) go in the navbar's "Administracion" dropdown instead of the bar: add new super-user flows there
- `src/components/`: UI. One `*Page.tsx` per route. Layouts that change markup (not just CSS) on small screens use `useMediaQuery` with `PHONE_QUERY` (640px) / `NARROW_QUERY` (1000px), the same breakpoints as `styles.css`. Forms open in `FormDialog`, a `<dialog>` that is a bottom sheet on phones and a centered window above 640px. `HelpPage.tsx` (functional help: opportunity life cycle, conditions, callbacks) describes C-TRD behavior, so update it when the hook, the cronjobs or the callbacks change. The body exists in both languages: `HelpContentEs.tsx` + `HelpGuide.tsx` and `HelpContentEn.tsx` + `HelpGuideEn.tsx`, update both; shared pieces (index, live catalogs, diagram) in `HelpShared.tsx`; long parts go in `<More>`/`<details>`, and "Descargar PDF" opens them all and prints with the `@media print` styles. `RecordAccess` shows owner and visibility in the trigger detail (the opportunity detail shows neither). `ShareButton` in the opportunity detail shares the plain text of `utils/opportunityText.ts`, without links (system share menu on touch screens, clipboard elsewhere). `NotificationBell` (in `SessionMenu`, any session) shows the user's FRONTEND notifications; `NotificationsPage` (`#/notificaciones`, super user) lists all of them
- `src/utils/format.ts`: date, price and regex helpers
- `src/i18n/language.tsx`: UI language (Spanish / English), no library. `t('texto', 'text')` or `t({ es, en })` returns the text in the current language; module constants (routes, catalogs) hold `Localized` objects resolved at render. `LanguageProvider` (in `main.tsx`) remounts `App` with `key={language}` on change, so `t()`, `currentLanguage()` and `memoByLanguage()` (Intl formatters) can be plain module functions. Choice in `localStorage` `fctrd.language` (default: English if the browser is English, else Spanish); toggle is `components/LanguageSwitch.tsx` in the top bar. Every new UI text goes through `t()`. Texts from C-TRD (error messages, catalog names such as actions or condition types, callback names) stay in Spanish; known tags are translated locally (`StatusBadge`, `catalogLabel`, `visibilityLabel`, `privilegeLabel`)
- `src/utils/calendarNames.ts`: `translateEventName()`, Spanish names for the biquote calendar (English only, no language param). Unknown names fall back to English; add new high-impact releases there. The original name stays as tooltip
- `components/Disclaimer.tsx`: legal notice (no liability for the user's trades, gains or losses) rendered in `App.tsx` under every page

## Request / response contract

- Every call goes through `src/api/client.ts`. Components and hooks never call `fetch` directly.
- Endpoint functions return `Promise<ApiResult<T>>` and **never throw**. Always check `result.ok` before reading `result.data`; on failure read `result.error` (an `ApiError`). This mirrors the C-TRD rule that an `*ErrorHandler` is never nil.
- `ApiError` fields: `kind` (`validation | api | rateLimit | network | timeout | aborted | parse`), `message`, `tracking`, `httpStatus`, `fieldErrors` (field -> message, from C-TRD `data.<field>.details`), `details`, `retryAfterSeconds` (only `rateLimit`).
- Errors produced by the frontend itself use tracking codes with the C-TRD format, prefixed with `F` (`FAPICLE001`...). Each code is unique; add new ones to `FrontendTracking` in `errors.ts`.
- Show errors with `components/ErrorBanner.tsx` so message, field details and tracking code look the same everywhere. `aborted` errors are ignored by `useApiQuery`.
- For reads use `useApiQuery(fetcher, deps, { pollIntervalMs })`; it keeps the last good `data` while refreshing or after a failed refresh.

## C-TRD API notes

- Envelope: `{ status: "SUCCESS" | "FAIL", message, tracking, date, data }`. Success codes vary (`/list/opportunities` answers 202); errors are 400 (403 for local-only routes or a rejected CORS preflight).
- GET routes read their params from the query string (`in:"query"` in the C-TRD format validates). Dates are `YYYY-MM-DD` or RFC3339; slices are repeated params.
- `/list/opportunities`, `/list/apis`, `/list/assets`, `/list/conditions` and `/list/triggers` return the total of matching documents in `data.page` (not the page number). `/list/catalogs?typeCatalog=` and `/list/callbacks?responseFormat=` are not paginated. A callback's `id` is what goes in `callbackFunction`; `name` is only a label.
- Form validation errors come back in `ApiError.fieldErrors` keyed by the JSON field name of the body; forms show them next to the field and fall back to `ErrorBanner` for the rest.
- On `/list/opportunities`, `search` is used by C-TRD as a case-insensitive Mongo regex over `asset`, `action`, `status` and `tag_trigger`. Escape user text with `escapeRegex`. The other lists escape `search` themselves (literal match), so send it as typed. The status filter sends the anchored status **name** (`^Activa$`), not the tag.
- Status counts are N calls with `limit=1` (one per status), because C-TRD has no aggregate endpoint.
- JSON keys are camelCase; keep the TS models identical to the Go json tags. Fields with `json:"-"` (API request config, condition `metadata`/`httpRequest`, audit fields) never reach the frontend.
- The hook is `POST /hook/trigger` (it was `/hook/trading_view`) and its body uses `idWebhook`, not `idTrigger`. It rejects pending (DVHOOK005), not approved (DVHOOK006) and deleted/inactive (DVHOOK012) triggers. Webhook conditions have their own hook, `POST /hook/condition` (see `src/api/CLAUDE.md`). C-TRD only returns `idWebhook` from create/update trigger, not from `/list/triggers`.
- Times are UTC; `0001-01-01...` is Go's zero time and is shown as empty (`parseApiDate`).
- Login is optional (`#/login?next=<path>`). `/auth/login` returns `token`, `expiresAt` (12 h) and `user`; `/auth/me` and `/auth/logout` need the token. The super user is `idTypePrivilege` `USER_PRIVILEGE.superUser.id` (`models/user.ts`, mirror of `common/constants.go`). Missing session is 401 (`CMMARE001`), not super user is 403 (`DVAUT006`); an expired session is 401 with a tracking from `INVALID_SESSION_TRACKINGS` (`api/session.ts`). Create/update trigger, create condition and the Google Trends upload need the super user; their pages (triggers, versions, new trigger, conditions, Google Trends) are super-user only in the frontend.
- Triggers, conditions and opportunities carry the creator (`RecordOwner` in `models/user.ts`: `idUser` + `*TypePrivilege`) and a visibility (`RecordVisibility` in `models/visibility.ts`: catalog `TYPE_VISIBILITY` + `allowedUsers`). Create trigger/condition send `idTypeVisibility` and, only for `VISIBILITY_WHITELIST`, `allowedUsers` (active user ids; errors come as `allowedUsers[i]`). Update trigger keeps the previous owner and visibility; opportunities copy them from the trigger. Records created before users have the zero id and empty tags (`hasOwner`, `hasVisibility`).
- `/list/opportunities` has optional session and filters by visibility: without token only public ones, with token also the user's own and whitelists that include them; a bad token is 401, not anonymous. The dashboard refetches when the session user changes. `/list/triggers` also has optional session (a bad token is 401) but is not filtered by visibility: the session only decides `pineCode` (it carries the webhook id), sent to the trigger owner or the super user and absent otherwise, never without session. `/list/conditions` is not filtered by visibility either (it filters by status, see the agents note) and only projects `idUser` of the owner and no visibility (the rest arrives zeroed). Users are listed only by the super user (`/list/users`, see the users note).
- `/ws` sends `{ "typeEvent": "OPPORTUNITIES-UPDATED", "data": null }` when opportunities are created or change status (hook and cronjobs), batched by C-TRD in 5 s windows. Events carry no data: the dashboard refetches the list and the status counts with its own session. It has no refresh button; it only polls (`VITE_POLL_INTERVAL_MS`) while the socket is down.
- Rate limit (C-TRD `common/rate_limit.go`): token bucket per IP shared by all the routes of a limiter: 120/min general, 5/min `/auth/login`, 60/min the hook. A rejected request is 429 with tracking `CMMRLE001` and `data.retryAfterSeconds`, mapped to `ApiError` kind `rateLimit`. Every dashboard refresh is 6 requests (list + 5 status counts), so don't add more automatic refetches without accounting for it.
- Per-resource notes (triggers and versions, conditions, agents, Pine code, portfolio, users, Google Trends) and the biquote API notes live in `src/api/CLAUDE.md`.

## Conventions

- Language: code and identifiers in English; comments and commit messages in Spanish (same as C-TRD). UI texts in Spanish and English through `t()` (`src/i18n/language.tsx`).
- One endpoint function per C-TRD route in `src/api/<resource>.ts`, named after the action (`listOpportunities`, `createTrigger`...).
- When a C-TRD model or response changes, update `src/models/` in the same change.
- Colors are CSS variables in `styles.css` with a dark-mode override; status colors are driven by `data-status="<TAG>"`.
- Brand: seedwise.io. The logo is `components/SeedwiseLogo.tsx` (`animated` plays the growth sequence) with colors `--brand-*`; `public/favicon.svg` and `public/seedwise-logo.svg` are static copies of the same paths, so keep them in sync.

## Rules for Claude

- Run `npm run build` before saying a task is done, and check the change in the browser against a running C-TRD when it touches the UI.
- Don't add dependencies without asking. Run `npm test` when changing code that has tests.
- Don't edit `.env*` files other than `.env.example`.
- Changes needed in C-TRD (new endpoints, CORS, query params) follow C-TRD's own `CLAUDE.md` and are done in that repository.
- Make small, focused changes; don't refactor unrelated code.
