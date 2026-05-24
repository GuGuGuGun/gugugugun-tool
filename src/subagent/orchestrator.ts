import { StringEnum } from "@mariozechner/pi-ai";
import { Type } from "typebox";
import type { AgentConfig, AgentScope } from "./agents.js";

export type OrchestratorGoal = "auto" | "research" | "plan" | "implement" | "review" | "test" | "document";
export type OrchestratorExecution = "auto" | "single" | "parallel" | "chain";
export type OrchestratorTaskType = "auto" | "code" | "non-code";
export type PlannedExecution = "single" | "parallel" | "chain";

export interface OrchestratorParams {
  task: string;
  goal?: OrchestratorGoal;
  execution?: OrchestratorExecution;
  preferredAgents?: string[];
  blockedAgents?: string[];
  taskType?: OrchestratorTaskType;
  requiresTdd?: boolean;
  dryRun?: boolean;
  constraints?: string;
  agentScope?: AgentScope;
  cwd?: string;
}

export interface OrchestratorTaskItem {
  agent: string;
  task: string;
  cwd?: string;
}

export interface OrchestrationPlan {
  goal: OrchestratorGoal;
  execution: PlannedExecution;
  agents: string[];
  tasks: OrchestratorTaskItem[];
  requiresTdd: boolean;
  taskType: Exclude<OrchestratorTaskType, "auto">;
  dryRun: boolean;
  reasoning: string[];
}

export type OrchestrationPlanningResult =
  | { ok: true; plan: OrchestrationPlan; warnings: string[]; nextSteps: string[] }
  | { ok: false; error: string; plan?: OrchestrationPlan; warnings: string[]; nextSteps: string[] };

export const AgentOrchestratorParams = Type.Object({
  task: Type.String({ description: "需要编排给 subagent 的用户任务。" }),
  goal: Type.Optional(
    StringEnum(["auto", "research", "plan", "implement", "review", "test", "document"] as const, {
      description: "任务目标。默认 auto，由编排器根据任务文本推断。",
      default: "auto",
    }),
  ),
  execution: Type.Optional(
    StringEnum(["auto", "single", "parallel", "chain"] as const, {
      description: "执行形态。显式传入时严格遵守；默认 auto。",
      default: "auto",
    }),
  ),
  preferredAgents: Type.Optional(Type.Array(Type.String(), { description: "优先使用的 agents；显式指定但不存在时会失败。" })),
  blockedAgents: Type.Optional(Type.Array(Type.String(), { description: "禁止使用的 agents；会被严格排除。" })),
  taskType: Type.Optional(
    StringEnum(["auto", "code", "non-code"] as const, {
      description: "任务类型。code 会触发代码开发链路；non-code 不强制 TDD。",
      default: "auto",
    }),
  ),
  requiresTdd: Type.Optional(Type.Boolean({ description: "是否需要 TDD；显式传入时覆盖自动判断。" })),
  dryRun: Type.Optional(Type.Boolean({ description: "只返回编排计划，不执行 subagent。默认 false。", default: false })),
  constraints: Type.Optional(Type.String({ description: "额外约束，例如只读、必须中文输出、不得修改文件。" })),
  agentScope: Type.Optional(
    StringEnum(["user", "project", "both"] as const, {
      description: 'Which agent directories to use. Default: "user". Use "both" to include project-local agents.',
      default: "user",
    }),
  ),
  cwd: Type.Optional(Type.String({ description: "Working directory for delegated subagents." })),
});

const CODE_KEYWORDS = [
  "实现",
  "开发",
  "修复",
  "bug",
  "重构",
  "接口",
  "组件",
  "功能",
  "测试",
  "业务逻辑",
  "状态变更",
  "api",
  "数据库",
  "脚本",
  "代码",
  "class",
  "function",
  "method",
];
const CODE_FILE_PATTERN = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|cpp|c|h|hpp|vue|svelte|php|rb|swift)(\b|$)/i;

function unique(items: string[]): string[] {
  return Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)));
}

function inferGoal(task: string): OrchestratorGoal {
  const text = task.toLowerCase();
  if (/审查|review|检查|风险/.test(text)) return "review";
  if (/文档|readme|说明|开发记录|doc/.test(text)) return "document";
  if (/测试|test|tdd/.test(text)) return "test";
  if (/方案|计划|设计|plan/.test(text)) return "plan";
  if (/实现|开发|修复|重构|改造|implement|fix|refactor/.test(text)) return "implement";
  return "research";
}

function inferTaskType(params: OrchestratorParams): Exclude<OrchestratorTaskType, "auto"> {
  if (params.taskType === "code" || params.taskType === "non-code") return params.taskType;
  const text = `${params.task}\n${params.constraints ?? ""}`.toLowerCase();
  if (CODE_FILE_PATTERN.test(text)) return "code";
  return CODE_KEYWORDS.some((keyword) => text.includes(keyword.toLowerCase())) ? "code" : "non-code";
}

function templateFor(goal: OrchestratorGoal, requiresTdd: boolean, taskType: Exclude<OrchestratorTaskType, "auto">): string[] {
  switch (goal) {
    case "research":
      return ["scout"];
    case "plan":
      return ["scout", "planner"];
    case "review":
      return ["reviewer"];
    case "document":
      return ["doc-writer"];
    case "test":
      return ["tester"];
    case "implement":
      return taskType === "code" || requiresTdd
        ? ["scout", "planner", "tester", "worker", "reviewer", "doc-writer"]
        : ["planner", "worker", "reviewer"];
    case "auto":
      return ["scout"];
  }
}

function chooseFallbackAgent(available: Set<string>, blocked: Set<string>, goal: OrchestratorGoal): string | undefined {
  const candidates = goal === "research" ? ["worker", "planner", "reviewer"] : ["worker", "scout", "planner", "reviewer"];
  return candidates.find((agent) => available.has(agent) && !blocked.has(agent));
}

function resolveAgents(params: OrchestratorParams, agents: AgentConfig[], goal: OrchestratorGoal, requiresTdd: boolean, taskType: Exclude<OrchestratorTaskType, "auto">, warnings: string[]): string[] | { error: string } {
  const available = new Set(agents.map((agent) => agent.name));
  const blocked = new Set(unique(params.blockedAgents ?? []));
  const preferred = unique(params.preferredAgents ?? []);

  const blockedExisting = preferred.filter((agent) => blocked.has(agent));
  if (blockedExisting.length > 0) return { error: `preferredAgents 与 blockedAgents 冲突：${blockedExisting.join(", ")}` };

  if (preferred.length > 0) {
    const missing = preferred.filter((agent) => !available.has(agent));
    if (missing.length > 0) return { error: `preferredAgents 中存在不可用 agent：${missing.join(", ")}` };
    return preferred.filter((agent) => !blocked.has(agent));
  }

  const selected: string[] = [];
  for (const agent of templateFor(goal, requiresTdd, taskType)) {
    if (blocked.has(agent)) {
      warnings.push(`模板 agent ${agent} 已被 blockedAgents 排除，将尝试降级。`);
      continue;
    }
    if (available.has(agent)) selected.push(agent);
    else warnings.push(`模板 agent ${agent} 当前不可用，将尝试降级。`);
  }

  if (selected.length > 0) return selected;

  const fallback = chooseFallbackAgent(available, blocked, goal);
  if (!fallback) return { error: "没有可用 agent 可执行该编排计划。" };
  warnings.push(`自动模板没有可用 agent，已降级为 ${fallback}。`);
  return [fallback];
}

function resolveExecution(params: OrchestratorParams, goal: OrchestratorGoal, agentCount: number): PlannedExecution {
  if (params.execution && params.execution !== "auto") return params.execution;
  if (agentCount <= 1) return "single";
  return goal === "implement" || goal === "plan" ? "chain" : "parallel";
}

function clampAgentsForExecution(agents: string[], execution: PlannedExecution): string[] {
  if (execution === "single") return agents.slice(0, 1);
  return agents;
}

function buildTaskForAgent(agent: string, task: string, goal: OrchestratorGoal, constraints?: string): string {
  const base = constraints?.trim() ? `${task}\n\n约束：${constraints.trim()}` : task;
  const rolePrefix: Record<string, string> = {
    scout: "从代码库和资料角度侦察背景、相关文件、约束与未知点。",
    planner: "制定可执行方案，明确步骤、依赖、验收标准和风险。",
    tester: "优先设计或补充测试，说明预期失败点与验证命令。",
    worker: "执行实现或修改任务，保持最小变更并说明影响范围。",
    reviewer: "进行风险审查，关注正确性、边界条件、可维护性与回归风险。",
    "doc-writer": "检查并更新相关文档、版本说明或开发记录。",
  };

  if (goal === "auto" || !rolePrefix[agent]) return base;
  return `${rolePrefix[agent]}\n\n任务：${base}`;
}

function buildTasks(agents: string[], params: OrchestratorParams, goal: OrchestratorGoal): OrchestratorTaskItem[] {
  return agents.map((agent) => ({
    agent,
    task: buildTaskForAgent(agent, params.task, goal, params.constraints),
    cwd: params.cwd,
  }));
}

function buildWarnings(params: OrchestratorParams, planAgents: string[], requiresTdd: boolean, taskType: Exclude<OrchestratorTaskType, "auto">): string[] {
  const warnings: string[] = [];
  if (taskType === "code" && !requiresTdd) warnings.push("该任务看起来是代码开发，但显式 requiresTdd=false，已按显式参数跳过 TDD。");
  if (taskType === "code" && requiresTdd && !planAgents.includes("tester")) warnings.push("代码开发任务需要 TDD，但当前计划未包含 tester。请确认这是有意降级。 ".trim());
  if ((params.goal ?? "auto") === "implement" && !planAgents.includes("reviewer")) warnings.push("实现类任务当前计划未包含 reviewer，可能缺少独立审查。 ".trim());
  if ((params.goal ?? "auto") === "implement" && taskType === "code" && !planAgents.includes("doc-writer")) warnings.push("代码功能变更当前计划未包含 doc-writer，可能遗漏文档或开发记录同步。 ".trim());
  return warnings;
}

export function planAgentOrchestration(params: OrchestratorParams, agents: AgentConfig[]): OrchestrationPlanningResult {
  const warnings: string[] = [];
  const goal = params.goal && params.goal !== "auto" ? params.goal : inferGoal(params.task);
  const taskType = inferTaskType(params);
  const requiresTdd = params.requiresTdd ?? (goal === "implement" && taskType === "code");
  const resolvedAgents = resolveAgents(params, agents, goal, requiresTdd, taskType, warnings);

  if (!Array.isArray(resolvedAgents)) {
    return { ok: false, error: resolvedAgents.error, warnings, nextSteps: ["调整 preferredAgents 或 blockedAgents 后重试。"] };
  }

  const execution = resolveExecution(params, goal, resolvedAgents.length);
  const selectedAgents = clampAgentsForExecution(resolvedAgents, execution);
  const explicitWarnings = buildWarnings(params, selectedAgents, requiresTdd, taskType);
  warnings.push(...explicitWarnings);

  const plan: OrchestrationPlan = {
    goal,
    execution,
    agents: selectedAgents,
    tasks: buildTasks(selectedAgents, params, goal),
    requiresTdd,
    taskType,
    dryRun: params.dryRun ?? false,
    reasoning: [
      `目标：${goal}`,
      `任务类型：${taskType}`,
      `TDD：${requiresTdd ? "需要" : "不需要"}`,
      `执行模式：${execution}`,
      params.preferredAgents?.length ? "已优先采用 preferredAgents。" : "已按目标模板和可用 agent 生成计划。",
    ],
  };

  return {
    ok: true,
    plan,
    warnings,
    nextSteps: plan.dryRun ? ["确认计划后，将 dryRun 设为 false 执行。"] : ["执行完成后由主 agent 汇总结果并决定是否继续委派。"],
  };
}

export function formatOrchestrationPlan(plan: OrchestrationPlan, warnings: string[], nextSteps: string[], resultText?: string): string {
  const lines = [
    "agent_orchestrator 计划",
    `- goal: ${plan.goal}`,
    `- execution: ${plan.execution}`,
    `- agents: ${plan.agents.join(" -> ") || "none"}`,
    `- taskType: ${plan.taskType}`,
    `- requiresTdd: ${plan.requiresTdd}`,
  ];
  if (warnings.length > 0) lines.push("", "warnings:", ...warnings.map((warning) => `- ${warning}`));
  if (resultText) lines.push("", "result:", resultText);
  if (nextSteps.length > 0) lines.push("", "nextSteps:", ...nextSteps.map((step) => `- ${step}`));
  return lines.join("\n");
}
