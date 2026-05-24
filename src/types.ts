export const TODO_STATUSES = ["pending", "in_progress", "blocked", "completed", "deleted"] as const;
export const TODO_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export type TodoStatus = (typeof TODO_STATUSES)[number];
export type TodoPriority = (typeof TODO_PRIORITIES)[number];

export interface TodoItem {
  id: string;
  title: string;
  description?: string;
  activeForm?: string;
  agentId?: string;
  agentRole?: string;
  status: TodoStatus;
  priority: TodoPriority;
  blockedBy: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TodoState {
  todos: TodoItem[];
  nextNumber: number;
}

export type TodoFilter = "all" | "active" | "completed" | "blocked";

export type TodoAction =
  | {
      action: "create";
      title: string;
      description?: string;
      activeForm?: string;
      agentId?: string;
      agentRole?: string;
      priority?: TodoPriority;
      blockedBy?: string[];
    }
  | {
      action: "update";
      id: string;
      title?: string;
      description?: string;
      activeForm?: string;
      agentId?: string;
      agentRole?: string;
      status?: TodoStatus;
      priority?: TodoPriority;
      blockedBy?: string[];
    }
  | { action: "complete"; id: string }
  | { action: "delete"; id: string }
  | { action: "clear"; includeCompleted?: boolean; purgeDeleted?: boolean; agentId?: string }
  | { action: "list"; includeDeleted?: boolean; agentId?: string; agentRole?: string }
  | { action: "get"; id: string };

export interface TodoActionResult {
  ok: boolean;
  state: TodoState;
  message: string;
  error?: string;
  todo?: TodoItem;
  todos?: TodoItem[];
  skippedIds?: string[];
}

export interface TodoDetails extends TodoActionResult {
  action: TodoAction["action"] | "invalid";
}
