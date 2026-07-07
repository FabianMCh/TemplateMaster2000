---
description: Author a reusable template from a structure stub + guidelines
argument-hint: <stub description or path, plus the guidelines to follow>
---

Use the **template-builder** agent to author a reusable template.

Request: $ARGUMENTS

Before generating, the agent should:
- Read the relevant existing stubs under `.claude/templates/` (backend vs. frontend) and treat their conventions as guidelines — folder layout, doc numbering, placeholder syntax, tone, and the README-as-index pattern.
- Ask which template the user wants to apply: list all available templates found under `.claude/templates/backend/` and `.claude/templates/frontend/` (grouped by category) and have the user pick one before proceeding.
- Restate the goal, map the stub to output, apply the guidelines uniformly, and use consistent `{{PLACEHOLDER}}` tokens.

Finish by reporting the files created, the placeholders to fill in, and any assumptions or conflicts resolved.
