import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Message } from "@mariozechner/pi-ai";
import { withFileMutationQueue } from "@mariozechner/pi-coding-agent";
import type { AgentConfig } from "./agents.js";

export interface UsageStats {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
  contextTokens: number;
  turns: number;
}

export type SubagentRunStatus = "running" | "completed" | "failed" | "aborted";
export type SubagentRunEventType = "started" | "message" | "toolCall" | "running" | "completed" | "failed" | "aborted";

export interface SubagentWorkspaceInfo {
  cwd: string;
  originalCwd: string;
  isolated: boolean;
  cleanupPath?: string;
}

export interface SubagentRunEvent {
  type: SubagentRunEventType;
  at: string;
  title?: string;
  message?: string;
}

export interface SubagentRunRecord {
  runId: string;
  agent: string;
  agentSource?: AgentConfig["source"] | "unknown";
  task: string;
  status: SubagentRunStatus;
  background: boolean;
  startedAt: string;
  endedAt?: string;
  output?: string;
  error?: string;
  messages: Message[];
  usage?: UsageStats;
  workspace?: SubagentWorkspaceInfo;
  events: SubagentRunEvent[];
}

export interface SubagentRunRecordInput {
  runId: string;
  agent: string;
  agentSource?: AgentConfig["source"] | "unknown";
  task: string;
  cwd: string;
  originalCwd?: string;
  isolated?: boolean;
  background: boolean;
  startedAt?: string;
}

export interface SubagentRunRecordPatch {
  status?: SubagentRunStatus;
  output?: string;
  error?: string;
  messages?: Message[];
  usage?: UsageStats;
  endedAt?: string;
}

export interface SubagentPromptOptions {
  defaultCwd: string;
  requestedCwd: string | undefined;
}

export interface PrepareWorkspaceOptions {
  defaultCwd: string;
  requestedCwd: string | undefined;
  runId: string;
}

const MEMORY_ROOT = path.join(".pi", "subagents", "memory");
const WORKTREE_ROOT = path.join(".pi", "subagents", "worktrees");
const MAX_MEMORY_BYTES = 64 * 1024;

function nowIso(): string {
  return new Date().toISOString();
}

function resolveRunCwd(defaultCwd: string, requestedCwd: string | undefined): string {
  return path.resolve(requestedCwd ?? defaultCwd);
}

function safeName(name: string): string {
  return name.replace(/[^\w.-]+/g, "_");
}

function getProjectRoot(cwd: string): string {
  let current = path.resolve(cwd);
  while (true) {
    if (fs.existsSync(path.join(current, ".git")) || fs.existsSync(path.join(current, ".pi"))) return current;
    const parent = path.dirname(current);
    if (parent === current) return path.resolve(cwd);
    current = parent;
  }
}

function readMemoryFile(filePath: string): string | undefined {
  try {
    if (!fs.existsSync(filePath)) return undefined;
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return undefined;
    const content = fs.readFileSync(filePath, "utf-8");
    const trimmed = content.trim();
    if (!trimmed) return undefined;
    return trimmed.length > MAX_MEMORY_BYTES ? trimmed.slice(0, MAX_MEMORY_BYTES) : trimmed;
  } catch {
    return undefined;
  }
}

export function getSubagentMemoryPath(agent: AgentConfig, cwd: string): string | undefined {
  if (agent.memory !== "project") return undefined;
  return path.join(getProjectRoot(cwd), MEMORY_ROOT, `${safeName(agent.name)}.md`);
}

export function buildSubagentPrompt(agent: AgentConfig, task: string, options: SubagentPromptOptions): string {
  const runCwd = resolveRunCwd(options.defaultCwd, options.requestedCwd);
  const memoryPath = getSubagentMemoryPath(agent, runCwd);
  const memory = memoryPath ? readMemoryFile(memoryPath) : undefined;
  const parts = [agent.systemPrompt.trim()];

  if (memory) {
    parts.push(
      "## Subagent 持久记忆",
      `来源：${memoryPath}`,
      "以下内容是该 agent 的项目级长期记忆。优先用于保持上下文连续性；若与用户当前任务冲突，以当前任务为准。",
      "",
      memory,
    );
  }

  parts.push("## 当前委派任务", task.trim());
  return parts.filter(Boolean).join("\n\n");
}

export function prepareSubagentWorkspace(agent: AgentConfig, options: PrepareWorkspaceOptions): SubagentWorkspaceInfo {
  const originalCwd = resolveRunCwd(options.defaultCwd, options.requestedCwd);
  if (agent.isolation !== "worktree") {
    return { cwd: originalCwd, originalCwd, isolated: false };
  }

  const projectRoot = getProjectRoot(originalCwd);
  const workspaceRoot = path.join(projectRoot, WORKTREE_ROOT);
  const workspaceCwd = path.join(workspaceRoot, safeName(options.runId));

  // 优先尝试真正的 git worktree；如果当前目录不是 Git 仓库或命令不可用，则保留空隔离目录作为安全降级。
  try {
    const gitDir = path.join(projectRoot, ".git");
    if (fs.existsSync(gitDir)) {
      fs.mkdirSync(workspaceRoot, { recursive: true });
      const result = spawnSync("git", ["worktree", "add", "--detach", workspaceCwd, "HEAD"], {
        cwd: projectRoot,
        stdio: "ignore",
      });
      if (result.status !== 0) fs.mkdirSync(workspaceCwd, { recursive: true });
    } else {
      fs.mkdirSync(workspaceCwd, { recursive: true });
    }
  } catch {
    fs.mkdirSync(workspaceCwd, { recursive: true });
  }

  return { cwd: workspaceCwd, originalCwd, isolated: true, cleanupPath: workspaceCwd };
}

function messagePreview(message: Message): string | undefined {
  for (const part of message.content) {
    if (typeof part === "string") return part.split("\n").slice(0, 3).join("\n");
    if (part.type === "text") return part.text.split("\n").slice(0, 3).join("\n");
  }
  return undefined;
}

function extractEventsFromMessages(messages: Message[], at: string): SubagentRunEvent[] {
  const events: SubagentRunEvent[] = [];
  for (const message of messages) {
    if (message.role !== "assistant") continue;
    for (const part of message.content) {
      if (part.type === "toolCall") {
        events.push({ type: "toolCall", at, title: `调用工具 ${part.name}`, message: JSON.stringify(part.arguments ?? {}) });
      }
    }
    const preview = messagePreview(message);
    if (preview) events.push({ type: "message", at, title: "assistant 输出", message: preview });
  }
  return events;
}

export function createSubagentRunRecord(input: SubagentRunRecordInput): SubagentRunRecord {
  const startedAt = input.startedAt ?? nowIso();
  return {
    runId: input.runId,
    agent: input.agent,
    agentSource: input.agentSource,
    task: input.task,
    status: "running",
    background: input.background,
    startedAt,
    messages: [],
    workspace: {
      cwd: input.cwd,
      originalCwd: input.originalCwd ?? input.cwd,
      isolated: input.isolated ?? false,
    },
    events: [{ type: "started", at: startedAt, message: input.background ? "后台 subagent 已启动" : "subagent 已启动" }],
  };
}

export function createBackgroundRunRecord(input: Omit<SubagentRunRecordInput, "background">): SubagentRunRecord {
  return createSubagentRunRecord({ ...input, background: true });
}

export function updateSubagentRunRecord(record: SubagentRunRecord, patch: SubagentRunRecordPatch): SubagentRunRecord {
  const at = patch.endedAt ?? nowIso();
  const messages = patch.messages ?? record.messages;
  const events = [...record.events];
  if (patch.messages) events.push(...extractEventsFromMessages(patch.messages, at));
  if (patch.status && patch.status !== record.status) {
    events.push({ type: patch.status, at, message: patch.output ?? patch.error });
  }
  return {
    ...record,
    status: patch.status ?? record.status,
    output: patch.output ?? record.output,
    error: patch.error ?? record.error,
    endedAt: patch.endedAt ?? record.endedAt,
    messages,
    usage: patch.usage ?? record.usage,
    events,
  };
}

export async function persistSubagentMemory(agent: AgentConfig, cwd: string, content: string): Promise<string | undefined> {
  const memoryPath = getSubagentMemoryPath(agent, cwd);
  if (!memoryPath) return undefined;
  await fs.promises.mkdir(path.dirname(memoryPath), { recursive: true });
  await withFileMutationQueue(memoryPath, async () => {
    await fs.promises.writeFile(memoryPath, content.trim() + "\n", { encoding: "utf-8", mode: 0o600 });
  });
  return memoryPath;
}

export function createRunId(agentName: string): string {
  return `${safeName(agentName)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
