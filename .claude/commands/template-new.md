---
description: Bootstrap a new monorepo from the Next.js_monorepo template
argument-hint: <new monorepo name>
---

Use the **template-builder** agent to bootstrap a brand-new monorepo, following the
`.claude/templates/frontend/Next.js_monorepo/` docs (README Quickstart A and `06-scaffolding-checklist.md`).

Monorepo name: $ARGUMENTS

The agent should:
- Run the template's documented bootstrap command — `pnpm dlx create-turbo@latest <name>` (choose pnpm) — then `pnpm install`.
- Follow the scaffolding checklist to add and verify the shared packages (`typescript-config`, `eslint-config`, `tailwind-config`, `api`, `queries`, `ui`) and brand the tokens.
- Prefer the exact commands written in the template docs over inventing its own, and avoid destructive commands.
- Confirm the commands with me before running anything that writes outside the current project.

Report which commands were run and what was created.
