---
description: Add a new app to an existing monorepo using the template's documented commands
argument-hint: <new app name>
---

Use the **template-builder** agent to add a new app to the current monorepo, following the
`.claude/templates/frontend/Next.js_monorepo/` docs (README Quickstart B and `06-scaffolding-checklist.md` section B).

New app name: $ARGUMENTS

The agent should:
- Run the template's documented command — `turbo gen workspace --copy` (copy an existing app in the repo) — then `pnpm install`.
- Set the app's `package.json` `name` and a **unique** dev port, then wire the six things every app needs: providers, `api-client`, `auth0`, `proxy.ts`, `routes.ts`, and `globals.css` (per checklist B).
- Prefer the exact commands written in the template docs over inventing its own, and avoid destructive commands.
- Confirm the commands with me before running anything that writes outside the current project.

Report which commands were run and what was created.
