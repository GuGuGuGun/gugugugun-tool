---
description: Run the full TDD subagent workflow: scout, plan, test, implement, review, and document
argument-hint: "<task>"
---
Use the `subagent` tool with the `chain` parameter to execute this workflow. Task: $ARGUMENTS

Chain steps:
1. `scout`: Find code, tests, docs, configuration, and risks relevant to the task.
2. `planner`: Create a concrete TDD implementation plan from the scout output and the original task. The task must include `{previous}`.
3. `tester`: Add or update one minimal failing test first, based on the planner output. The task must include `{previous}`.
4. `worker`: Implement the smallest useful change needed to make the test pass, based on tester and planner output. The task must include `{previous}`.
5. `reviewer`: Review the worker changes, test coverage, quality, and risks. The task must include `{previous}`.
6. `doc-writer`: If functionality, interfaces, configuration, or behavior changed, update relevant docs and development records. The task must include `{previous}`.

Requirements:
- Use `agentScope: "user"` by default.
- Do not perform any remote Git operations.
- If any step finds a requirement that is critical but unclear, stop expanding the implementation scope and ask the user for confirmation.
- Final response to the user must summarize what changed, why it changed, affected areas, and validation results.
