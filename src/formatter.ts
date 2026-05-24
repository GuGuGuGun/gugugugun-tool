import type { TodoFilter, TodoItem, TodoState, TodoStatus } from "./types.js";

const STATUS_LABEL: Record<TodoStatus, string> = {
  pending: "待办",
  in_progress: "进行中",
  blocked: "阻塞",
  completed: "已完成",
  deleted: "已删除",
};

const STATUS_MARK: Record<TodoStatus, string> = {
  pending: "○",
  in_progress: "◐",
  blocked: "⛔",
  completed: "✓",
  deleted: "×",
};

const FILTER_LABEL: Record<TodoFilter, string> = {
  all: "全部任务",
  active: "活跃任务",
  completed: "已完成任务",
  blocked: "阻塞任务",
};

export function formatOverlayLines(
  state: TodoState,
  options: { maxItems?: number; hiddenCompletedIds?: ReadonlySet<string> } = {},
): string[] | undefined {
  const visible = state.todos.filter((todo) => todo.status !== "deleted" && !options.hiddenCompletedIds?.has(todo.id));
  if (visible.length === 0) return undefined;

  const completed = visible.filter((todo) => todo.status === "completed").length;
  const maxItems = options.maxItems ?? 12;
  const bodyBudget = Math.max(0, maxItems - 1);
  const layout = selectOverlayLayout(visible, bodyBudget);
  const lines = [`● 待办 (${completed}/${visible.length})`];

  layout.display.forEach((todo, index) => {
    const isLast = index === layout.display.length - 1 && layout.hiddenCompleted === 0 && layout.truncatedTail === 0;
    lines.push(`${isLast ? "└" : "├"}─ ${formatCompactTodo(todo)}`);
  });

  const hiddenTotal = layout.hiddenCompleted + layout.truncatedTail;
  if (hiddenTotal > 0) {
    const details = [
      layout.hiddenCompleted > 0 ? `已完成 ${layout.hiddenCompleted}` : undefined,
      layout.truncatedTail > 0 ? `未完成 ${layout.truncatedTail}` : undefined,
    ].filter(Boolean);
    const suffix = details.length ? `（${details.join("，")}）` : "";
    lines.push(`└─ +${hiddenTotal} 更多${suffix}`);
  }
  return lines;
}

interface OverlayLayout {
  display: TodoItem[];
  hiddenCompleted: number;
  truncatedTail: number;
}

function selectOverlayLayout(visible: TodoItem[], bodyBudget: number): OverlayLayout {
  if (visible.length <= bodyBudget) return { display: visible, hiddenCompleted: 0, truncatedTail: 0 };

  // 超出可视空间时保留一行汇总信息，并优先隐藏已完成任务，避免活跃任务被旧结果挤出视野。
  const displayBudget = Math.max(0, bodyBudget - 1);
  const active = visible.filter((todo) => todo.status !== "completed");
  const totalCompleted = visible.length - active.length;

  if (active.length <= displayBudget) {
    const keptIds = new Set(active.map((todo) => todo.id));
    for (const todo of visible) {
      if (keptIds.size >= displayBudget) break;
      if (todo.status === "completed") keptIds.add(todo.id);
    }
    const display = visible.filter((todo) => keptIds.has(todo.id));
    const shownCompleted = display.filter((todo) => todo.status === "completed").length;
    return { display, hiddenCompleted: totalCompleted - shownCompleted, truncatedTail: 0 };
  }

  return {
    display: active.slice(0, displayBudget),
    hiddenCompleted: totalCompleted,
    truncatedTail: active.length - displayBudget,
  };
}

export function formatTodosText(state: TodoState, filter: TodoFilter = "all"): string {
  const todos = filterTodos(state.todos, filter);
  if (todos.length === 0) return `待办列表：${FILTER_LABEL[filter]}\n暂无任务。`;

  const lines = [`待办列表：${FILTER_LABEL[filter]}`];
  for (const todo of todos) {
    const deps = todo.blockedBy.length ? `，依赖：${todo.blockedBy.map((id) => `#${id}`).join(", ")}` : "";
    const desc = todo.description ? `\n    ${todo.description}` : "";
    const owner = formatAgentBadge(todo);
    lines.push(`${STATUS_MARK[todo.status]} #${todo.id}${owner} [${STATUS_LABEL[todo.status]}] [${priorityLabel(todo.priority)}] ${todo.title}${deps}${desc}`);
  }
  return lines.join("\n");
}

export function parseTodoFilter(args: string): TodoFilter | undefined {
  const value = args.trim().toLowerCase();
  if (!value) return "all";
  if (value === "all" || value === "active" || value === "completed" || value === "blocked") return value;
  return undefined;
}

export function formatCompactTodo(todo: TodoItem): string {
  const deps = todo.blockedBy.length ? ` ⛓ ${todo.blockedBy.map((id) => `#${id}`).join(",")}` : "";
  return `${STATUS_MARK[todo.status]} #${todo.id}${formatAgentBadge(todo)} ${todo.title}${deps}`;
}

export function filterTodos(todos: TodoItem[], filter: TodoFilter): TodoItem[] {
  switch (filter) {
    case "active":
      return todos.filter((todo) => todo.status === "pending" || todo.status === "in_progress" || todo.status === "blocked");
    case "completed":
      return todos.filter((todo) => todo.status === "completed");
    case "blocked":
      return todos.filter((todo) => todo.status === "blocked");
    case "all":
      return todos.filter((todo) => todo.status !== "deleted");
  }
}

function formatAgentBadge(todo: TodoItem): string {
  const owner = todo.agentId || todo.agentRole;
  return owner ? ` [${owner}]` : "";
}

function priorityLabel(priority: TodoItem["priority"]): string {
  return { low: "低", medium: "中", high: "高", urgent: "紧急" }[priority];
}
