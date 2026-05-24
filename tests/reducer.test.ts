import { describe, expect, it } from "vitest";
import { createInitialState, reduceTodoAction } from "../src/reducer.js";

const now = () => "2026-05-23T00:00:00.000Z";

describe("todo 状态管理", () => {
  it("创建任务时生成语义短 ID，并按默认状态与优先级保存", () => {
    const result = reduceTodoAction(createInitialState(), { action: "create", title: "实现 reducer" }, now);

    expect(result.ok).toBe(true);
    expect(result.state.todos).toMatchObject([
      { id: "todo-1", title: "实现 reducer", status: "pending", priority: "medium" },
    ]);
    expect(result.state.nextNumber).toBe(2);
  });

  it("创建依赖未完成任务的任务时自动进入 blocked，并在依赖完成后自动回到 pending", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "先完成接口" }, now).state;
    state = reduceTodoAction(state, { action: "create", title: "实现 UI", blockedBy: ["todo-1"] }, now).state;

    expect(state.todos.find((todo) => todo.id === "todo-2")?.status).toBe("blocked");

    const result = reduceTodoAction(state, { action: "complete", id: "todo-1" }, now);

    expect(result.ok).toBe(true);
    expect(result.state.todos.find((todo) => todo.id === "todo-2")?.status).toBe("pending");
  });

  it("拒绝产生循环依赖的更新", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "A" }, now).state;
    state = reduceTodoAction(state, { action: "create", title: "B", blockedBy: ["todo-1"] }, now).state;

    const result = reduceTodoAction(state, { action: "update", id: "todo-1", blockedBy: ["todo-2"] }, now);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("循环依赖");
    expect(result.state.todos.find((todo) => todo.id === "todo-1")?.blockedBy).toEqual([]);
  });

  it("禁止删除仍被未删除任务依赖的任务", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "A" }, now).state;
    state = reduceTodoAction(state, { action: "create", title: "B", blockedBy: ["todo-1"] }, now).state;

    const result = reduceTodoAction(state, { action: "delete", id: "todo-1" }, now);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("正在被任务依赖");
    expect(result.state.todos.find((todo) => todo.id === "todo-1")?.status).toBe("pending");
  });

  it("clear 默认只清理未完成任务，并跳过被未删除任务依赖的任务", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "A" }, now).state;
    state = reduceTodoAction(state, { action: "create", title: "B", blockedBy: ["todo-1"] }, now).state;
    state = reduceTodoAction(state, { action: "create", title: "C" }, now).state;
    state = reduceTodoAction(state, { action: "complete", id: "todo-3" }, now).state;

    const result = reduceTodoAction(state, { action: "clear" }, now);

    expect(result.ok).toBe(true);
    expect(result.state.todos.find((todo) => todo.id === "todo-1")?.status).toBe("pending");
    expect(result.state.todos.find((todo) => todo.id === "todo-2")?.status).toBe("deleted");
    expect(result.state.todos.find((todo) => todo.id === "todo-3")?.status).toBe("completed");
    expect(result.message).toContain("跳过 1 项");
  });

  it("clear 启用 purgeDeleted 时物理移除 tombstone 和本次清理产生的 deleted", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "A" }, now).state;
    state = reduceTodoAction(state, { action: "create", title: "B" }, now).state;
    state = reduceTodoAction(state, { action: "complete", id: "todo-2" }, now).state;

    const result = reduceTodoAction(state, { action: "clear", purgeDeleted: true }, now);

    expect(result.ok).toBe(true);
    expect(result.state.todos.map((todo) => todo.id)).toEqual(["todo-2"]);
    expect(result.state.todos[0]?.status).toBe("completed");
    expect(result.state.nextNumber).toBe(3);
  });
});
