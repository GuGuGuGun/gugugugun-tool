import { describe, expect, it } from "vitest";
import { formatSubagentRunsText, reconstructSubagentRuns } from "../src/subagent/inspector.js";

describe("subagent UI 检视数据", () => {
  it("从会话分支中的 subagent tool result 重建运行记录", () => {
    const branch = [
      { type: "message", message: { role: "assistant", content: [] } },
      {
        type: "message",
        message: {
          role: "toolResult",
          toolName: "subagent",
          details: {
            runs: [
              {
                runId: "run-1",
                agent: "worker",
                task: "实现功能",
                status: "completed",
                background: false,
                startedAt: "2026-05-24T00:00:00.000Z",
                output: "已完成",
                messages: [],
                events: [{ type: "started", at: "2026-05-24T00:00:00.000Z", message: "subagent 已启动" }],
              },
            ],
          },
        },
      },
    ];

    const runs = reconstructSubagentRuns(branch as any);

    expect(runs).toHaveLength(1);
    expect(runs[0].agent).toBe("worker");
    expect(runs[0].output).toBe("已完成");
  });

  it("格式化运行记录，展示 agent、状态、隔离工作区、行为事件和输出", () => {
    const text = formatSubagentRunsText([
      {
        runId: "run-2",
        agent: "tester",
        task: "补充测试",
        status: "running",
        background: true,
        startedAt: "2026-05-24T00:00:00.000Z",
        output: "正在执行",
        workspace: {
          cwd: "D:/repo/.pi/subagents/worktrees/run-2",
          originalCwd: "D:/repo",
          isolated: true,
        },
        messages: [],
        events: [
          { type: "started", at: "2026-05-24T00:00:00.000Z", message: "后台 subagent 已启动" },
          { type: "toolCall", at: "2026-05-24T00:00:01.000Z", title: "调用工具 bash", message: "npm test" },
        ],
      },
    ] as any);

    expect(text).toContain("tester");
    expect(text).toContain("running");
    expect(text).toContain("worktree");
    expect(text).toContain("调用工具 bash");
    expect(text).toContain("正在执行");
  });
});
