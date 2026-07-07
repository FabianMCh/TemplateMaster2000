# 06 · Scaffolding Checklist

Two tickable checklists. **A** stands up a fresh monorepo; **B** adds an app to an existing one.
**A** uses `create-turbo`; **B** uses `turbo gen workspace --copy`.

> The template is domain-neutral and uses a `feature`/`widget` example. Replace `feature`/`widget` and
> `app-starter` with your real names as you go.

---

## A — Fresh monorepo

### 1. Generate & rename
- [ ] `pnpm dlx create-turbo@latest <your-monorepo> && cd <your-monorepo>` (choose pnpm when prompted).
- [ ] Set the root `package.json` `name`, and the `packageManager` / `engines.node` pins you want.
- [ ] Confirm `pnpm-workspace.yaml` globs are `apps/*` + `packages/*`.

### 2. Verify the layers are present
- [ ] `packages/typescript-config` (`base.json`, `nextjs.json`, `react-library.json`)
- [ ] `packages/eslint-config` (`base` / `next-js` / `react-internal`)
- [ ] `packages/tailwind-config` (`shared-styles.css`, `tokens.css`, `postcss.config.js`)
- [ ] `packages/api` (`ApiClient`, `ApiError`, `extractApiError`, `createCachedTokenFetcher`)
- [ ] `packages/queries` (`ApiClientProvider`, `ApiErrorProvider`, `useApiError`)
- [ ] `packages/ui` (`cn`, icons barrel, at least the primitives you need)
- [ ] `apps/app-starter` (the working example app)

### 3. Brand the design system
- [ ] Edit `packages/tailwind-config/tokens.css`: set `:root` + `.dark` OKLCH colors, fonts, `--radius`.
- [ ] That's it — every app inherits it through `@import "@repo/tailwind-config/tokens"`.

### 4. Install, wire secrets, boot
- [ ] `pnpm install`
- [ ] Create `.env.tpl` files (see step B.6) and run `pnpm env:pull`.
- [ ] `pnpm dev` — Turbo runs every app + package.
- [ ] `pnpm check-types` and `pnpm lint` pass.

### 5. CI (when ready)
- [ ] One deploy target per app; add build-time env vars to **both** the host and `turbo.json` `env`.

---

## B — New app in an existing monorepo

### 1. Generate the app
- [ ] `turbo gen workspace --copy` — copy an existing app in the repo into `apps/<app>`.

### 2. Identity
- [ ] `apps/<app>/package.json`: set `name`, and a **unique** dev port in `dev` / `dev:tst`.
- [ ] Keep the standard scripts: `dev`, `dev:tst`, `build`, `start`, `lint`, `check-types`.
- [ ] Confirm `workspace:*` deps: `@repo/ui`, `@repo/queries`, `@repo/api` (+ dev-deps
      `@repo/eslint-config`, `@repo/tailwind-config`, `@repo/typescript-config`).

### 3. TypeScript & styling wiring
- [ ] `tsconfig.json` extends `@repo/typescript-config/nextjs.json` and defines `@/*`, `@components/*`,
      `@lib/*`, `@types/*` aliases.
- [ ] `postcss.config.js` re-exports `@repo/tailwind-config/postcss`.
- [ ] `app/globals.css` imports `@repo/tailwind-config` + `@repo/tailwind-config/tokens`.
- [ ] **No** `tailwind.config.js` (Tailwind v4 is CSS-first).

### 4. The provider tree
- [ ] `components/providers.tsx`: `ApiErrorProvider` → `ApiClientProvider` (+ optional app providers),
      and mount `ServerErrorModalClient` via `useApiError()` if you route errors to the modal.
- [ ] `app/layout.tsx`: mount exactly one `<Toaster/>` from `@repo/ui/components/ui/sonner`, then
      `<Providers>`.

### 5. Auth, API client, middleware
- [ ] `lib/api-client.ts`: build one `ApiClient` with `createCachedTokenFetcher` + `onTokenError`.
- [ ] `lib/auth0.ts`: configure the `Auth0Client` (`signInReturnToPath`, scope/audience).
- [ ] `proxy.ts`: run `auth0.middleware`; list any proxied API prefixes that must bypass Auth0; set the
      `matcher`.

### 6. Routes, flags, env
- [ ] `lib/routes.ts`: define `ROUTES`, `DYNAMIC_ROUTES`, `API_ROUTES` for your domain.
- [ ] `lib/flags.ts`: declare flags with the safe-adapter + env fallback pattern (only if needed).
- [ ] `.env.tpl`: list env keys (Auth0 secrets as `op://…` references; `NEXT_PUBLIC_*` inline defaults).
- [ ] Add `env:pull:<app>` to the root `package.json` scripts.

### 7. `next.config.js`
- [ ] Security `headers()` (CSP: put your API + WebSocket origins in `connect-src`), `images.remotePatterns`,
      and any multi-zone `rewrites()`.

### 8. First feature (proves the pattern)
- [ ] `app/<section>/<feature>/page.tsx` (Server) → `_components/<feature>-client.tsx` (island).
- [ ] `queries/use-<feature>-queries.ts` (query + mutation).
- [ ] `types/<feature>.ts` (+ `types/index.ts` barrel).
- [ ] A form: `lib/schemas/<feature>-schema.ts` + a `react-hook-form` + `zod` component.
- [ ] Wrap `useSearchParams` consumers in `<Suspense>`.

### 9. Register & verify
- [ ] `pnpm install` (picks up the new workspace member).
- [ ] Add any new build/lint env vars to `turbo.json` `env` arrays.
- [ ] `pnpm --filter <app> dev`, then `pnpm --filter <app> check-types` and `lint`.

---

## Definition of done

An app is "Spenda-shaped" when all of these are true:

- [ ] Server-first routes with client islands under `_components/`.
- [ ] All data via `queries/` hooks over the shared `apiClient` — no `fetch`/`useEffect` fetching.
- [ ] `lib/routes.ts` is the only place UI/API paths are defined.
- [ ] Errors flow through `ApiErrorProvider`; per-call opt-out uses `meta.suppressGlobalError`.
- [ ] Forms use `react-hook-form` + `zod`.
- [ ] UI from `@repo/ui`; tables via `SpendaDataTable`; icons from `@repo/ui/icons`.
- [ ] Exactly one `<Toaster/>`; `toast` imported from the `@repo/ui` wrapper.
- [ ] Styling uses token-backed utilities; no `tailwind.config.js`, no hard-coded colors.
- [ ] `pnpm check-types` + `pnpm lint` are clean.

---

← Back to [`README.md`](./README.md)
