---
description: Run multiple read-only subagents in parallel to research a codebase topic and summarize findings
argument-hint: "<topic>"
---
Use the `subagent` tool with the `tasks` parameter to research this topic in parallel: $ARGUMENTS

Suggested parallel tasks:
1. `scout`: Research source structure and core modules.
2. `scout`: Research tests, configuration, scripts, and documentation.
3. `planner`: Propose a follow-up implementation or refactoring path from the available context, read-only.

Requirements:
- Use `agentScope: "user"` by default.
- Do not modify files.
- Summarize key files, main findings, unresolved questions, and recommended next steps.
