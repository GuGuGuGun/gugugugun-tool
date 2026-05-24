import { describe, expect, it } from "vitest";
import { toTodoAction } from "../src/action-parser.js";

describe("todo 参数解析", () => {
  it("缺少必填参数时返回清晰错误", () => {
    expect(() => toTodoAction({ action: "create" })).toThrow("create 需要 title");
    expect(() => toTodoAction({ action: "complete" })).toThrow("complete 需要 id");
  });

  it("忽略非字符串依赖项，避免无效 blockedBy 进入状态机", () => {
    expect(toTodoAction({ action: "create", title: "A", blockedBy: ["todo-1", 1, null] })).toEqual({
      action: "create",
      title: "A",
      description: undefined,
      priority: undefined,
      blockedBy: ["todo-1"],
    });
  });
});
