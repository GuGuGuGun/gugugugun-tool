---
description: Run read-only subagents to inspect the codebase and produce an implementation plan
argument-hint: "<task>"
---
Use the `subagent` tool with the `chain` parameter to execute this read-only workflow. Task: $ARGUMENTS

Chain steps:
1. `scout`: Locate relevant code, tests, configuration, and documentation, then return compressed context.
2. `planner`: Create an actionable implementation plan from the scout output and the original task. Use `{previous}` to reference the previous step.

Requirements:
- Use `agentScope: "user"` by default.
- Do not modify any files.
- Any uncertainty that affects architecture, interfaces, compatibility, or user experience must be listed as a question for confirmation.
