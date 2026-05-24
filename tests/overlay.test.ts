import { describe, expect, it } from "vitest";
import { createInitialState, reduceTodoAction } from "../src/reducer.js";
import { formatOverlayLines } from "../src/formatter.js";
import { TodoOverlay } from "../src/overlay.js";

const now = () => "2026-05-23T00:00:00.000Z";

function createTasks(count: number) {
  let state = createInitialState();
  for (let i = 1; i <= count; i += 1) {
    state = reduceTodoAction(state, { action: "create", title: `任务 ${i}` }, now).state;
  }
  return state;
}

describe("todo overlay 生命周期", () => {
  it("截断时优先保留未完成任务，并汇总隐藏的已完成任务", () => {
    let state = createTasks(14);
    for (let i = 1; i <= 6; i += 1) {
      state = reduceTodoAction(state, { action: "complete", id: `todo-${i}` }, now).state;
    }

    const lines = formatOverlayLines(state, { maxItems: 12 });

    expect(lines).toHaveLength(12);
    expect(lines?.join("\n")).not.toContain("任务 3");
    expect(lines?.join("\n")).toContain("任务 14");
    expect(lines?.at(-1)).toBe("└─ +4 更多（已完成 4）");
  });

  it("agent_start 后隐藏上一轮已完成任务，但保留活跃任务", () => {
    let state = createTasks(2);
    state = reduceTodoAction(state, { action: "complete", id: "todo-1" }, now).state;
    const overlay = new TodoOverlay();

    const firstTurn = overlay.getLines(state);
    overlay.hideCompletedTasksFromPreviousTurn();
    const nextTurn = overlay.getLines(state);

    expect(firstTurn?.join("\n")).toContain("#todo-1");
    expect(nextTurn?.join("\n")).not.toContain("#todo-1");
    expect(nextTurn?.join("\n")).toContain("#todo-2");
  });

  it("session_tree/session_compact 重建状态时重置已完成任务隐藏记录", () => {
    let state = createTasks(1);
    state = reduceTodoAction(state, { action: "complete", id: "todo-1" }, now).state;
    const overlay = new TodoOverlay();

    overlay.getLines(state);
    overlay.hideCompletedTasksFromPreviousTurn();
    expect(overlay.getLines(state)).toBeUndefined();

    overlay.resetCompletedDisplayState();

    expect(overlay.getLines(state)?.join("\n")).toContain("#todo-1");
  });
});
