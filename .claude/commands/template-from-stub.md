---
description: Author a reusable template from a structure stub + guidelines
argument-hint: <stub description or path, plus the guidelines to follow>
---

Use the **template-builder** agent to author a reusable template.

Request: $ARGUMENTS

Before generating, the agent should:
- Read the relevant existing stubs under `.claude/templates/` (backend vs. frontend) and treat their conventions as guidelines — folder layout, doc numbering, placeholder syntax, tone, and the README-as-index pattern.
- Ask for the stub or the guidelines if either is missing or ambiguous, rather than inventing them.
- Restate the goal, map the stub to output, apply the guidelines uniformly, and use consistent `{{PLACEHOLDER}}` tokens.

Finish by reporting the files created, the placeholders to fill in, and any assumptions or conflicts resolved.
