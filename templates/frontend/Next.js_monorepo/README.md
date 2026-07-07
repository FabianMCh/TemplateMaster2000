# Spenda Architecture & App Template

This folder is the **practical, prescriptive "way of working"** for building apps in a Spenda-style
monorepo. It exists so that any developer — or AI agent — can **spin up a new monorepo, or add a new
app to an existing one, quickly and consistently**, without re-deriving conventions each time.

It is deliberately **domain-neutral**: it describes _structure and patterns_, not any specific product.
Examples use a generic `feature` / `widget` domain.

> The repo root `../../ARCHITECTURE.md` is the **conceptual** overview (what a monorepo is, why
> Turborepo/pnpm, the packages-vs-apps mental model). **This folder is the executable companion**: exact
> folders and file conventions, plus the generator commands that bootstrap them. Read the root doc first
> if the concepts are new; read these docs to actually build.

---

## The documents

| # | Doc | Read it when you want to… |
|---|-----|---------------------------|
| — | [`README.md`](./README.md) | Get oriented (you are here). |
| 01 | [`01-monorepo-architecture.md`](./01-monorepo-architecture.md) | Understand the layered model: root tooling, the packages layer, the app layer, and how they depend on each other. |
| 02 | [`02-app-anatomy.md`](./02-app-anatomy.md) | Know exactly what folders an app has and what goes in each (`app/ · components/ · queries/ · lib/ · hooks/ · types/ · providers/`), routing, providers, config. |
| 03 | [`03-shared-packages.md`](./03-shared-packages.md) | Consume the shared packages correctly (`@repo/ui`, `@repo/api`, `@repo/queries`, `@repo/tailwind-config`, config packages). |
| 04 | [`04-ui-shared-components-modals-toasts.md`](./04-ui-shared-components-modals-toasts.md) | Decide where a component/modal/toast lives, and how to mount global UI (shell, `Toaster`, error modal). |
| 05 | [`05-conventions-and-patterns.md`](./05-conventions-and-patterns.md) | Follow the golden-path coding rules (data fetching, routes spine, forms, errors) with ✅/❌ examples. |
| 06 | [`06-scaffolding-checklist.md`](./06-scaffolding-checklist.md) | Actually bootstrap a new monorepo or a new app, step by step. |

To actually bootstrap, use the generator commands in [Quickstart A/B](#quickstart-a--spin-up-a-new-monorepo) below, then follow [`06-scaffolding-checklist.md`](./06-scaffolding-checklist.md).

---

## The stack in one breath

**pnpm workspaces** + **Turborepo** · **Next.js (App Router) + React 19** · **TypeScript (strict)** ·
**TanStack Query v5** for all data · **`@repo/ui`** (shadcn/Radix + Tailwind v4) for all UI ·
**react-hook-form + zod** for all forms · **Auth0** at the edge · **sonner** for toasts ·
secrets via **`.env.tpl` + 1Password `op inject`**.

---

## Quickstart A — spin up a new monorepo

```bash
# 1. Generate the Turborepo skeleton (choose pnpm when prompted)
pnpm dlx create-turbo@latest my-new-monorepo
cd my-new-monorepo

# 2. Install & boot
pnpm install
pnpm env:pull      # populate .env files from 1Password (see 06-scaffolding-checklist)
pnpm dev           # turbo runs every app+package
```

`create-turbo` gives you the root tooling (`turbo.json`, `pnpm-workspace.yaml`) and a starter app.
On top of it you add the shared packages (`typescript-config`, `eslint-config`, `tailwind-config`,
`api`, `queries`, `ui`) and brand the tokens. See
[`06-scaffolding-checklist.md`](./06-scaffolding-checklist.md#a--fresh-monorepo).

## Quickstart B — add a new app to an existing monorepo

```bash
# 1. Generate a new app by copying an existing one in the repo
turbo gen workspace --copy

# 2. Rename it (package.json "name", unique dev port), then register + install
pnpm install
```

Then wire the six things every app needs: providers, `api-client`, `auth0`, `proxy.ts`, `routes.ts`,
and `globals.css`. Full list in
[`06-scaffolding-checklist.md`](./06-scaffolding-checklist.md#b--new-app-in-an-existing-monorepo).

---

## The 10 rules, at a glance

1. **Shared first.** Reach for `@repo/ui` / `@repo/queries` before building anything from scratch.
2. **Server-first routing.** `page.tsx`/`layout.tsx` are Server Components; interactivity goes in
   `"use client"` islands under `_components/`.
3. **Colocate by feature.** Feature code lives in `_components/` next to its route; only truly
   cross-feature code goes in the app-level `components/`.
4. **Three-layer data.** `@repo/api` → `@repo/queries`/`queries/` hooks → components. Never `fetch` or
   `useEffect` for data in a component.
5. **One routing spine.** `lib/routes.ts` exports `ROUTES` / `DYNAMIC_ROUTES` / `API_ROUTES`; everything
   references it.
6. **Errors are centralized.** `ApiErrorProvider` handles them; opt a call out with
   `meta: { suppressGlobalError: true }`.
7. **Forms = react-hook-form + zod.** Always. The zod schema is the source of truth.
8. **Tables via `SpendaDataTable`.** Never wire `@tanstack/react-table` directly in a feature.
9. **One `Toaster`, one toast API.** `toast.*` from `@repo/ui`'s sonner wrapper — never import `sonner`.
10. **Tokens, not hex.** Style with Tailwind v4 utilities backed by `@repo/tailwind-config` tokens.

See [`05-conventions-and-patterns.md`](./05-conventions-and-patterns.md) for each rule with examples.
