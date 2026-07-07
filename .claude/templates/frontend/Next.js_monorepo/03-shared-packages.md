# 03 · Shared Packages

How to consume each package in the packages layer. All are `workspace:*`, private, and ship raw source
(no build step) — you import straight from their `exports` map.

---

## `@repo/api` — typed HTTP client + error model

Framework-agnostic, zero runtime dependencies. Single export (`.`).

**What it gives you:**

| Export | Use |
|---|---|
| `class ApiClient` | Fetch wrapper: base-URL resolution, bearer-token injection, timeout/abort, RFC 7807 parsing. Methods: `get/post/put/patch/delete/patchWithStatus/getBlob/getArrayBuffer`. |
| `class ApiError` | Thrown on non-2xx. Carries `status`, `response?`, `problemDetails?`. |
| `extractApiError(error)` | Normalizes any error shape → `{ title, detail, errors?, status? }`. |
| `createCachedTokenFetcher(fn)` | JWT-expiry-aware token cache with in-flight dedup + `clearCache()`. |
| `HttpStatusCode` | Status-code enum. |
| `IHttpActionResult<T>`, `Paginated*` | Shared response envelopes. |

**You never construct `ApiClient` in feature code.** Each app builds exactly one instance in
`lib/api-client.ts` and shares it via `ApiClientProvider` (and imports it directly in queries files):

```ts
// lib/api-client.ts
import { ApiClient, createCachedTokenFetcher } from "@repo/api"
import { getAccessToken as auth0GetAccessToken } from "@auth0/nextjs-auth0"

const tokenFetcher = createCachedTokenFetcher(() => auth0GetAccessToken())
export const getAccessToken = tokenFetcher.getToken   // reused by e.g. a realtime provider

export const apiClient = new ApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
  getAccessToken: async () => ({ token: await tokenFetcher.getToken() }),
  onTokenError: (error) => {
    tokenFetcher.clearCache()
    if (typeof window !== "undefined") window.location.href = "/auth/logout"
  },
})
```

**URL rules (built into `ApiClient`):** a path starting with `http` is used as-is; `/api/…` is appended
to `baseUrl` as-is; any other `/…` path gets an `/api` prefix. Pass `{ timeout }` per call for slow
endpoints.

---

## `@repo/queries` — query providers + shared hooks

Depends on `@repo/api`; peer-deps `@tanstack/react-query`, `react`, `sonner`. Single export (`.`).

| Export | Use |
|---|---|
| `ApiErrorProvider` | **Creates the `QueryClient`** and wires global error handling. Replaces `QueryClientProvider`. |
| `ApiClientProvider` / `useApiClient` | Provides/consumes the app's `ApiClient` instance. |
| `useApiError()` | `{ lastError, clearError }` — read the last global `ApiError` in any child. |
| shared hooks | Cross-app query hooks + `*_QUERY_KEYS` (tenant/user/etc.) that any app can reuse. |

Wiring is shown in [`02-app-anatomy.md`](./02-app-anatomy.md#2-providers). The error-handling model
(including the `suppressGlobalError` opt-out) is in
[`05-conventions-and-patterns.md`](./05-conventions-and-patterns.md#error-handling).

> `@repo/queries` also ships a `@tanstack/react-query` **module augmentation** (via a triple-slash
> reference in its entry) so `meta: { suppressGlobalError: true }` is type-safe everywhere the package
> is imported.

---

## `@repo/ui` — components, icons, utils

The design system: shadcn "new-york" components over Radix primitives, styled with Tailwind v4, variants
via `class-variance-authority`, class-merge via `cn`. Ships raw TSX.

### Import paths (from the `exports` map)

```ts
// Primitives (shadcn/Radix):  @repo/ui/components/ui/*
import { Button } from "@repo/ui/components/ui/button"
import { Dialog, DialogContent } from "@repo/ui/components/ui/dialog"

// Composed business components:  @repo/ui/components/spenda-ui/*
import { Shell } from "@repo/ui/components/spenda-ui/shell"
import { SpendaDataTable } from "@repo/ui/components/spenda-ui/data-table"

// Icons — ALWAYS from here (curated lucide re-export), never lucide-react directly
import { ArrowLeft, Info } from "@repo/ui/icons"

// Utilities & hooks
import { cn } from "@repo/ui/utils"
import { formatCurrency } from "@repo/ui/helpers"
```

The `"./*": "./src/*.tsx"` wildcard is what enables the deep `components/ui/...` and
`components/spenda-ui/...` paths.

### Two tiers of components

| Tier | Path | What lives there |
|---|---|---|
| **Primitives** | `components/ui/*` | Headless-ish shadcn/Radix building blocks: `button`, `input`, `select`, `dialog`, `alert-dialog`, `sheet`, `table`, `form`, `card`, `sonner`, `sidebar`, `chart`, … |
| **Composed** | `components/spenda-ui/*` | Business components assembled from primitives: `shell`/`shell-header`/`shell-sidebar`, `data-table`, `login-form`, `dashboard-cards`, `floating-action-bar`, `date-range-picker`, `phone-input`, `payment-modal`, `message-enumerator-modal`, `server-error-modal(-client)`, … |

Placement rules (app vs `ui`, primitives vs composed, modals) are in
[`04-ui-shared-components-modals-toasts.md`](./04-ui-shared-components-modals-toasts.md).

### Tables — use `SpendaDataTable`, never raw `@tanstack/react-table`

`@tanstack/react-table` **is** a dependency, but only so `@repo/ui` can wrap it. Feature code consumes
the wrapper: `SpendaDataTable` + a `DataTableManager`.

```tsx
import { SpendaDataTable } from "@repo/ui/components/spenda-ui/data-table"
import { createPresetManager } from "@/components/<feature>/<feature>-data-table-manager"

const manager = createPresetManager("detailed")
<SpendaDataTable data={rows} manager={manager} /* selection, dates, price-mode, etc. */ />
```

The `manager` (a duck-typed interface you implement per feature) supplies columns/config via column
factories exported by `@repo/ui` (`createTextColumn`, `createCurrencyColumn`, `createDateColumn`,
`createStatusColumn`, `createSelectColumn`, `createActionsColumn`). You get sorting, column visibility
(persisted), filtering, global search, date/status filters, totals, CSV export, bulk actions, and
pagination for free — without touching TanStack directly.

---

## `@repo/tailwind-config` — Tailwind v4 + design tokens

Tailwind v4 is **CSS-first**: there is **no `tailwind.config.js`**. Config and tokens are CSS.

Exports: `.` (shared styles), `./tokens` (token variables), `./postcss`.

An app pulls in the whole design system with two lines:

```css
/* app/globals.css */
@import "@repo/tailwind-config";
@import "@repo/tailwind-config/tokens";
```

- `shared-styles.css` — `@import "tailwindcss"`, `@source "../ui/src/**/*.{ts,tsx}"` (so app builds scan
  `@repo/ui` for classes), the class-based `dark` variant, and an `@theme inline { … }` block mapping
  Tailwind utilities to CSS variables (`--color-primary: var(--primary)`, radius/shadow scales, fonts).
- `tokens.css` — the actual values: `:root` (light) + `.dark` blocks of **OKLCH** colors
  (`--background`, `--foreground`, `--primary`, `--muted`, `--destructive`, `--border`, `--ring`,
  `--chart-1..5`, full `--sidebar-*`), typography (`--font-sans/serif/mono`), `--radius`, and a shadow
  scale.

And PostCSS is one line:

```ts
// postcss.config.js
import { postcssConfig } from "@repo/tailwind-config/postcss"
export default postcssConfig
```

**Consequence:** style with token-backed utilities (`bg-background`, `text-muted-foreground`,
`border-border`, `text-primary`) — never hard-coded hex. Change a brand color once in `tokens.css` and
every app follows. Light/dark come for free.

---

## Config packages

### `@repo/typescript-config`

Presets you `extend`:

- `base.json` — strict mode, `noUncheckedIndexedAccess`, `NodeNext`, ES2022, `isolatedModules`,
  `declaration` + `declarationMap`.
- `nextjs.json` — extends base; adds the `next` plugin, `moduleResolution: Bundler`, `jsx: preserve`,
  `noEmit`.
- `react-library.json` — for React packages.

```jsonc
// apps/<app>/tsconfig.json
{
  "extends": "@repo/typescript-config/nextjs.json",
  "compilerOptions": {
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./*"], "@components/*": ["./components/*"],
      "@lib/*": ["./lib/*"], "@types/*": ["./types/*"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx", "next-env.d.ts", "next.config.js", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

### `@repo/eslint-config`

Flat config exposed as `./base`, `./next-js`, `./react-internal`. It composes `@eslint/js` recommended,
`eslint-config-prettier`, `typescript-eslint`, the Turbo plugin (`turbo/no-undeclared-env-vars`), and
`eslint-plugin-only-warn` (so lint issues warn, not fail). Apps re-export it:

```js
// eslint.config.js
import { nextJsConfig } from "@repo/eslint-config/next-js"
export default nextJsConfig
```

---

**Next:** [`04-ui-shared-components-modals-toasts.md`](./04-ui-shared-components-modals-toasts.md) —
where components, modals, and toasts live.
