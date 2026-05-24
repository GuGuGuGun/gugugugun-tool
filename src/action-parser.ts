import type { TodoAction, TodoPriority, TodoStatus } from "./types.js";

export function toTodoAction(params: Record<string, unknown>): TodoAction {
  switch (params.action) {
    case "create":
      return {
        action: "create",
        title: requireString(params.title, "create 需要 title。"),
        description: optionalString(params.description),
        activeForm: optionalString(params.activeForm),
        agentId: optionalString(params.agentId),
        agentRole: optionalString(params.agentRole),
        priority: params.priority as TodoPriority | undefined,
        blockedBy: optionalStringArray(params.blockedBy),
      };
    case "update":
      return {
        action: "update",
        id: requireString(params.id, "update 需要 id。"),
        title: optionalString(params.title),
        description: optionalString(params.description),
        activeForm: optionalString(params.activeForm),
        agentId: optionalString(params.agentId),
        agentRole: optionalString(params.agentRole),
        status: params.status as TodoStatus | undefined,
        priority: params.priority as TodoPriority | undefined,
        blockedBy: params.blockedBy === undefined ? undefined : optionalStringArray(params.blockedBy),
      };
    case "complete":
      return { action: "complete", id: requireString(params.id, "complete 需要 id。") };
    case "delete":
      return { action: "delete", id: requireString(params.id, "delete 需要 id。") };
    case "clear":
      return {
        action: "clear",
        includeCompleted: params.includeCompleted === true,
        purgeDeleted: params.purgeDeleted === true,
        agentId: optionalString(params.agentId),
      };
    case "list":
      return {
        action: "list",
        includeDeleted: params.includeDeleted === true,
        agentId: optionalString(params.agentId),
        agentRole: optionalString(params.agentRole),
      };
    case "get":
      return { action: "get", id: requireString(params.id, "get 需要 id。") };
    default:
      throw new Error(`未知 action：${String(params.action)}`);
  }
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(message);
  return value;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function optionalStringArray(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : undefined;
}
