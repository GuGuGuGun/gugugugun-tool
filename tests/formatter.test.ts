import { describe, expect, it } from "vitest";
import { createInitialState, reduceTodoAction } from "../src/reducer.js";
import { formatOverlayLines, formatTodosText } from "../src/formatter.js";

const now = () => "2026-05-23T00:00:00.000Z";

function buildState() {
  let state = createInitialState();
  state = reduceTodoAction(state, { action: "create", title: "设计状态机", priority: "high" }, now).state;
  state = reduceTodoAction(state, { action: "create", title: "实现叠加层", blockedBy: ["todo-1"] }, now).state;
  state = reduceTodoAction(state, { action: "complete", id: "todo-1" }, now).state;
  return state;
}

describe("todo 展示格式", () => {
  it("生成参考 rpiv-todo 风格的编辑器上方叠加层", () => {
    const lines = formatOverlayLines(buildState(), { maxItems: 12 });

    expect(lines).toEqual([
      "● 待办 (1/2)",
      "├─ ✓ #todo-1 设计状态机",
      "└─ ○ #todo-2 实现叠加层 ⛓ #todo-1",
    ]);
  });

  it("无任务时隐藏编辑器上方叠加层", () => {
    expect(formatOverlayLines(createInitialState())).toBeUndefined();
  });

  it("/todos active 只输出活跃任务", () => {
    const text = formatTodosText(buildState(), "active");

    expect(text).toContain("待办列表：活跃任务");
    expect(text).toContain("#todo-2");
    expect(text).not.toMatch(/^✓ #todo-1/m);
  });
});
