# 04 · Shared Components, Modals & Toasts

This is the "where does it live?" doc. Three questions it answers definitively: **where does a component
go, where does a modal go, and how do toasts work.**

---

## The decision, in one diagram

```
Does a SECOND app need this component?
│
├─ NO  → it stays in the app
│        ├─ used by ≥2 features in this app  →  app/  components/<group>/
│        └─ used by ONE feature only          →  app/<section>/<feature>/_components/
│
└─ YES → promote it to the shared library
         ├─ headless-ish primitive            →  @repo/ui/components/ui/
         └─ composed business component        →  @repo/ui/components/spenda-ui/
```

---

## Where components live

### Three homes, most-local first

| Scope | Location | Example |
|---|---|---|
| **Feature-local** | `app/<section>/<feature>/_components/` | a card, row, island, or modal only this feature uses |
| **App-shared** | `components/<group>/` (app root) | a component ≥2 features in this app share |
| **Cross-app** | `@repo/ui/components/{ui,spenda-ui}/` | a component ≥2 apps share |

**Default to the most local home** and promote outward only when a real second consumer appears. Do not
pre-emptively promote — a component with one caller belongs next to that caller.

### Naming & shape

- Files are **kebab-case** `.tsx` (`feature-card.tsx`, `add-widget-dialog.tsx`).
- A `"use client"` interactive island that hydrates a Server route is suffixed **`-client.tsx`**
  (`feature-client.tsx`) and typically seeds local state from an `initial…` prop.
- A group of related components can expose a barrel `index.ts` (e.g. a multi-step wizard folder).

### The promotion rule

> A component/util/hook moves into `@repo/ui` the moment a **second app** imports it. One app → keep it
> in the app. Two apps → promote it to `@repo/ui/components/spenda-ui` (or `components/ui` if it's a
> generic primitive) and delete the app-local copy.

This keeps `@repo/ui` free of one-off components while guaranteeing there's never a second, drifting copy
of anything genuinely shared.

---

## Where modals & dialogs live

Modals follow the **exact same three-home rule** as components — they're just components built on dialog
primitives.

### Build on the shared primitives

Never hand-roll overlay/focus/escape behaviour. Compose from `@repo/ui/components/ui/*`:

| Primitive | Use for |
|---|---|
| `dialog` | Standard centered modal |
| `alert-dialog` | Confirm/destructive actions (Cancel + Action) |
| `sheet` | Side panel / drawer-from-edge |
| `drawer` | Bottom sheet (mobile-friendly) |

### Placement

| The modal is… | It lives in… |
|---|---|
| used by one feature | that feature's `_components/` (e.g. `feature-modal.tsx`) |
| used by several features in one app | the app's `components/<group>/` |
| used by multiple apps | `@repo/ui/components/spenda-ui/` (e.g. `payment-modal`, `message-enumerator-modal`, `support-modal`, `account-settings-modal`, `server-error-modal`) |

### Modals are controlled, and owned by the feature that opens them

Every modal is a **controlled** component: it takes `open` and `onOpenChange` and holds **no** open/close
state of its own. The page/feature that triggers a modal owns that state and renders the modal in its own
tree. There is **no global modal registry / portal service** — a modal appears in the JSX of whatever
opens it.

```tsx
// inside a feature client island
const [open, setOpen] = useState(false)

<Button onClick={() => setOpen(true)}>Add widget</Button>

<AddWidgetDialog
  open={open}
  onOpenChange={(next) => {
    setOpen(next)
    if (!next) refetch()          // do side effects on close here
  }}
/>
```

```tsx
// _components/feature-modal.tsx
"use client"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@repo/ui/components/ui/dialog"

export function AddWidgetDialog({
  open, onOpenChange,
}: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add widget</DialogTitle></DialogHeader>
        {/* form (react-hook-form + zod) goes here */}
      </DialogContent>
    </Dialog>
  )
}
```

### The one exception: the shell-level error modal

The **only** modal mounted globally (not by a feature) is the server-error modal, wired once in the
provider tree. It reads the global error via `useApiError()` and renders app-wide:

```tsx
// components/providers.tsx  (excerpt)
function ProvidersInner({ children }: { children: React.ReactNode }) {
  const { lastError, clearError } = useApiError()
  return (
    <>
      {children}
      <ServerErrorModalClient lastError={lastError} clearError={clearError} />
    </>
  )
}
```

---

## Toasts

**One `Toaster`, one toast API, one place it's mounted.**

### Mount exactly one `<Toaster/>`, in the root layout

```tsx
// app/layout.tsx
import { Toaster } from "@repo/ui/components/ui/sonner"
// …
<body>
  <Toaster />
  <Providers>{children}</Providers>
</body>
```

The `@repo/ui` sonner wrapper is **not** raw sonner — it enforces the shared icon set (success/info/
warning/error/loading), theme, design tokens (`--normal-bg: var(--popover)`, `--border-radius:
var(--radius)`), and loads `sonner-overrides.css`. That's why there is exactly one, and why you never
import `sonner` directly.

### Fire toasts from the same wrapper

```ts
import { toast } from "@repo/ui/components/ui/sonner"

toast.success("Batch updated successfully")
toast.error(title, { description: detail })
toast.warning("Payment partially completed", { description: "…" })
toast.info("Authorization pending")
```

❌ `import { toast } from "sonner"` — bypasses the wrapper's icons/theme/tokens. Always use the
`@repo/ui` re-export.

### Who fires what

| Toast source | Fired by | Use for |
|---|---|---|
| **Automatic error toasts** | `ApiErrorProvider` (in `@repo/queries`) | Any uncaught `ApiError` from a query/mutation — no per-call wiring. |
| **Manual toasts** | your `toast.*` calls | Local **success** ("Saved"), **validation**, or **info** messages. |

Because API errors are handled centrally (see
[`05-conventions-and-patterns.md`](./05-conventions-and-patterns.md#error-handling)), **do not** add
`onError` toasts to individual queries. Reserve manual `toast` calls for success/validation/info.

> An app may choose to route server errors to the **shell error modal instead of the default toast** by
> passing `onError={() => {}}` to `ApiErrorProvider` (suppressing the default toast) and mounting
> `server-error-modal-client`. Both patterns are valid — pick one per app and be consistent.

---

## The app shell

Cross-app chrome (top bar, sidebar, layout frame) is shared, not rebuilt per app:

```tsx
import { Shell } from "@repo/ui/components/spenda-ui/shell"
```

`shell` / `shell-header` / `shell-sidebar` live in `@repo/ui/components/spenda-ui/`. A section
`layout.tsx` (Server Component) wraps its children in `<Shell>`, optionally passing flag-driven props.
Navigation config is data-driven via the shell's navigation helpers.

### Global-UI mounting map

| Global UI | Mounted where | Count |
|---|---|---|
| `<Toaster/>` | root `app/layout.tsx` (in `<body>`) | exactly 1 |
| `<Providers>` (Query + error context) | root `app/layout.tsx` | exactly 1 |
| `ServerErrorModalClient` | inside the provider tree, via `useApiError()` | exactly 1 |
| `<Shell>` | section `layout.tsx` | per section |

---

**Next:** [`05-conventions-and-patterns.md`](./05-conventions-and-patterns.md) — the golden-path coding
rules.
