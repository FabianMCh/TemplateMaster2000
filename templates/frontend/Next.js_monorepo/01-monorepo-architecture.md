# 01 · Monorepo Architecture

The monorepo is three layers with a strict, one-directional dependency flow. Apps depend on packages;
packages depend on lower-level packages; nothing flows back up.

```
┌─────────────────────────────────────────────────────────────┐
│  APP LAYER            apps/*   (deployable Next.js apps)      │
│  - owns routes, feature UI, per-domain query hooks            │
└───────────────┬─────────────────────────────────────────────┘
                │ imports (workspace:*)
┌───────────────▼─────────────────────────────────────────────┐
│  PACKAGES LAYER      packages/*                               │
│  - ui  · queries · api                (runtime building blocks)│
│  - tailwind-config · typescript-config · eslint-config (config)│
└───────────────┬─────────────────────────────────────────────┘
                │ orchestrated by
┌───────────────▼─────────────────────────────────────────────┐
│  ROOT TOOLING        pnpm workspaces + Turborepo             │
│  - dependency graph, task pipeline, caching, env             │
└─────────────────────────────────────────────────────────────┘
```

Dependency rule: **`api` → `queries` → `ui` → app**. `api` has no runtime deps; `queries` depends on
`api`; `ui` depends on `api`; apps depend on all three plus the config packages.

---

## 1. Root tooling

### pnpm workspaces

`pnpm-workspace.yaml` declares which folders are workspace members:

```yaml
packages:
  - apps/*
  - packages/*
```

Anything **outside** these globs (e.g. `docs/`, `templates/`, `infra/`) is **not** a workspace member —
it is never installed, built, linted, or type-checked. This is why the scaffold lives in `templates/`.

Apps reference shared packages with the `workspace:*` protocol, which links to the local folder instead
of downloading from npm:

```jsonc
// apps/<app>/package.json
"dependencies": {
  "@repo/ui":      "workspace:*",
  "@repo/queries": "workspace:*",
  "@repo/api":     "workspace:*"
}
```

**Pins (enforced repo-wide):** `packageManager: pnpm@<x>`, `engines.node >= 22`, and root
`overrides` force a single React 19 / Next version across every package so there is never a duplicate
copy of React.

### Turborepo

`turbo.json` defines the task pipeline. `dependsOn: ["^build"]` means "build my dependencies first",
so a change to `@repo/ui` rebuilds only the apps that use it.

```jsonc
{
  "$schema": "https://turborepo.com/schema.json",
  "ui": "tui",
  "tasks": {
    "build":       { "dependsOn": ["^build"], "inputs": ["$TURBO_DEFAULT$", ".env*"],
                     "outputs": [".next/**", "!.next/cache/**"], "env": [/* build-time env */] },
    "lint":        { "dependsOn": ["^lint"], "env": [/* lint-time public env */] },
    "check-types": { "dependsOn": ["^check-types"] },
    "dev":         { "cache": false, "persistent": true },
    "test":        { "cache": false }          // never cache tests → no false "cached pass"
  }
}
```

Root scripts fan out through Turbo:

```jsonc
// package.json (root)
"scripts": {
  "build":       "turbo run build",
  "dev":         "turbo run dev",
  "lint":        "turbo run lint",
  "check-types": "turbo run check-types",
  "format":      "prettier --write \"**/*.{ts,tsx,md}\""
}
```

> **Important — env vars must be declared.** Any env var a build/lint task reads must be listed in that
> task's `env` array in `turbo.json`, or Turbo's cache will be wrong and the `turbo/no-undeclared-env-vars`
> lint rule will warn. Adding a new `NEXT_PUBLIC_*` var? Add it to `turbo.json` too.

---

## 2. The packages layer

Shared packages are **private, unversioned (`0.0.0`), and ship raw TypeScript/TSX** — there is no build
step. Consuming apps compile the source through their own Next/Tailwind pipeline. Each package exposes
its entry points via the `exports` map in its `package.json`.

| Package | Role | Key export(s) |
|---|---|---|
| `@repo/api` | Framework-agnostic typed HTTP client + error model. **No runtime deps.** | `.` → `ApiClient`, `ApiError`, `extractApiError`, `createCachedTokenFetcher`, `HttpStatusCode` |
| `@repo/queries` | TanStack Query providers + shared cross-app query hooks. Depends on `@repo/api`. | `.` → `ApiClientProvider`, `ApiErrorProvider`, `useApiError`, shared hooks |
| `@repo/ui` | The component library / design system (shadcn + Radix + Tailwind v4). Depends on `@repo/api`. | `./*` (deep imports), `./icons`, `./utils`, `./helpers`, `./hooks/*` |
| `@repo/tailwind-config` | Tailwind v4 CSS-first config + design tokens. | `.` (styles), `./tokens`, `./postcss` |
| `@repo/typescript-config` | Shared `tsconfig` presets. | `base.json`, `nextjs.json`, `react-library.json` |
| `@repo/eslint-config` | Shared flat ESLint config. | `./base`, `./next-js`, `./react-internal` |

Details on consuming each of these are in [`03-shared-packages.md`](./03-shared-packages.md).

**Promotion principle:** a component/util/hook belongs in a package the moment a **second app** needs
it. Until then it stays in the app. See the promotion rule in
[`04-ui-shared-components-modals-toasts.md`](./04-ui-shared-components-modals-toasts.md#the-promotion-rule).

---

## 3. The app layer

Every app is a **Next.js App Router** app with an identical internal shape (fully described in
[`02-app-anatomy.md`](./02-app-anatomy.md)):

```
apps/<app>/
├─ app/          App Router routes (server-first)
├─ components/   cross-feature app components (feature code colocates in app/**/_components)
├─ queries/      per-domain TanStack Query hooks (use-<domain>-queries.ts)
├─ lib/          non-React logic: api-client, auth0, routes.ts, flags, schemas/
├─ hooks/        reusable React hooks
├─ types/        per-domain TypeScript types (+ index.ts barrel)
└─ providers/    React context providers
```

Apps share **uniform scripts** so Turbo can drive them all identically:

```jsonc
"scripts": {
  "dev":         "next dev --port <port>",
  "dev:tst":     "NODE_ENV=test next dev --port <port>",
  "build":       "next build",
  "start":       "next start",
  "lint":        "eslint .",
  "check-types": "tsc --noEmit"
}
```

Each app claims a **unique dev port** so several can run at once during local development.

---

## 4. Environment & secrets

Secrets never touch Git. The pattern is two-part:

1. **`.env.tpl`** — committed template listing every variable, with 1Password references as values:
   ```bash
   AUTH0_SECRET={{ op://<vault>/AUTH0_SECRET/credential }}
   NEXT_PUBLIC_API_BASE_URL='https://api.dev.spenda.co'   # non-secret defaults inline
   ```
2. **`op inject`** — the `env:pull` scripts read the template, resolve real values from 1Password, and
   write a gitignored `.env`:
   ```jsonc
   // package.json (root)
   "env:pull":    "for dir in apps/*/ packages/*/; do if [ -f \"$dir/.env.tpl\" ]; then (cd \"$dir\" && op inject -i .env.tpl -o .env -f); fi; done",
   "env:pull:<app>": "cd apps/<app> && op inject -i .env.tpl -o .env -f"
   ```

A new developer runs `pnpm env:pull` once and is ready — no secrets over chat, none in history.

**Convention:** browser-exposed vars are prefixed `NEXT_PUBLIC_`; everything else is server-only. Add
new build/lint-time vars to `turbo.json` `env` arrays (see §1).

---

## 5. CI / promotion (context)

Deployments flow through environment promotion (`main → tst → sbx → prd`) via GitHub Actions, one
Vercel project per app, with env synced from the `infra/` tooling. The app-layer conventions in these
docs are what keep every app deployable through the same pipeline without special-casing.

---

**Next:** [`02-app-anatomy.md`](./02-app-anatomy.md) — the standard app folder structure in detail.
