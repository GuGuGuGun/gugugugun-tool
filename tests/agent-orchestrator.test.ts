import { describe, expect, it } from "vitest";
import { planAgentOrchestration } from "../src/subagent/orchestrator.js";
import type { AgentConfig } from "../src/subagent/agents.js";

const AGENTS: AgentConfig[] = ["scout", "planner", "tester", "worker", "reviewer", "doc-writer"].map((name) => ({
  name,
  description: `${name} agent`,
  permissionMode: "default",
  memory: "none",
  background: false,
  isolation: "none",
  systemPrompt: "",
  source: "package",
  filePath: `${name}.md`,
}));

describe("agent_orchestrator 计划生成", () => {
  it("按目标分流，并且只有代码开发类实现任务默认进入 TDD 链", () => {
    const codePlan = planAgentOrchestration(
      {
        task: "实现登录 API，并补充核心业务逻辑测试",
        goal: "implement",
        dryRun: true,
      },
      AGENTS,
    );

    if (!codePlan.ok) throw new Error(codePlan.error);
    expect(codePlan.plan.execution).toBe("chain");
    expect(codePlan.plan.agents).toEqual(["scout", "planner", "tester", "worker", "reviewer", "doc-writer"]);
    expect(codePlan.plan.requiresTdd).toBe(true);
    expect(codePlan.warnings).toEqual([]);

    const docsPlan = planAgentOrchestration(
      {
        task: "更新 README 的安装说明和使用示例",
        goal: "implement",
        dryRun: true,
      },
      AGENTS,
    );

    if (!docsPlan.ok) throw new Error(docsPlan.error);
    expect(docsPlan.plan.agents).toEqual(["planner", "worker", "reviewer"]);
    expect(docsPlan.plan.requiresTdd).toBe(false);
  });

  it("严格遵守显式 execution、preferredAgents 和 requiresTdd，并在绕过开发链路时给出警告", () => {
    const result = planAgentOrchestration(
      {
        task: "修复 reducer 状态变更 bug",
        goal: "implement",
        execution: "single",
        preferredAgents: ["worker"],
        requiresTdd: false,
        dryRun: true,
      },
      AGENTS,
    );

    if (!result.ok) throw new Error(result.error);
    expect(result.plan.execution).toBe("single");
    expect(result.plan.agents).toEqual(["worker"]);
    expect(result.plan.requiresTdd).toBe(false);
    expect(result.warnings.some((warning) => warning.includes("TDD"))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("reviewer"))).toBe(true);
  });

  it("blockedAgents 严格生效，preferredAgents 不存在时失败，自动模板缺失时可降级", () => {
    const blocked = planAgentOrchestration(
      {
        task: "调研当前项目结构",
        goal: "research",
        blockedAgents: ["scout"],
        dryRun: true,
      },
      AGENTS,
    );

    if (!blocked.ok) throw new Error(blocked.error);
    expect(blocked.plan.agents).toEqual(["worker"]);
    expect(blocked.warnings.some((warning) => warning.includes("scout"))).toBe(true);

    const missingPreferred = planAgentOrchestration(
      {
        task: "审查实现",
        preferredAgents: ["security-reviewer"],
        dryRun: true,
      },
      AGENTS,
    );

    if (missingPreferred.ok) throw new Error("expected preferredAgents to fail");
    expect(missingPreferred.error).toContain("preferredAgents");
  });

  it("parallel 模式为内置目标生成角色化任务", () => {
    const result = planAgentOrchestration(
      {
        task: "评估支付模块改造方案",
        goal: "plan",
        execution: "parallel",
        preferredAgents: ["scout", "planner", "reviewer"],
        dryRun: true,
      },
      AGENTS,
    );

    if (!result.ok) throw new Error(result.error);
    expect(result.plan.execution).toBe("parallel");
    expect(result.plan.tasks).toHaveLength(3);
    expect(result.plan.tasks.map((task) => task.agent)).toEqual(["scout", "planner", "reviewer"]);
    expect(result.plan.tasks[0].task).toContain("从代码库和资料角度");
    expect(result.plan.tasks[1].task).toContain("制定可执行方案");
    expect(result.plan.tasks[2].task).toContain("风险审查");
  });
});
