import type { SubagentRunRecord } from "./runtime.js";

interface BranchEntryLike {
  type: string;
  message?: {
    role?: string;
    toolName?: string;
    details?: unknown;
  };
}

interface SubagentDetailsLike {
  runs?: SubagentRunRecord[];
}

function isSubagentRunRecord(value: unknown): value is SubagentRunRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<SubagentRunRecord>;
  return typeof record.runId === "string" && typeof record.agent === "string" && typeof record.task === "string";
}

export function reconstructSubagentRuns(branch: BranchEntryLike[]): SubagentRunRecord[] {
  const runs = new Map<string, SubagentRunRecord>();
  for (const entry of branch) {
    if (entry.type !== "message") continue;
    const message = entry.message;
    if (message?.role !== "toolResult" || message.toolName !== "subagent") continue;
    const details = message.details as SubagentDetailsLike | undefined;
    for (const run of details?.runs ?? []) {
      if (isSubagentRunRecord(run)) runs.set(run.runId, run);
    }
  }
  return Array.from(runs.values());
}

function statusLabel(status: SubagentRunRecord["status"]): string {
  return status;
}

function workspaceLabel(run: SubagentRunRecord): string {
  if (!run.workspace) return "workspace:未记录";
  const mode = run.workspace.isolated ? "worktree" : "cwd";
  return `${mode}:${run.workspace.cwd}`;
}

export function formatSubagentRunsText(runs: SubagentRunRecord[], options: { expanded?: boolean } = {}): string {
  if (runs.length === 0) return "暂无 subagent 运行记录。";

  const lines: string[] = [`Subagent 运行记录：${runs.length} 项`];
  for (const run of runs) {
    lines.push(`\n[${statusLabel(run.status)}] ${run.agent} ${run.background ? "后台" : "前台"} #${run.runId}`);
    lines.push(`任务：${run.task}`);
    lines.push(`工作区：${workspaceLabel(run)}`);
    if (run.workspace?.isolated) lines.push(`原始目录：${run.workspace.originalCwd}`);

    const events = options.expanded ? run.events : run.events.slice(-5);
    if (events.length > 0) {
      lines.push("行为：");
      for (const event of events) {
        const title = event.title ? `${event.title} ` : "";
        const message = event.message ? `- ${event.message}` : "";
        lines.push(`- ${event.type} ${title}${message}`.trimEnd());
      }
    }

    if (run.output) lines.push(`输出：${run.output}`);
    if (run.error) lines.push(`错误：${run.error}`);
  }

  return lines.join("\n");
}
