import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildSubagentPrompt,
  createBackgroundRunRecord,
  createSubagentRunRecord,
  prepareSubagentWorkspace,
  updateSubagentRunRecord,
  type SubagentRunRecord,
} from "../src/subagent/runtime.js";
import { parseAgentConfig } from "../src/subagent/agents.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("subagent runtime 增强能力", () => {
  it("将项目级持久记忆注入 subagent prompt", () => {
    const projectDir = makeTempDir("gugugugun-memory-");
    const memoryDir = path.join(projectDir, ".pi", "subagents", "memory");
    fs.mkdirSync(memoryDir, { recursive: true });
    fs.writeFileSync(path.join(memoryDir, "worker.md"), "- 已确认测试命令为 npm test\n", "utf-8");

    const agent = parseAgentConfig(
      {
        name: "worker",
        description: "执行实现任务",
        memory: "project",
      },
      "你负责实现代码。",
      "project",
      path.join(projectDir, ".pi", "agents", "worker.md"),
    );

    expect(agent).not.toBeNull();
    const prompt = buildSubagentPrompt(agent!, "实现持久记忆", { defaultCwd: projectDir, requestedCwd: undefined });

    expect(prompt).toContain("## Subagent 持久记忆");
    expect(prompt).toContain("- 已确认测试命令为 npm test");
    expect(prompt).toContain("实现持久记忆");
  });

  it("为 worktree 隔离创建独立工作区并记录原始 cwd", () => {
    const repoDir = makeTempDir("gugugugun-worktree-repo-");
    const originalCwd = path.join(repoDir, "packages", "app");
    fs.mkdirSync(originalCwd, { recursive: true });

    const agent = parseAgentConfig(
      {
        name: "worker",
        description: "执行实现任务",
        isolation: "worktree",
      },
      "你负责实现代码。",
      "user",
      path.join(repoDir, "worker.md"),
    );

    expect(agent).not.toBeNull();
    const workspace = prepareSubagentWorkspace(agent!, {
      defaultCwd: repoDir,
      requestedCwd: originalCwd,
      runId: "subagent-run-1",
    });

    expect(workspace.cwd).not.toBe(originalCwd);
    expect(workspace.cwd).toContain("subagent-run-1");
    expect(fs.existsSync(workspace.cwd)).toBe(true);
    expect(workspace.originalCwd).toBe(originalCwd);
    expect(workspace.isolated).toBe(true);
  });

  it("创建后台任务运行记录，便于 UI 检视 subagent 行为和内容", () => {
    const startedAt = "2026-05-24T00:00:00.000Z";
    const run = createBackgroundRunRecord({
      runId: "subagent-run-2",
      agent: "reviewer",
      task: "审查实现",
      cwd: "D:/repo",
      startedAt,
    });

    expect(run.background).toBe(true);
    expect(run.status).toBe("running");
    expect(run.events).toContainEqual({ type: "started", at: startedAt, message: "后台 subagent 已启动" });

    const completed = updateSubagentRunRecord(run, {
      status: "completed",
      output: "审查通过",
      endedAt: "2026-05-24T00:00:01.000Z",
    });

    expect(completed.status).toBe("completed");
    expect(completed.output).toBe("审查通过");
    expect(completed.events.at(-1)?.type).toBe("completed");
  });

  it("运行记录包含消息、工具调用、用量与隔离信息", () => {
    const run = createSubagentRunRecord({
      runId: "subagent-run-3",
      agent: "tester",
      agentSource: "package",
      task: "补充测试",
      cwd: "D:/repo/.pi/subagents/worktrees/subagent-run-3",
      originalCwd: "D:/repo",
      isolated: true,
      background: false,
      startedAt: "2026-05-24T00:00:00.000Z",
    });

    const next = updateSubagentRunRecord(run, {
      status: "completed",
      output: "测试已补充",
      messages: [
        {
          role: "assistant",
          content: [
            { type: "toolCall", id: "toolu_1", name: "bash", arguments: { command: "npm test" } },
            { type: "text", text: "测试已补充" },
          ],
        } as any,
      ],
      usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, cost: 0, contextTokens: 15, turns: 1 },
      endedAt: "2026-05-24T00:01:00.000Z",
    });

    expect(next.workspace?.isolated).toBe(true);
    expect(next.workspace?.originalCwd).toBe("D:/repo");
    expect(next.events.some((event) => event.type === "toolCall" && (event.title ?? "").includes("bash"))).toBe(true);
    expect(next.usage?.turns).toBe(1);
  });
});
