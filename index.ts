import { StringEnum } from "@mariozechner/pi-ai";
import type { ExtensionAPI, ExtensionContext } from "@mariozechner/pi-coding-agent";
import { Text } from "@mariozechner/pi-tui";
import { Type } from "typebox";
import { createTodoWorkingIndicator, formatCurrentActivityMessage, TODO_WORKING_STATUS_KEY } from "./src/activity.js";
import { toTodoAction } from "./src/action-parser.js";
import { loadGuGuGuGunToolConfig, type GuGuGuGunToolConfig } from "./src/config.js";
import { formatCompactTodo, formatTodosText, parseTodoFilter } from "./src/formatter.js";
import { refreshTodoOverlay, TodoOverlay } from "./src/overlay.js";
import { applyGuGuGuGunToolRuntimeState, registerGuGuGuGunToolPanel } from "./src/panel.js";
import { createInitialState, reduceTodoAction } from "./src/reducer.js";
import { registerSubagentFeature } from "./src/subagent/tool.js";
import type { TodoAction, TodoDetails, TodoState } from "./src/types.js";

const TodoParams = Type.Object({
  action: StringEnum(["create", "update", "complete", "delete", "clear", "list", "get"] as const),
  id: Type.Optional(Type.String({ description: "任务 ID，例如 todo-1。用于 update、complete、delete、get。" })),
  title: Type.Optional(Type.String({ description: "任务标题。用于 create，也可用于 update。" })),
  description: Type.Optional(Type.String({ description: "任务说明。用于 create/update。" })),
  activeForm: Type.Optional(Type.String({ description: "当前任务的进行中文案，用于 UI spinner 展示“正在做什么”。" })),
  agentId: Type.Optional(Type.String({ description: "任务归属的 agent/subagent ID，用于多 agent 并行协作时区分任务所有者。" })),
  agentRole: Type.Optional(Type.String({ description: "任务归属的 agent/subagent 角色，例如 scout、planner、tester、worker、reviewer。" })),
  status: Type.Optional(StringEnum(["pending", "in_progress", "blocked", "completed", "deleted"] as const)),
  priority: Type.Optional(StringEnum(["low", "medium", "high", "urgent"] as const)),
  blockedBy: Type.Optional(Type.Array(Type.String(), { description: "阻塞当前任务的任务 ID 列表。" })),
  includeCompleted: Type.Optional(Type.Boolean({ description: "clear 时是否包含已完成任务。" })),
  purgeDeleted: Type.Optional(Type.Boolean({ description: "clear 时是否物理移除已删除 tombstone。" })),
  includeDeleted: Type.Optional(Type.Boolean({ description: "list 时是否包含已删除任务。" })),
});

export default function gugugugunToolExtension(pi: ExtensionAPI) {
  let config: GuGuGuGunToolConfig = loadGuGuGuGunToolConfig();
  registerSubagentFeature(pi, config.subagent);
  registerGuGuGuGunToolPanel(pi, {
    getConfig: () => config,
    setConfig: (nextConfig, ctx) => {
      config = nextConfig;
      applyGuGuGuGunToolRuntimeState(pi, config, ctx);
    },
  });

  let state: TodoState = createInitialState();
  let overlay: TodoOverlay | undefined;

  const getOverlay = (ctx: ExtensionContext): TodoOverlay | undefined => {
    if (!ctx.hasUI) return undefined;
    overlay ??= new TodoOverlay();
    overlay.setUI(ctx.ui);
    return overlay;
  };

  const refreshActivityIndicator = (ctx: ExtensionContext): void => {
    if (!ctx.hasUI) return;
    ctx.ui.setWorkingIndicator(createTodoWorkingIndicator((frame) => ctx.ui.theme.fg("accent", frame)));
    const message = formatCurrentActivityMessage(state);
    ctx.ui.setWorkingMessage(message);
    ctx.ui.setStatus(TODO_WORKING_STATUS_KEY, message ? ctx.ui.theme.fg("muted", message) : undefined);
  };

  const resetActivityIndicator = (ctx: ExtensionContext): void => {
    if (!ctx.hasUI) return;
    ctx.ui.setWorkingIndicator();
    ctx.ui.setWorkingMessage();
    ctx.ui.setStatus(TODO_WORKING_STATUS_KEY, undefined);
  };

  const refreshTodoUI = (ctx: ExtensionContext): void => {
    refreshTodoOverlay(ctx, state, getOverlay(ctx));
    refreshActivityIndicator(ctx);
  };

  const reconstructState = (ctx: ExtensionContext, options: { resetCompletedDisplay?: boolean } = {}) => {
    state = createInitialState();
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "message") continue;
      const message = entry.message;
      if (message.role !== "toolResult" || message.toolName !== "todo") continue;
      const details = message.details as TodoDetails | undefined;
      if (details?.state) state = details.state;
    }
    const currentOverlay = getOverlay(ctx);
    if (options.resetCompletedDisplay) currentOverlay?.resetCompletedDisplayState();
    refreshTodoOverlay(ctx, state, currentOverlay);
    refreshActivityIndicator(ctx);
  };

  pi.on("session_start", async (_event, ctx) => reconstructState(ctx, { resetCompletedDisplay: true }));
  pi.on("session_compact", async (_event, ctx) => reconstructState(ctx, { resetCompletedDisplay: true }));
  pi.on("session_tree", async (_event, ctx) => reconstructState(ctx, { resetCompletedDisplay: true }));
  pi.on("session_shutdown", async (_event, ctx) => {
    overlay?.dispose();
    overlay = undefined;
    resetActivityIndicator(ctx);
  });
  pi.on("agent_start", async (_event, ctx) => {
    overlay?.hideCompletedTasksFromPreviousTurn();
    overlay?.refresh(state);
    refreshActivityIndicator(ctx);
  });
  pi.on("agent_end", async (_event, ctx) => {
    refreshActivityIndicator(ctx);
  });

  pi.registerTool({
    name: "todo",
    label: "Todo",
    description:
      "管理当前会话分支的中文待办列表。支持 create、update、complete、delete、clear、list、get；依赖关系 blockedBy 会自动联动 blocked/pending 状态；agentId/agentRole 用于多 agent 任务归属。",
    promptSnippet: "todo: 管理当前任务计划、依赖阻塞和多 agent 归属，并通过 activeForm 在 spinner 显示正在做什么。",
    promptGuidelines: [
      "当用户给出任务列表、提出 3 步以上复杂工作、要求制定/跟踪计划，或收到需要拆解的新指令时，应立即使用 todo 捕获需求与执行计划。",
      "开始执行某项任务前，将 todo 的 status 更新为 in_progress，并填写 activeForm 描述当前正在做什么；该文案会显示在 UI spinner 中。",
      "当你作为 subagent 或需要协调多个 agent 时，创建或更新任务应填写 agentId 和 agentRole；查询自己的任务时使用 list + agentId。",
      "完成任务后使用 complete；如果任务依赖其他任务，使用 blockedBy 标明依赖，扩展会自动处理 blocked/pending 状态。",
      "任务发生变化后及时 update/list，让编辑器上方待办叠加层保持可见且准确。",
    ],
    parameters: TodoParams,

    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      let action: TodoAction;
      try {
        action = toTodoAction(params);
      } catch (error) {
        const message = error instanceof Error ? error.message : "参数无效。";
        return {
          content: [{ type: "text", text: `错误：${message}` }],
          details: { ok: false, state, message, error: message, action: "invalid" } satisfies TodoDetails,
        };
      }

      const result = reduceTodoAction(state, action);
      state = result.state;
      refreshTodoUI(ctx);

      const text = result.ok ? result.message : `错误：${result.error}`;
      return {
        content: [{ type: "text", text }],
        details: { ...result, action: action.action } satisfies TodoDetails,
      };
    },

    renderCall(args, theme) {
      let text = theme.fg("toolTitle", theme.bold("todo ")) + theme.fg("muted", args.action);
      if (args.id) text += ` ${theme.fg("accent", `#${args.id}`)}`;
      if (args.title) text += ` ${theme.fg("dim", `\"${args.title}\"`)}`;
      if (args.activeForm) text += ` ${theme.fg("muted", `正在做：${args.activeForm}`)}`;
      return new Text(text, 0, 0);
    },

    renderResult(result, { expanded }, theme) {
      const details = result.details as TodoDetails | undefined;
      if (!details) return new Text(getFirstText(result), 0, 0);
      if (!details.ok) return new Text(theme.fg("error", `错误：${details.error}`), 0, 0);

      if (details.action === "list") {
        const todos = details.todos ?? [];
        if (todos.length === 0) return new Text(theme.fg("dim", "暂无任务"), 0, 0);
        const display = expanded ? todos : todos.slice(0, 5);
        let text = theme.fg("muted", `共 ${todos.length} 项任务`);
        for (const todo of display) text += `\n${theme.fg("muted", formatCompactTodo(todo))}`;
        if (!expanded && todos.length > 5) text += `\n${theme.fg("dim", `+${todos.length - 5} 更多`)}`;
        return new Text(text, 0, 0);
      }

      return new Text(theme.fg("success", "✓ ") + theme.fg("muted", details.message), 0, 0);
    },
  });

  pi.registerCommand("todos", {
    description: "查看当前会话分支的待办任务。参数：all、active、completed、blocked。",
    getArgumentCompletions: async (argumentPrefix) => {
      const options = ["all", "active", "completed", "blocked"];
      return options.filter((option) => option.startsWith(argumentPrefix)).map((option) => ({ value: option, label: option }));
    },
    handler: async (args, ctx) => {
      const filter = parseTodoFilter(args);
      if (!filter) {
        ctx.ui.notify("用法：/todos [all|active|completed|blocked]", "warning");
        return;
      }
      const text = formatTodosText(state, filter);
      ctx.ui.notify(text, "info");
      refreshTodoUI(ctx);
    },
  });
}

function getFirstText(result: { content: Array<{ type: string; text?: string | undefined }> }): string {
  const first = result.content[0];
  return first?.type === "text" ? (first.text ?? "") : "";
}
