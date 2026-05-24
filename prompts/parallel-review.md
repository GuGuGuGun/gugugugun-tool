---
description: Run multiple read-only subagents in parallel to review current changes from different angles
argument-hint: "[review focus]"
---
Use the `subagent` tool with the `tasks` parameter to run a parallel review. Review focus: $ARGUMENTS

Suggested parallel tasks:
1. `reviewer`: Inspect the current git diff for logic bugs, security risks, error-handling gaps, and missing tests.
2. `reviewer`: Inspect modularity, single responsibility, maintainability, and documentation synchronization.
3. `scout`: Read-only trace of callers, test entry points, and compatibility risks affected by the current changes.

Requirements:
- Use `agentScope: "user"` by default.
- All tasks must be read-only.
- Merge the results under these sections: must fix, should improve, validation gaps, and follow-up plan.
