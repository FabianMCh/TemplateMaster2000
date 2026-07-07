# 05 · Conventions & Patterns

The golden-path rules, each with a ✅ do / ❌ avoid. These are prescriptive: follow them and any agent or
teammate can read your code without surprises. A short "deviations to avoid" list at the end names
anti-patterns that exist in older code — don't copy them.

---

## Data fetching

**All data goes through the three layers: `@repo/api` → a `queries/` hook → the component.** Never
fetch in a component.

### The queries-file shape

One file per domain, `use-<domain>-queries.ts`, always in this order: imports → a local `endpoints`
object (mapping to `API_ROUTES`) → interfaces → query hooks → mutation hooks.

```ts
// queries/use-feature-queries.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/routes"
import type { Feature, FeatureListResponse } from "@/types/feature"

const endpoints = {
  feature: {
    list: API_ROUTES.FEATURE.LIST,
    detail: (id: string) => API_ROUTES.FEATURE.DETAIL(id),
  },
}

export const useFeatures = (params?: { pageNumber?: number; pageSize?: number }) =>
  useQuery({
    queryKey: ["feature", "list", params],
    queryFn: async () => apiClient.get<FeatureListResponse>(endpoints.feature.list),
    staleTime: 5 * 60 * 1000,
  })

export const useFeature = (id: string) =>
  useQuery({
    queryKey: ["feature", id],
    queryFn: async () => apiClient.get<Feature>(endpoints.feature.detail(id)),
    enabled: !!id,                         // guard dependent queries
  })

export const useUpdateFeature = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; body: Partial<Feature> }) =>
      apiClient.put<Feature>(endpoints.feature.detail(input.id), input.body),
    onSuccess: (data, { id }) => {
      queryClient.setQueryData(["feature", id], data)          // update cache…
      queryClient.invalidateQueries({ queryKey: ["feature", "list"] })  // …and refetch lists
    },
  })
}
```

**Rules**
- ✅ Stable, hierarchical `queryKey`s (`["feature", id]`, `["feature", "list", params]`).
- ✅ Set `staleTime` intentionally; use `enabled` to gate dependent queries.
- ✅ On mutation success, `setQueryData` for the entity and `invalidateQueries` for affected lists.
- ✅ Import hooks from the **specific file** (`@/queries/use-feature-queries`), not the barrel.
- ❌ `useEffect(() => { fetch(...) }, [])` in a component. ❌ `apiClient` calls inside components.

---

## The routes spine — `lib/routes.ts`

One file is the single source of truth for **UI paths and API paths**.

```ts
export const ROUTES = { FEATURE: { ROOT: "/feature", SETTINGS: "/feature/settings" } } as const
export const DYNAMIC_ROUTES = { FEATURE: { DETAIL: (id: string) => `/feature/${id}` } } as const
export const API_ROUTES = {
  FEATURE: { LIST: "/v3/features", DETAIL: (id: string) => `/v3/features/${id}` },
} as const
```

- ✅ Pages navigate with `ROUTES.*` / `DYNAMIC_ROUTES.*`; queries call `API_ROUTES.*`.
- ✅ `as const` so paths and generator signatures are literally typed.
- ❌ Hard-coded string paths (`router.push("/feature/" + id)`) or inline endpoint strings in a hook.

---

## Error handling

Errors are handled **centrally** by `ApiErrorProvider` (see
[`04`](./04-ui-shared-components-modals-toasts.md#toasts)). It creates the `QueryClient`, catches every
failed query/mutation, stores `lastError`, and either toasts (default) or runs your `onError`.

- ✅ Let errors bubble; the global handler fires automatically.
- ✅ Read state anywhere with `const { lastError, clearError } = useApiError()`.
- ✅ When a call needs its **own** error UI (inline message, custom modal), opt out per-call:

  ```ts
  useMutation({
    mutationFn: …,
    meta: { suppressGlobalError: true },   // skip the global handler for this call only
    onError: (e) => { /* custom handling */ },
  })
  ```
- ✅ For imperative flows, `extractApiError(error)` → `{ title, detail, errors?, status? }` to render
  precise messages:

  ```ts
  import { extractApiError, HttpStatusCode } from "@repo/api"
  try { await mutateAsync(input) }
  catch (e) {
    const { title, detail, status } = extractApiError(e)
    if (status === HttpStatusCode.BadRequest) { /* show validation */ }
  }
  ```
- ❌ A generic `onError: () => toast.error(...)` on individual queries — it double-handles what the global
  provider already does.

---

## Forms — react-hook-form + zod, always

The **zod schema is the single source of truth** for validation and the inferred TypeScript type.

```ts
// lib/schemas/feature-schema.ts
import { z } from "zod"
export const FeatureSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Enter a valid email").optional().or(z.literal("")),
})
export type FeatureFormData = z.infer<typeof FeatureSchema>
```

```tsx
// _components/feature-form.tsx
"use client"
import { useForm, FormProvider } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@repo/ui/components/ui/form"
import { Input } from "@repo/ui/components/ui/input"
import { FeatureSchema, type FeatureFormData } from "@/lib/schemas/feature-schema"

export function FeatureForm() {
  const form = useForm<FeatureFormData>({
    resolver: zodResolver(FeatureSchema),
    defaultValues: { name: "", email: "" },
  })
  const { mutateAsync } = useUpdateFeature()

  const onSubmit = form.handleSubmit(async (values) => { await mutateAsync({ …values }) })

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} className="space-y-4">
        <FormField control={form.control} name="name" render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl><Input {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
      </form>
    </FormProvider>
  )
}
```

- ✅ `zodResolver` + `Form*` primitives from `@repo/ui/components/ui/form`.
- ✅ Country/context-conditional rules → a **schema factory** (`createXSchema(country)`) returning a
  `z.object`.
- ✅ Input masking inside `field.onChange` (e.g. formatting a code as you type).
- ❌ Manual `useState` per field + hand-rolled validation. ❌ Validating in the submit handler instead of
  the schema.

---

## Server vs client boundaries

- ✅ `page.tsx`/`layout.tsx` are Server Components; interactivity lives in `_components/*-client.tsx`.
- ✅ Wrap any `useSearchParams` consumer in `<Suspense>`.
- ✅ Hydrate a client island from server data via an `initial…` prop, then keep it live with a query.
- ❌ Slapping `"use client"` on a route file just to use a hook — extract an island instead.

---

## UI & styling

- ✅ Compose from `@repo/ui` primitives (`components/ui/*`) and business components (`components/spenda-ui/*`).
- ✅ Tables via `SpendaDataTable` + a `DataTableManager` — never wire `@tanstack/react-table` in a feature.
- ✅ Icons from `@repo/ui/icons` only.
- ✅ Style with **token-backed utilities** (`bg-background`, `text-muted-foreground`, `border-border`,
  `text-primary`); class-merge with `cn` from `@repo/ui/utils`.
- ❌ Hard-coded hex/rgb. ❌ Importing `lucide-react` directly. ❌ A per-app `tailwind.config.js`
  (Tailwind v4 is CSS-first).

---

## Naming & structure quick reference

| Thing | Convention |
|---|---|
| Component files | kebab-case `.tsx` (`add-widget-dialog.tsx`) |
| Client islands | `*-client.tsx` |
| Query files | `use-<domain>-queries.ts` |
| Hooks | `use-<name>.ts(x)` |
| Types | `<domain>.ts` + `types/index.ts` barrel |
| Zod schemas | `lib/schemas/<domain>-schema.ts` |
| Path aliases | `@/*`, `@components/*`, `@lib/*`, `@types/*` |

---

## Deviations to avoid (seen in older code — don't copy)

These exist in parts of the codebase for historical reasons. The golden path is the opposite; new code
follows the golden path.

| ❌ Anti-pattern | ✅ Golden path |
|---|---|
| Every feature component dumped in a flat app-level `components/` | Colocate feature code in `app/**/_components/`; reserve `components/` for cross-feature |
| `page.tsx` marked `"use client"` and doing everything | Server route → `_components/*-client.tsx` island |
| Forms with manual `useState` + ad-hoc validation | `react-hook-form` + `zod` + `Form*` primitives |
| Importing `toast` from `sonner` | `toast` from `@repo/ui/components/ui/sonner` |
| Inline endpoint strings / hard-coded route strings | `API_ROUTES` / `ROUTES` from `lib/routes.ts` |
| Re-exporting everything through `queries/index.ts` | Import hooks from their specific file |

---

**Next:** [`06-scaffolding-checklist.md`](./06-scaffolding-checklist.md) — bootstrap a monorepo or app.
