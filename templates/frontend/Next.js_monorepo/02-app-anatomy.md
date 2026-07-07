# 02 · App Anatomy

Every app has the same skeleton. Learn it once and every app is navigable.

```
apps/<app>/
├─ app/                       App Router — routing only, server-first
│  ├─ layout.tsx              Root layout: fonts, <Toaster/>, <Providers>
│  ├─ page.tsx                "/" entry
│  ├─ globals.css             two @imports from @repo/tailwind-config
│  ├─ fonts/                  next/font/local assets
│  └─ <section>/
│     ├─ layout.tsx           section shell (Server Component, may read flags)
│     ├─ <feature>/
│     │  ├─ page.tsx          Server Component route
│     │  ├─ [param]/page.tsx  dynamic route
│     │  └─ _components/      ← feature-local components (colocated)
│     │     ├─ <feature>-client.tsx   "use client" island
│     │     └─ <feature>-modal.tsx    feature-local modal
│     └─ ...
├─ components/                cross-feature app components (NOT feature-local)
├─ queries/                   use-<domain>-queries.ts  (+ optional index.ts barrel)
├─ lib/                       api-client.ts · auth0.ts · routes.ts · flags.ts · schemas/
├─ hooks/                     use-<name>.ts(x)
├─ types/                     <domain>.ts  (+ index.ts barrel)
├─ providers/                 <name>-provider.tsx (React context)
├─ proxy.ts                   Next middleware (Auth0) — see §6
├─ next.config.js             rewrites, images, security headers
├─ tsconfig.json  postcss.config.js  eslint.config.js
└─ .env.tpl  .env  (gitignored)
```

The seven top-level folders and their single responsibility:

| Folder | Owns | Never contains |
|---|---|---|
| `app/` | Routing, layouts, route handlers | Business logic, large components |
| `components/` | Components shared across ≥2 features in this app | Feature-only components (→ `_components/`) |
| `queries/` | TanStack Query hooks, one file per domain | UI, React components |
| `lib/` | Non-React logic, clients, config, zod schemas | JSX/components |
| `hooks/` | Reusable React hooks | Data fetching wrappers that belong in `queries/` |
| `types/` | Shared TypeScript types per domain | Runtime code |
| `providers/` | React context providers | Business logic |

---

## 1. Routing: server-first, client islands

**Rule:** `page.tsx` and `layout.tsx` are **Server Components by default**. Push everything interactive
(hooks, state, event handlers, React Query) into a `"use client"` **island** under `_components/`.

A root layout wires fonts + global UI + providers (all `<html>`/`<body>` lives here):

```tsx
// app/layout.tsx  (Server Component)
import localFont from "next/font/local"
import "./globals.css"
import Providers from "../components/providers"
import { Toaster } from "@repo/ui/components/ui/sonner"

const geistSans = localFont({ src: "./fonts/GeistVF.woff", variable: "--font-geist-sans" })

export const metadata = { title: "My App", description: "…" }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="text-foreground">
      <body className={geistSans.variable}>
        <Toaster />                    {/* exactly one, app-wide */}
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
```

A **section layout** stays a Server Component and can `await` a feature flag before rendering the
client shell:

```tsx
// app/<section>/layout.tsx  (async Server Component)
import { Shell } from "@repo/ui/components/spenda-ui/shell"
import { someFlag } from "@/lib/flags"

export default async function SectionLayout({ children }: { children: React.ReactNode }) {
  const enabled = await someFlag()
  return <Shell someFlag={enabled}>{children}</Shell>
}
```

A **route** is a thin Server Component that renders a client island:

```tsx
// app/<section>/<feature>/page.tsx  (Server Component)
import { FeatureClient } from "./_components/feature-client"
export default function FeaturePage() {
  return <FeatureClient />
}
```

```tsx
// app/<section>/<feature>/_components/feature-client.tsx
"use client"
import { useFeatures } from "@/queries/use-feature-queries"
export function FeatureClient() {
  const { data, isLoading } = useFeatures()
  // …interactive UI, state, handlers live here
}
```

> **`useSearchParams` needs `<Suspense>`.** Any client component that reads `useSearchParams` must be
> wrapped in a `<Suspense>` boundary (Next requirement). Wrap the island in the page, or split the
> component so the searchparams-reading part sits under its own `<Suspense fallback={…}>`.

### Server vs Client cheat-sheet

| Put it in a **Server Component** | Put it in a **Client island** (`"use client"`) |
|---|---|
| Layouts, route shells | Anything with `useState`/`useEffect`/`useRef` |
| Reading feature flags, metadata | React Query hooks, event handlers |
| Static composition | `useRouter`/`useSearchParams`/`useParams` |

---

## 2. Providers

The client provider tree is **thin** — the `QueryClient` and error handling come from `@repo/queries`,
not from the app. Mounted once, in the root layout.

```tsx
// components/providers.tsx
"use client"
import { ApiClientProvider, ApiErrorProvider, useApiError } from "@repo/queries"
import { apiClient } from "@/lib/api-client"
import ServerErrorModalClient from "@repo/ui/components/spenda-ui/server-error-modal-client"

function ProvidersInner({ children }: { children: React.ReactNode }) {
  const { lastError, clearError } = useApiError()
  return (
    <>
      {children}
      <ServerErrorModalClient lastError={lastError} clearError={clearError} />
    </>
  )
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    // onError={() => {}} suppresses the default error toast because this app
    // surfaces server errors through the shell-level modal instead.
    <ApiErrorProvider onError={() => {}}>
      <ApiClientProvider client={apiClient}>
        <ProvidersInner>{children}</ProvidersInner>
      </ApiClientProvider>
    </ApiErrorProvider>
  )
}
```

Add app-specific providers (e.g. a real-time/SignalR provider) **inside** this tree, under
`providers/`. Keep them opt-in and thin.

---

## 3. Data layer — `queries/`

One file per domain, `use-<domain>-queries.ts`. Each hook is typed, keyed, and uses the shared
`apiClient`. Full pattern and rules: [`05-conventions-and-patterns.md`](./05-conventions-and-patterns.md#data-fetching).

```
queries/
├─ index.ts                    curated barrel (optional — see note)
├─ use-feature-queries.ts
└─ use-<domain>-queries.ts
```

> The barrel `index.ts` re-exports only a **curated subset** of hooks. Each queries file also exports a
> local `endpoints` object, and re-exporting them all would collide — so **import hooks from their
> specific file** (`@/queries/use-feature-queries`), not the barrel, unless a hook is explicitly
> re-exported there.

---

## 4. `lib/` — the non-React core

| File | Responsibility |
|---|---|
| `api-client.ts` | Constructs the app's `ApiClient` (base URL, cached Auth0 token fetcher, `onTokenError`). |
| `auth0.ts` | The `Auth0Client` instance (scope/audience, `signInReturnToPath`). |
| `routes.ts` | **The routing spine** — `ROUTES`, `DYNAMIC_ROUTES`, `API_ROUTES`. |
| `flags.ts` | Feature-flag definitions with env fallback. |
| `schemas/` | zod schemas (the source of truth for forms + inferred types). |
| `constants.ts`, `*-utils.ts`, `*-manager.ts` | Pure logic / helpers. |

**`lib/routes.ts` is the architectural spine** — every page uses `ROUTES`/`DYNAMIC_ROUTES`, every
queries file uses `API_ROUTES`. It's the single place UI paths and API paths are defined.

```ts
// lib/routes.ts (shape)
export const ROUTES = { FEATURE: { ROOT: "/feature" } } as const
export const DYNAMIC_ROUTES = { FEATURE: { DETAIL: (id: string) => `/feature/${id}` } } as const
export const API_ROUTES = {
  FEATURE: { LIST: "/v3/features", DETAIL: (id: string) => `/v3/features/${id}` },
} as const
```

---

## 5. `types/`, `hooks/`, `providers/`

- **`types/`** — one file per domain, plus an `index.ts` barrel so components can
  `import type { Feature } from "@/types"`.
- **`hooks/`** — reusable React hooks (`use-breadcrumbs`, `use-pagination`, `use-permissions`, a
  real-time hook, …). Data-fetching hooks belong in `queries/`, not here.
- **`providers/`** — app-specific context providers, added inside `components/providers.tsx`.

---

## 6. Config files

| File | What it does |
|---|---|
| `next.config.js` | `rewrites()` (multi-zone/micro-frontend proxying), `images.remotePatterns`, and a full **security `headers()`** block (CSP incl. `connect-src` for your API + WebSockets, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`). Often wrapped by `withVercelToolbar()`. |
| `proxy.ts` | The Next **middleware** (this filename is the Next 16 convention). Runs `auth0.middleware(request)` on all matched paths, with an allowlist of proxied API prefixes that **bypass** Auth0 to avoid redirect loops. |
| `tsconfig.json` | `extends "@repo/typescript-config/nextjs.json"`; defines path aliases `@/*`, `@components/*`, `@lib/*`, `@types/*`. |
| `postcss.config.js` | One line: re-export `postcssConfig` from `@repo/tailwind-config/postcss`. **Tailwind v4 → no `tailwind.config.js`.** |
| `eslint.config.js` | Re-exports the shared flat config (`@repo/eslint-config/next-js`). |
| `app/globals.css` | Two imports: `@repo/tailwind-config` + `@repo/tailwind-config/tokens`. |

```ts
// proxy.ts (shape)
import { NextResponse, type NextRequest } from "next/server"
import { auth0 } from "./lib/auth0"

const PROXIED_API_PREFIXES = ["/api/…"]   // these bypass Auth0

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (PROXIED_API_PREFIXES.some((p) => pathname.startsWith(p))) return NextResponse.next()
  return await auth0.middleware(request)
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
}
```

---

## 7. Feature flags

Flags are defined in `lib/flags.ts` with a **safe adapter + env fallback**, so an app runs even without
the flags provider configured:

```ts
// lib/flags.ts (shape)
import { flag } from "flags/next"
export const someFlag = flag<boolean>({
  key: "someFlag",
  defaultValue: false,
  ...(adapter ? { adapter } : { decide: () => process.env.NEXT_PUBLIC_SOME_FLAG === "true" }),
})
```

Server Components (like a section `layout.tsx`) `await someFlag()` and pass the result down as a prop.

---

**Next:** [`03-shared-packages.md`](./03-shared-packages.md) — how to consume the shared packages.
