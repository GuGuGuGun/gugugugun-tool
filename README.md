# @gugugugun/pi-tool

[中文](#中文) | [English](#english)

<a id="中文"></a>

## 中文

GuGuGuGun-tool 是一个面向 Pi Coding Agent 的本地扩展包，将中文 Todo 管理、多 agent 任务归属、subagent 委派和智能编排集中在同一个 Pi package 中。它既可以作为轻量任务看板，也可以作为主 agent 调用专业 subagent 的统一入口。

## 核心能力

### Todo 管理

- 提供 `todo` 工具，支持 `create`、`update`、`complete`、`delete`、`clear`、`list`、`get`。
- 提供 `/todos` 命令，支持 `all`、`active`、`completed`、`blocked` 过滤查看。
- 在编辑器上方展示当前会话分支的紧凑任务叠加层。
- 通过 `activeForm` 同步当前活动 spinner，展示“正在做什么”。
- 支持 `agentId`、`agentRole` 标记任务归属，便于主 agent 与多个 subagent 协作。
- 支持 `blockedBy` 依赖联动：依赖未完成时自动进入 `blocked`，依赖完成后自动回到 `pending`。

### Subagent 委派

- 提供 `subagent` 工具，支持三种执行模式：
  - `single`：调用单个 agent。
  - `parallel`：并行调用多个 agent，并支持并发上限。
  - `chain`：链式调用多个 agent，后续任务可通过 `{previous}` 使用前一步输出。
- 内置 agents：`scout`、`planner`、`tester`、`worker`、`reviewer`、`doc-writer`。
- 支持 agent scope：`user`、`project`、`both`。
- 支持项目级 `.pi/agents/*.md`，默认在执行项目级 agent 前提示确认。
- 支持增强 frontmatter：`permissionMode`、`maxTurns`、`memory`、`background`、`isolation`、`outputContract`。
- 支持项目级持久记忆：`memory: project` 会读取 `.pi/subagents/memory/<agent>.md`。
- 支持后台任务：`background: true` 的 agent 会快速返回运行记录。
- 支持 worktree 隔离：`isolation: worktree` 会在 `.pi/subagents/worktrees/<runId>` 准备独立工作区，并优先使用 `git worktree add --detach`。
- 提供 `/subagents` 命令，用于查看当前会话分支中的 subagent 运行记录、输出、工具调用、后台状态和隔离工作区。

### 智能编排

- 提供 `agent_orchestrator` 工具，按任务目标和约束自动生成可解释的 subagent 委派计划。
- 支持目标：`research`、`plan`、`implement`、`review`、`test`、`document`、`auto`。
- 支持执行形态：`single`、`parallel`、`chain`、`auto`。
- 显式参数优先：
  - `preferredAgents` 不存在会失败。
  - `blockedAgents` 会严格排除。
  - `execution` 会严格决定执行形态。
  - `requiresTdd` 会覆盖自动判断。
- 代码实现类任务默认走 TDD 风格链路：`scout -> planner -> tester -> worker -> reviewer -> doc-writer`。
- 支持 `dryRun` 只预览计划，不执行 subagent。

### 控制面板与配置

- 提供 `/GuGuGuGun-tool` 控制面板，可在 Pi TUI 内启停 Todo、Subagent 与内置 prompts。
- 支持配置默认 agent scope、项目级 agent 确认、parallel 最大任务数、实际并发数。
- 控制面板配置会写入当前会话分支 custom entry，并同步保存到用户级配置文件。
- 默认用户级配置文件：`~/.pi/agent/gugugugun-tool/config.json`。

## 安装与试用

本地试用：

```bash
pi -e D:/pi/myself/package/gugugugun-tool
```

安装到 Pi 全局配置：

```bash
pi install D:/pi/myself/package/gugugugun-tool
```

> 远端仓库、发布与 Release 操作请按项目流程手动处理，本包文档仅覆盖本地试用与本地安装。

## 环境变量

环境变量用于启动默认值。用户级持久化配置会覆盖环境变量默认值，当前会话分支配置会继续覆盖用户级配置。未设置时默认同时启用 Todo 和 Subagent。

| 环境变量 | 默认值 | 说明 |
|---|---:|---|
| `GUGUGUGUN_TOOL_TODO` | `true` | 是否注册 `todo` 工具与 `/todos` 命令 |
| `GUGUGUGUN_TOOL_SUBAGENT` | `true` | 是否注册 `subagent` 与 `agent_orchestrator` 工具 |
| `GUGUGUGUN_TOOL_SUBAGENT_MAX_PARALLEL_TASKS` | `8` | 单次 parallel 最大任务数 |
| `GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY` | `4` | parallel 实际并发数，不会超过最大任务数 |
| `GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE` | `user` | 默认 agent scope：`user`、`project`、`both` |
| `GUGUGUGUN_TOOL_SUBAGENT_CONFIRM_PROJECT_AGENTS` | `true` | 是否在运行项目级 agents 前要求确认 |
| `GUGUGUGUN_TOOL_SUBAGENT_PROMPTS` | `true` | 是否注册内置 prompts 目录 |
| `GUGUGUGUN_TOOL_CONFIG_PATH` | `~/.pi/agent/gugugugun-tool/config.json` | 用户级配置持久化文件路径 |

布尔值支持：`true/false`、`yes/no`、`on/off`、`1/0`、`enable/disable`。

只启用 Todo，关闭 Subagent：

```bash
GUGUGUGUN_TOOL_SUBAGENT=off pi -e D:/pi/myself/package/gugugugun-tool
```

启用项目级 agents，并将并发调整为 6：

```bash
GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE=both \
GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY=6 \
pi -e D:/pi/myself/package/gugugugun-tool
```

## 使用示例

### 创建 Todo

```json
{
  "action": "create",
  "title": "实现状态机",
  "description": "先补充测试，再实现最小状态迁移逻辑。",
  "activeForm": "正在拆分状态机与 UI 层",
  "priority": "high"
}
```

### 查看 Todo

```text
/todos
/todos active
/todos completed
/todos blocked
```

### 调用单个 subagent

```json
{
  "agent": "scout",
  "task": "侦察当前项目的测试入口和核心模块",
  "agentScope": "user"
}
```

### 并行调用 subagent

```json
{
  "tasks": [
    { "agent": "reviewer", "task": "审查代码质量和边界条件" },
    { "agent": "doc-writer", "task": "检查是否需要同步文档" }
  ],
  "agentScope": "user"
}
```

### 链式调用 subagent

```json
{
  "chain": [
    { "agent": "scout", "task": "侦察相关代码" },
    { "agent": "planner", "task": "基于侦察结果制定 TDD 计划：{previous}" },
    { "agent": "tester", "task": "基于计划先补充失败测试：{previous}" }
  ],
  "agentScope": "user"
}
```

### 智能编排

```json
{
  "task": "实现登录 API 并补充核心业务逻辑测试",
  "goal": "implement",
  "execution": "auto",
  "taskType": "code",
  "agentScope": "user"
}
```

### 只预览编排计划

```json
{
  "task": "评估支付模块改造方案",
  "goal": "plan",
  "execution": "parallel",
  "preferredAgents": ["scout", "planner", "reviewer"],
  "dryRun": true
}
```

## 状态与数据位置

- Todo 状态存放在 `todo` tool result details 中，会随当前会话分支重放，不写入外部持久化文件。
- Subagent 运行记录存放在 `subagent` tool result details 的 `runs` 字段中，会随当前会话分支重放。
- 用户级配置默认位置：`~/.pi/agent/gugugugun-tool/config.json`。
- 项目级 subagent 记忆文件：`.pi/subagents/memory/<agent>.md`。
- worktree 隔离工作区：`.pi/subagents/worktrees/<runId>`。

## 项目结构

```text
.
├── index.ts                  # Pi 扩展入口，注册 Todo、命令、面板与 subagent 功能
├── src/
│   ├── action-parser.ts       # Todo 参数解析
│   ├── activity.ts            # 当前活动 spinner 与状态栏
│   ├── config.ts              # 环境变量、用户级配置与运行时配置
│   ├── formatter.ts           # Todo 展示格式化
│   ├── overlay.ts             # 编辑器上方 Todo 叠加层
│   ├── panel.ts               # /GuGuGuGun-tool 控制面板
│   ├── reducer.ts             # Todo 状态机
│   └── subagent/              # agent 发现、运行时、检视与智能编排
├── agents/                    # 内置 subagent 定义
├── prompts/                   # 内置 prompt 模板
├── tests/                     # Vitest 测试
└── docs/                      # 测试说明与开发记录
```

## 开发与验证

安装依赖：

```bash
npm install
```

常用验证命令：

```bash
PYTHONIOENCODING=utf-8 conda run -n mix npm test
PYTHONIOENCODING=utf-8 conda run -n mix npm run typecheck
PYTHONIOENCODING=utf-8 conda run -n mix npm pack --dry-run
```

当前验证结果：

```text
Test Files  12 passed
Tests       45 passed
Typecheck   passed
npm pack --dry-run package size 47.1 kB
```

## 兼容性说明

如果 Pi 已加载其他同名 `subagent` 或 `agent_orchestrator` 工具，本包会在运行期跳过对应内置工具注册，避免同名工具冲突；内置 prompts 可按配置继续注册。关闭 `todo` 后，已有叠加层和 spinner 状态仍会保留展示，但 Agent 不再能调用 `todo` 工具。

## 作者

GuGuGuGun

---

<a id="english"></a>

## English

GuGuGuGun-tool is a local Pi Coding Agent package that combines Chinese Todo management, multi-agent task ownership, subagent delegation, and intelligent orchestration in one extension. It can be used as a lightweight task board and as the unified entry point for the main agent to delegate work to specialized subagents.

## Core Features

### Todo Management

- Provides the `todo` tool with `create`, `update`, `complete`, `delete`, `clear`, `list`, and `get` actions.
- Provides the `/todos` command with `all`, `active`, `completed`, and `blocked` filters.
- Shows a compact task overlay above the editor for the current session branch.
- Uses `activeForm` to update the current activity spinner and explain what is being worked on.
- Supports `agentId` and `agentRole` for task ownership across the main agent and multiple subagents.
- Supports dependency linking through `blockedBy`: a task becomes `blocked` when dependencies are incomplete and returns to `pending` when they are completed.

### Subagent Delegation

- Provides the `subagent` tool with three execution modes:
  - `single`: invoke one agent.
  - `parallel`: invoke multiple agents in parallel with concurrency limits.
  - `chain`: invoke agents sequentially, where later steps can use `{previous}` from earlier output.
- Built-in agents: `scout`, `planner`, `tester`, `worker`, `reviewer`, and `doc-writer`.
- Supports agent scopes: `user`, `project`, and `both`.
- Supports project-local `.pi/agents/*.md`; project agents require confirmation by default.
- Supports enhanced frontmatter fields: `permissionMode`, `maxTurns`, `memory`, `background`, `isolation`, and `outputContract`.
- Supports project memory: `memory: project` reads `.pi/subagents/memory/<agent>.md`.
- Supports background agents: `background: true` returns a run record quickly.
- Supports worktree isolation: `isolation: worktree` prepares `.pi/subagents/worktrees/<runId>` and prefers `git worktree add --detach`.
- Provides `/subagents` to inspect subagent runs, outputs, tool calls, background status, and isolated workspaces for the current session branch.

### Intelligent Orchestration

- Provides the `agent_orchestrator` tool to generate explainable subagent delegation plans from the task goal and constraints.
- Supported goals: `research`, `plan`, `implement`, `review`, `test`, `document`, and `auto`.
- Supported execution modes: `single`, `parallel`, `chain`, and `auto`.
- Explicit parameters take precedence:
  - Missing `preferredAgents` fail fast.
  - `blockedAgents` are strictly excluded.
  - `execution` strictly controls the execution shape.
  - `requiresTdd` overrides automatic inference.
- Code implementation tasks default to a TDD-style chain: `scout -> planner -> tester -> worker -> reviewer -> doc-writer`.
- Supports `dryRun` to preview the plan without running subagents.

### Control Panel and Configuration

- Provides the `/GuGuGuGun-tool` control panel to enable or disable Todo, Subagent, and built-in prompts from the Pi TUI.
- Supports default agent scope, project-agent confirmation, maximum parallel task count, and actual concurrency.
- Panel changes are written to the current session branch custom entry and also saved to a user-level config file.
- Default user-level config file: `~/.pi/agent/gugugugun-tool/config.json`.

## Installation and Local Trial

Run locally:

```bash
pi -e D:/pi/myself/package/gugugugun-tool
```

Install into the global Pi configuration:

```bash
pi install D:/pi/myself/package/gugugugun-tool
```

> Remote repository, release, and publishing operations should be handled manually according to the project workflow. This README only covers local trial and local installation.

## Environment Variables

Environment variables define startup defaults. User-level persisted configuration overrides environment defaults, and the current session branch configuration overrides user-level configuration. By default, both Todo and Subagent are enabled.

| Variable | Default | Description |
|---|---:|---|
| `GUGUGUGUN_TOOL_TODO` | `true` | Whether to register the `todo` tool and `/todos` command |
| `GUGUGUGUN_TOOL_SUBAGENT` | `true` | Whether to register the `subagent` and `agent_orchestrator` tools |
| `GUGUGUGUN_TOOL_SUBAGENT_MAX_PARALLEL_TASKS` | `8` | Maximum number of tasks in one parallel call |
| `GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY` | `4` | Actual parallel concurrency, capped by the maximum task count |
| `GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE` | `user` | Default agent scope: `user`, `project`, or `both` |
| `GUGUGUGUN_TOOL_SUBAGENT_CONFIRM_PROJECT_AGENTS` | `true` | Whether project-local agents require confirmation before execution |
| `GUGUGUGUN_TOOL_SUBAGENT_PROMPTS` | `true` | Whether to register built-in prompt templates |
| `GUGUGUGUN_TOOL_CONFIG_PATH` | `~/.pi/agent/gugugugun-tool/config.json` | User-level config persistence path |

Accepted boolean values: `true/false`, `yes/no`, `on/off`, `1/0`, and `enable/disable`.

Enable Todo only and disable Subagent:

```bash
GUGUGUGUN_TOOL_SUBAGENT=off pi -e D:/pi/myself/package/gugugugun-tool
```

Enable project-local agents and set concurrency to 6:

```bash
GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE=both \
GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY=6 \
pi -e D:/pi/myself/package/gugugugun-tool
```

## Usage Examples

### Create a Todo

```json
{
  "action": "create",
  "title": "Implement state machine",
  "description": "Add tests first, then implement the minimal state transition logic.",
  "activeForm": "Splitting the state machine and UI layer",
  "priority": "high"
}
```

### List Todos

```text
/todos
/todos active
/todos completed
/todos blocked
```

### Invoke a Single Subagent

```json
{
  "agent": "scout",
  "task": "Inspect the current project test entry points and core modules",
  "agentScope": "user"
}
```

### Invoke Subagents in Parallel

```json
{
  "tasks": [
    { "agent": "reviewer", "task": "Review code quality and edge cases" },
    { "agent": "doc-writer", "task": "Check whether documentation needs updates" }
  ],
  "agentScope": "user"
}
```

### Invoke Subagents in a Chain

```json
{
  "chain": [
    { "agent": "scout", "task": "Inspect related code" },
    { "agent": "planner", "task": "Create a TDD plan from the inspection result: {previous}" },
    { "agent": "tester", "task": "Add failing tests from the plan first: {previous}" }
  ],
  "agentScope": "user"
}
```

### Intelligent Orchestration

```json
{
  "task": "Implement the login API and add core business-logic tests",
  "goal": "implement",
  "execution": "auto",
  "taskType": "code",
  "agentScope": "user"
}
```

### Preview an Orchestration Plan Only

```json
{
  "task": "Evaluate a payment module refactor plan",
  "goal": "plan",
  "execution": "parallel",
  "preferredAgents": ["scout", "planner", "reviewer"],
  "dryRun": true
}
```

## State and Data Locations

- Todo state is stored in `todo` tool result details and is replayed with the current session branch. It is not written to an external persistence file.
- Subagent run records are stored in the `runs` field of `subagent` tool result details and are replayed with the current session branch.
- Default user-level config: `~/.pi/agent/gugugugun-tool/config.json`.
- Project-local subagent memory files: `.pi/subagents/memory/<agent>.md`.
- Worktree-isolated workspaces: `.pi/subagents/worktrees/<runId>`.

## Project Structure

```text
.
├── index.ts                  # Pi extension entry; registers Todo, commands, panel, and subagent features
├── src/
│   ├── action-parser.ts       # Todo parameter parsing
│   ├── activity.ts            # Current activity spinner and status line
│   ├── config.ts              # Environment variables, user-level config, and runtime config
│   ├── formatter.ts           # Todo display formatting
│   ├── overlay.ts             # Todo overlay above the editor
│   ├── panel.ts               # /GuGuGuGun-tool control panel
│   ├── reducer.ts             # Todo state machine
│   └── subagent/              # Agent discovery, runtime, inspector, and orchestration
├── agents/                    # Built-in subagent definitions
├── prompts/                   # Built-in prompt templates
├── tests/                     # Vitest tests
└── docs/                      # Testing notes and development log
```

## Development and Verification

Install dependencies:

```bash
npm install
```

Common verification commands:

```bash
PYTHONIOENCODING=utf-8 conda run -n mix npm test
PYTHONIOENCODING=utf-8 conda run -n mix npm run typecheck
PYTHONIOENCODING=utf-8 conda run -n mix npm pack --dry-run
```

Current verification result:

```text
Test Files  12 passed
Tests       45 passed
Typecheck   passed
npm pack --dry-run package size 47.1 kB
```

## Compatibility Notes

If Pi has already loaded another tool named `subagent` or `agent_orchestrator`, this package skips registration of the corresponding built-in tool at runtime to avoid name conflicts. Built-in prompts can still be registered according to configuration. If `todo` is disabled, existing overlay and spinner state can remain visible, but the agent can no longer call the `todo` tool.

## Author

GuGuGuGun
