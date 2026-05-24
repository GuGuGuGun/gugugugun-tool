import { describe, expect, it } from "vitest";
import { formatCurrentActivityMessage } from "../src/activity.js";
import { createInitialState, reduceTodoAction } from "../src/reducer.js";

const now = () => "2026-05-23T00:00:00.000Z";

describe("todo 当前活动提示", () => {
  it("优先使用 activeForm 生成正在做什么的工作提示", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "重构 todo", activeForm: "拆分状态机与 UI 层" }, now).state;
    state = reduceTodoAction(state, { action: "update", id: "todo-1", status: "in_progress" }, now).state;

    expect(formatCurrentActivityMessage(state)).toBe("正在做：拆分状态机与 UI 层");
  });

  it("缺少 activeForm 时回退使用任务标题", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "补充测试" }, now).state;
    state = reduceTodoAction(state, { action: "update", id: "todo-1", status: "in_progress" }, now).state;

    expect(formatCurrentActivityMessage(state)).toBe("正在做：补充测试");
  });

  it("没有进行中任务时不覆盖默认工作提示", () => {
    let state = createInitialState();
    state = reduceTodoAction(state, { action: "create", title: "补充测试", activeForm: "编写失败用例" }, now).state;

    expect(formatCurrentActivityMessage(state)).toBeUndefined();
  });
});
