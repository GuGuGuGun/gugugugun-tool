---
description: Run a worker-reviewer-worker loop for implementation, review, and focused fixes
argument-hint: "<task>"
---
Use the `subagent` tool with the `chain` parameter to execute this workflow. Task: $ARGUMENTS

Chain steps:
1. `worker`: Implement the smallest useful change and run relevant validation.
2. `reviewer`: Review the worker output and current changes. Use `{previous}` in the task.
3. `worker`: Apply the smallest focused fix for reviewer must-fix items. Use `{previous}` in the task.

Requirements:
- Use `agentScope: "user"` by default.
- Do not perform remote Git operations.
- If the reviewer reports no must-fix items, the final worker step should confirm no extra changes are needed and provide validation recommendations.
