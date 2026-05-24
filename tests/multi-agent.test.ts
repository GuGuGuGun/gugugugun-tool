import { describe, expect, it } from "vitest";
import { formatCurrentActivityMessage } from "../src/activity.js";
import { toTodoAction } from "../src/action-parser.js";
import { formatOverlayLines, formatTodosText } from "../src/formatter.js";
import { createInitialState, reduceTodoAction } from "../src/reducer.js";

const now = () => "2026-05-23T00:00:00.000Z";

describe("todo 多 agent 适配", () => {
  it("创建任务时记录 agentId 和 agentRole，便于区分并行 subagent 任务归属", () => {
    const action = toTodoAction({
      action: "create",
      title: "审查认证模块",
      agentId: "subagent-reviewer-1",
      agentRole: "reviewer",
    });

    const result = reduceTodoAction(createInitialState(), action, now);

    expect(result.ok).toBe(true);
    expect(result.state.todos[0]).toMatchObject({
      agentId: "subagent-reviewer-1",
      agentRole: "reviewer",
    });
  });

  it("允许按 agentId 列出任务，避免 worker 误处理 reviewer 的任务", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "补测试", agentId: "tester", agentRole: "tester" }, now).state;
    state = reduceTodoAction(state, { action: "create", title: "实现功能", agentId: "worker", agentRole: "worker" }, now).state;

    const result = reduceTodoAction(state, { action: "list", agentId: "tester" }, now);

    expect(result.ok).toBe(true);
    expect(result.todos?.map((todo) => todo.title)).toEqual(["补测试"]);
  });

  it("当前活动提示合并多个并行 agent 的 in_progress 任务", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, {
      action: "create",
      title: "侦察 API",
      activeForm: "Tracing API callers",
      agentId: "scout-1",
      agentRole: "scout",
    }, now).state;
    state = reduceTodoAction(state, {
      action: "create",
      title: "审查 diff",
      activeForm: "Reviewing git diff",
      agentId: "reviewer-1",
      agentRole: "reviewer",
    }, now).state;
    state = reduceTodoAction(state, { action: "update", id: "todo-1", status: "in_progress" }, now).state;
    state = reduceTodoAction(state, { action: "update", id: "todo-2", status: "in_progress" }, now).state;

    expect(formatCurrentActivityMessage(state)).toBe("正在做：scout-1: Tracing API callers；reviewer-1: Reviewing git diff");
  });

  it("overlay 和 /todos 展示 agent 归属标签", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "规划实现", agentId: "planner", agentRole: "planner" }, now).state;

    expect(formatOverlayLines(state)?.join("\n")).toContain("[planner]");
    expect(formatTodosText(state, "all")).toContain("[planner]");
  });
});
