# 开发记录

## Phase 1：设计确认与项目骨架

- 阶段目标：确认 todo extension 的 package 形态、功能边界和轻量化约束。
- 核心变更：确定包名 `@gugugugun/pi-todo`、目录 `D:/pi/myself/package/gugugugun-todo`、中文单语言、会话分支级状态、轻量模块化结构。
- 影响范围：后续实现将以 Pi package 形式加载，状态不写入外部文件。
- 测试或验证结果：已创建 `package.json`、`tsconfig.json`、测试目录和源码目录。
- 遗留问题或后续计划：需要接入 Pi 真实运行环境做交互验证。

## Phase 2：核心状态机与展示测试

- 阶段目标：按 TDD 验证状态管理、依赖联动和展示格式。
- 核心变更：新增 reducer 与 formatter 测试，覆盖创建、自动阻塞、依赖完成后解除阻塞、循环依赖、删除保护、clear 语义、overlay 与 `/todos active` 输出。
- 影响范围：锁定核心业务行为，避免后续扩展破坏轻量状态机。
- 测试或验证结果：`npm test` 通过，8 个测试全部通过。
- 遗留问题或后续计划：后续可补充 Pi runtime 级集成测试。

## Phase 3：扩展注册与实时叠加层

- 阶段目标：接入 Pi extension API，提供可用的 `todo` tool、`/todos` 命令和 aboveEditor widget。
- 核心变更：新增 `index.ts` 注册扩展；新增 `src/overlay.ts` 使用 `ctx.ui.setWidget(..., { placement: "aboveEditor" })` 刷新叠加层；会话启动和分支树变化时从 tool result details 重建状态。
- 影响范围：Agent 可通过 `todo` 管理任务，用户可通过 `/todos` 查看当前分支任务，编辑器上方会实时显示待办概览。
- 测试或验证结果：`npm test` 通过；`npm run typecheck` 通过。
- 遗留问题或后续计划：建议使用 `pi -e D:/pi/myself/package/gugugugun-todo` 手动验证真实 TUI 展示。

## Phase 4：轻量化校验与打包检查

- 阶段目标：继续压缩入口职责，补齐参数解析测试，并确认发布包体积。
- 核心变更：将 tool 参数解析拆到 `src/action-parser.ts`；修正 `clear + purgeDeleted` 语义，使本次清理产生的 tombstone 也会被物理移除；错误 details 使用 `invalid` action，避免伪装为 `list`。
- 影响范围：入口文件更聚焦注册逻辑，参数错误和 purge 行为更明确。
- 测试或验证结果：`npm test` 通过，3 个测试文件共 11 个测试；`npm run typecheck` 通过；`npm pack --dry-run` 显示包体积约 8.4 kB。
- 遗留问题或后续计划：仍需真实 Pi TUI 运行验证。

## Phase 5：任务引导与 overlay 生命周期增强

- 阶段目标：补齐与 `@juicesharp/rpiv-todo` 对比后确认的四项改进：更强任务使用引导、`session_compact`/`agent_start` 生命周期、已完成任务隐藏和活跃任务优先展示、overlay 生命周期测试。
- 核心变更：增强 `promptGuidelines`；新增 `TodoOverlay` 管理已完成任务跨轮隐藏；在 `session_start`、`session_tree`、`session_compact` 重建状态并重置隐藏记录；在 `session_shutdown` 清理 widget；叠加层截断时优先保留未完成任务并显示隐藏汇总。
- 影响范围：Agent 更容易在复杂任务中主动使用 `todo`；用户看到的叠加层更聚焦当前未完成工作；会话压缩、切树、重载时展示状态更可靠。
- 测试或验证结果：新增 `tests/overlay.test.ts`，覆盖截断优先级、`agent_start` 后隐藏上一轮已完成任务、重建状态后恢复显示；`npm test` 通过，4 个测试文件共 14 个测试；`npm run typecheck` 通过。
- 遗留问题或后续计划：仍需在真实 Pi TUI 中手动验证 `agent_start` 与 `session_compact` 事件触发时机是否完全符合预期。

## Phase 6：参考 TodoWrite 增加当前活动 spinner

- 阶段目标：参考 `learn-claude-code/s05_todo_write` 的计划先行与 `activeForm` 设计，让 UI spinner 能展示当前正在做什么。
- 核心变更：新增 `activeForm` 字段和 `src/activity.ts`；todo 工具参数支持 `activeForm`；在 `session_start`、`agent_start`、`agent_end`、工具执行后同步 working indicator、working message 和状态栏；版本提升到 `0.3.0`。
- 影响范围：Agent 执行任务时可通过 `in_progress + activeForm` 明确当前动作，用户能在 Pi 工作指示器中看到“正在做：...”文案；原有 overlay、依赖和分支重放逻辑保持兼容。
- 测试或验证结果：新增 `tests/activity.test.ts` 覆盖 activeForm 优先、标题回退和无进行中任务隐藏；`npm test` 通过，5 个测试文件共 17 个测试；`npm run typecheck` 通过。
- 遗留问题或后续计划：仍需在真实 Pi TUI 中手动验证 working message 与第三方 working indicator 扩展同时启用时的覆盖顺序。

## Phase 7：多 agent 任务归属适配

- 阶段目标：适配 subagent 与多 agent 并行协作，让任务可标记归属、可按 agent 查询，并在 overlay 与 spinner 中清晰显示。
- 核心变更：新增 `agentId`、`agentRole` 字段；`create/update/list/clear` 支持 agent 归属参数；overlay、`/todos` 和当前活动 spinner 显示 agent 标签；多个 `in_progress` 任务会合并展示；版本提升到 `0.4.0`。
- 影响范围：subagent 可创建自己的任务并用 `list + agentId` 查询，主 agent 能在同一会话分支中区分 scout、tester、worker、reviewer 等并行任务。
- 测试或验证结果：新增 `tests/multi-agent.test.ts`，覆盖归属保存、按 agentId 列表过滤、多活动合并提示和展示标签；`npm test` 通过，6 个测试文件共 21 个测试；`npm run typecheck` 通过。
- 遗留问题或后续计划：真实多 subagent 并发写入仍依赖 Pi 工具调用顺序；后续可进一步增加 session/chain 级命名空间或冲突检测。

## Phase 8：合并 subagent 并形成 GuGuGuGun-tool

- 阶段目标：把独立 subagent extension 合并进 GuGuGuGun todo 插件，形成新的 `@gugugugun/pi-tool`，并支持 todo、subagent 独立开关与配置。
- 核心变更：包名调整为 `@gugugugun/pi-tool`，版本提升到 `0.5.0`；新增 `src/config.ts` 读取环境变量；新增 `src/subagent/*`、`agents/*`、`prompts/*`；入口根据配置按需注册 `todo` 与 `subagent`；subagent 支持默认 agentScope、项目 agent 确认、prompt 注册、parallel 上限与并发上限配置。
- 影响范围：原 todo 功能默认保持启用；subagent 默认启用并提供内置 agents/prompts；可通过环境变量关闭任一能力，或调整 subagent 的安全与并发策略。
- 测试或验证结果：新增 `tests/config.test.ts` 覆盖默认配置、开关、scope、项目确认、prompt 注册、非法值回退和并发钳制；`npm test` 通过，7 个测试文件共 25 个测试；`npm run typecheck` 通过；`npm pack --dry-run` 显示包体积约 29.6 kB。
- 遗留问题或后续计划：尚未在真实 Pi TUI 中手动验证两个工具同时启用时的完整交互；旧包目录名仍为 `gugugugun-todo`，后续可在不影响本地引用的前提下迁移目录名。

## Phase 9：新增 /GuGuGuGun-tool 控制面板

- 阶段目标：参考 Pi `/tools` 与 pruner 类控制面板形式，在 Pi Agent 中通过 `/GuGuGuGun-tool` 打开 GuGuGuGun-tool 控制面板，支持 todo/subagent 启停与 subagent 配置调整。
- 核心变更：新增 `src/panel.ts` 注册 `/GuGuGuGun-tool` 命令；基于 `SettingsList` 提供配置面板；配置变更写入 `gugugugun-tool-config` custom entry 并按会话分支恢复；通过 `pi.setActiveTools()` 即时启停 `todo`、`subagent`；`src/config.ts` 新增面板配置项生成、补丁应用和并发钳制逻辑；版本提升到 `0.6.0`。
- 影响范围：用户可在 Pi TUI 内直接管理 GuGuGuGun-tool，而不必重启进程修改环境变量；prompt 注册项变更仍需 `/reload` 后完全生效；todo UI 状态与 subagent 默认执行策略会根据面板配置动态更新。
- 测试或验证结果：新增 `tests/panel-state.test.ts` 覆盖 SettingsList 配置项、布尔/枚举/数值变更、并发钳制和非法输入保护；`npm test` 通过，8 个测试文件共 29 个测试；`npm run typecheck` 通过；`npm pack --dry-run` 显示包体积约 32.9 kB。
- 遗留问题或后续计划：尚未在真实 Pi TUI 中手动验证 `/GuGuGuGun-tool` 面板的键盘交互；动态关闭内置 prompts 不能反向注销已发现资源，需要 `/reload` 完成资源刷新。

## Phase 10：兼容外部 subagent 扩展

- 阶段目标：修复同时加载本包与全局 `subagent` 扩展时，Pi 因同名工具注册冲突而启动失败的问题。
- 核心变更：`registerSubagentFeature` 在注册工具前检查 `pi.getAllTools()`；若已有 `subagent` 工具则跳过本包内置工具注册，但仍按配置注册内置 prompts；新增 subagent 注册行为测试；版本提升到 `0.6.1`。
- 影响范围：继续保留独立 `subagent` 扩展的用户可正常加载 `@gugugugun/pi-tool`；未安装外部同名工具时，本包仍会注册内置 `subagent`。
- 测试或验证结果：`PYTHONIOENCODING=utf-8 conda run -n mix npm test -- tests/subagent-registration.test.ts` 通过，1 个测试文件共 2 个测试。
- 遗留问题或后续计划：后续发现 `pi.getAllTools()` 属于运行期 action method，加载阶段调用会触发 runtime 未初始化错误，已在 Phase 11 修复。

## Phase 11：修复扩展加载阶段 action method 调用

- 阶段目标：修复 `pi install D:\pi\myself\package\gugugugun-tool` 后启动 Pi 报错 `Extension runtime not initialized. Action methods cannot be called during extension loading.` 的问题。
- 核心变更：将 subagent 同名工具检查从扩展加载阶段延迟到 `session_start`；新增测试确保加载阶段不会调用 `getAllTools()`，并在 `session_start` 分别覆盖同名跳过和正常注册；README 修正包目录示例与验证结果；版本提升到 `0.6.2`。
- 影响范围：Pi 启动加载本包时不再调用运行期 action method；仍保留与外部同名 `subagent` 工具共存的保护逻辑。
- 测试或验证结果：`npm test` 通过，9 个测试文件共 32 个测试；`npm run typecheck` 通过；`pi --no-extensions -e D:/pi/myself/package/gugugugun-tool --offline -p --no-session --tools todo "请只调用 todo 创建一个标题为 启动验证 的任务，然后结束"` 通过；`npm pack --dry-run` 显示包体积约 34.0 kB。
- 遗留问题或后续计划：建议重新执行 `pi install D:\pi\myself\package\gugugugun-tool` 后启动交互式 Pi，确认全局已安装扩展组合下的 TUI 面板与 subagent 共存行为。

## Phase 12：subagent 持久记忆、后台任务、worktree 隔离与 UI 检视

- 阶段目标：把内置 subagent 增强到接近 Claude Code 的可观测委派体验，支持项目级持久记忆、后台运行、隔离工作区和 UI 检视行为内容。
- 核心变更：新增 `src/subagent/runtime.ts` 负责记忆注入、运行记录、后台记录与 worktree 工作区准备；新增 `src/subagent/inspector.ts` 重建和格式化运行记录；`subagent` tool details 新增 `runs`，并注册 `/subagents` 命令与状态栏；内置 `scout`、`reviewer` 改为后台只读记忆型，`worker`、`tester` 改为项目记忆与 worktree 隔离；版本提升到 `0.7.0`。
- 影响范围：`memory: project` 会读取 `.pi/subagents/memory/<agent>.md`；`isolation: worktree` 会在 `.pi/subagents/worktrees/<runId>` 准备独立目录并优先使用 `git worktree add --detach`；`background: true` 的 agent 会快速返回运行记录，运行状态可通过 `/subagents` 查看。
- 测试或验证结果：新增 `tests/subagent-runtime.test.ts`、`tests/subagent-inspector.test.ts`；`PYTHONIOENCODING=utf-8 conda run -n mix npm test` 通过，11 个测试文件共 38 个测试；`PYTHONIOENCODING=utf-8 conda run -n mix npm run typecheck` 通过；`npm pack --dry-run` 显示包体积约 38.6 kB。
- 遗留问题或后续计划：后台任务的完成状态当前依赖工具结果流式更新和会话记录，不会在进程结束后主动追加新的会话 entry；真实 TUI 中仍建议手动验证 `/subagents` 面板、状态栏刷新和 worktree 清理策略。

## Phase 13：控制面板配置用户级持久化

- 阶段目标：修复重新进入 Pi Agent 后 GuGuGuGun-tool 控制面板配置恢复默认值的问题。
- 核心变更：新增配置文件读写能力，启动时通过 `loadGuGuGuGunToolConfig()` 从用户级持久化文件恢复配置；控制面板变更时同时写入会话 custom entry 与 `~/.pi/agent/gugugugun-tool/config.json`；支持 `GUGUGUGUN_TOOL_CONFIG_PATH` 指定持久化路径；版本提升到 `0.8.0`。
- 影响范围：跨 Pi Agent 重启后 todo/subagent 启停、agent scope、项目 agent 确认、prompts 注册和并发配置都会保留；会话分支内仍优先使用当前分支的 custom entry 恢复。
- 测试或验证结果：新增配置持久化测试，覆盖保存后重新加载、文件缺失和损坏回退；`npm test` 通过，11 个测试文件共 40 个测试；`npm run typecheck` 通过。
- 遗留问题或后续计划：尚未在真实 Pi TUI 中手动验证退出后重进的控制面板展示；持久化文件损坏时当前会回退到环境变量默认值并输出错误日志，不会自动修复原文件。

## Phase 14：新增 agent_orchestrator 智能 subagent 编排器

- 阶段目标：参考 Claude Code subagent 行为，为主 agent 增加可控、可解释、可测试的 subagent 智能编排入口。
- 核心变更：新增 `src/subagent/orchestrator.ts`，提供 `agent_orchestrator` 参数 schema、目标分流、代码开发 TDD 判断、显式参数覆盖、parallel 角色化任务和计划格式化；`registerSubagentFeature` 在 `session_start` 同步注册 `agent_orchestrator`，同名工具存在时跳过；默认直接执行，`dryRun` 只返回计划；版本提升到 `0.9.0`。
- 影响范围：主 agent 可通过 `agent_orchestrator` 按 `goal`、`execution`、`preferredAgents`、`blockedAgents`、`taskType`、`requiresTdd` 生成并执行 subagent 委派计划；代码开发类 `implement` 默认进入 `scout -> planner -> tester -> worker -> reviewer -> doc-writer` 链路，非代码任务不强制 TDD。
- 测试或验证结果：新增 `tests/agent-orchestrator.test.ts`，覆盖计划生成、代码开发才 TDD、显式参数优先、降级/失败边界和 parallel 角色化任务；更新 `tests/subagent-registration.test.ts` 覆盖编排器注册与同名跳过；`PYTHONIOENCODING=utf-8 conda run -n mix npm test` 通过，12 个测试文件共 45 个测试；`PYTHONIOENCODING=utf-8 conda run -n mix npm run typecheck` 通过；`PYTHONIOENCODING=utf-8 conda run -n mix npm pack --dry-run` 显示包体积约 47.1 kB。
- 遗留问题或后续计划：尚未在真实 Pi TUI 中手动验证 `agent_orchestrator` 对后台 subagent、worktree 隔离与项目级 agent 确认的完整交互；后续可在低置信度场景加入 LLM 辅助决策。

## Phase 15：README 双语化与信息结构补全

- 阶段目标：为 `@gugugugun/pi-tool` 提供中文/英文双语 README，覆盖安装、配置、使用、状态位置、项目结构与验证方式。
- 核心变更：重写 `README.md`，按中文与英文两部分组织内容；补充 Todo、Subagent、`agent_orchestrator`、控制面板、环境变量、兼容性说明和示例调用。
- 影响范围：仅影响项目文档，不改变运行时代码、工具注册逻辑或测试行为。
- 测试或验证结果：本阶段为文档更新，已执行 README 结构与内容人工校对；未重新运行自动化测试。
- 遗留问题或后续计划：如后续调整 subagent 运行模型、配置项或 Pi 面板交互，需要继续同步 README、`docs/TESTING.md` 与本开发记录。
