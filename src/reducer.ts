import { findDependents, findMissingDependencyIds, hasUnfinishedDependencies, normalizeBlockedBy, wouldCreateCycle } from "./dependencies.js";
import type { TodoAction, TodoActionResult, TodoItem, TodoState } from "./types.js";

export function createInitialState(): TodoState {
  return { todos: [], nextNumber: 1 };
}

export function cloneState(state: TodoState): TodoState {
  return { nextNumber: state.nextNumber, todos: state.todos.map((todo) => ({ ...todo, blockedBy: [...todo.blockedBy] })) };
}

export function reduceTodoAction(state: TodoState, action: TodoAction, now: () => string = () => new Date().toISOString()): TodoActionResult {
  const next = cloneState(state);

  switch (action.action) {
    case "create":
      return createTodo(next, action, now());
    case "update":
      return updateTodo(next, action, now());
    case "complete":
      return completeTodo(next, action.id, now());
    case "delete":
      return deleteTodo(next, action.id, now());
    case "clear":
      return clearTodos(next, action.includeCompleted === true, action.purgeDeleted === true, action.agentId, now());
    case "list": {
      const todos = filterTodosForAction(next.todos, {
        includeDeleted: action.includeDeleted === true,
        agentId: action.agentId,
        agentRole: action.agentRole,
      });
      return ok(next, `共 ${todos.length} 项待办。`, { todos });
    }
    case "get": {
      const todo = findExisting(next, action.id);
      if (!todo) return fail(next, `未找到任务 ${action.id}。`);
      return ok(next, `找到任务 ${action.id}。`, { todo });
    }
  }
}

function createTodo(state: TodoState, action: Extract<TodoAction, { action: "create" }>, timestamp: string): TodoActionResult {
  const title = action.title.trim();
  if (!title) return fail(state, "任务标题不能为空。");

  const id = `todo-${state.nextNumber}`;
  const blockedBy = normalizeBlockedBy(action.blockedBy, id);
  const missing = findMissingDependencyIds(blockedBy, state.todos);
  if (missing.length) return fail(state, `依赖任务不存在：${missing.join(", ")}。`);
  if (wouldCreateCycle(id, blockedBy, state.todos)) return fail(state, "不能创建循环依赖。");

  const todo: TodoItem = {
    id,
    title,
    description: cleanOptional(action.description),
    activeForm: cleanOptional(action.activeForm),
    agentId: cleanOptional(action.agentId),
    agentRole: cleanOptional(action.agentRole),
    status: "pending",
    priority: action.priority ?? "medium",
    blockedBy,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  state.todos.push(todo);
  state.nextNumber += 1;
  state.nextNumber = Math.max(state.nextNumber, getNextNumberFromTodos(state.todos));
  syncBlockedStatus(state, timestamp);
  return ok(state, `已创建任务 ${id}。`, { todo: state.todos[state.todos.length - 1] });
}

function updateTodo(state: TodoState, action: Extract<TodoAction, { action: "update" }>, timestamp: string): TodoActionResult {
  const todo = findExisting(state, action.id);
  if (!todo) return fail(state, `未找到任务 ${action.id}。`);

  const blockedBy = action.blockedBy === undefined ? todo.blockedBy : normalizeBlockedBy(action.blockedBy, todo.id);
  const missing = findMissingDependencyIds(blockedBy, state.todos);
  if (missing.length) return fail(state, `依赖任务不存在：${missing.join(", ")}。`);
  if (wouldCreateCycle(todo.id, blockedBy, state.todos)) return fail(state, "不能创建循环依赖。");

  if (action.title !== undefined) {
    const title = action.title.trim();
    if (!title) return fail(state, "任务标题不能为空。");
    todo.title = title;
  }
  if (action.description !== undefined) todo.description = cleanOptional(action.description);
  if (action.activeForm !== undefined) todo.activeForm = cleanOptional(action.activeForm);
  if (action.agentId !== undefined) todo.agentId = cleanOptional(action.agentId);
  if (action.agentRole !== undefined) todo.agentRole = cleanOptional(action.agentRole);
  if (action.priority !== undefined) todo.priority = action.priority;
  if (action.status !== undefined) todo.status = action.status;
  todo.blockedBy = blockedBy;
  todo.updatedAt = timestamp;

  syncBlockedStatus(state, timestamp);
  return ok(state, `已更新任务 ${todo.id}。`, { todo });
}

function completeTodo(state: TodoState, id: string, timestamp: string): TodoActionResult {
  const todo = findExisting(state, id);
  if (!todo) return fail(state, `未找到任务 ${id}。`);
  todo.status = "completed";
  todo.updatedAt = timestamp;
  syncBlockedStatus(state, timestamp);
  return ok(state, `已完成任务 ${id}。`, { todo });
}

function deleteTodo(state: TodoState, id: string, timestamp: string): TodoActionResult {
  const todo = findExisting(state, id);
  if (!todo) return fail(state, `未找到任务 ${id}。`);
  const dependents = findDependents(id, state.todos);
  if (dependents.length) return fail(state, `任务 ${id} 正在被任务依赖：${dependents.map((item) => item.id).join(", ")}。`);
  todo.status = "deleted";
  todo.updatedAt = timestamp;
  return ok(state, `已删除任务 ${id}。`, { todo });
}

function clearTodos(state: TodoState, includeCompleted: boolean, purgeDeleted: boolean, agentId: string | undefined, timestamp: string): TodoActionResult {
  if (purgeDeleted) state.todos = state.todos.filter((todo) => todo.status !== "deleted");

  let deletedCount = 0;
  const skippedIds: string[] = [];
  for (const todo of state.todos) {
    if (todo.status === "deleted") continue;
    if (agentId && todo.agentId !== agentId) continue;
    if (todo.status === "completed" && !includeCompleted) continue;

    const dependents = findDependents(todo.id, state.todos);
    if (dependents.length) {
      skippedIds.push(todo.id);
      continue;
    }
    todo.status = "deleted";
    todo.updatedAt = timestamp;
    deletedCount += 1;
  }

  if (purgeDeleted) state.todos = state.todos.filter((todo) => todo.status !== "deleted");

  const suffix = skippedIds.length ? `，跳过 ${skippedIds.length} 项被依赖任务：${skippedIds.join(", ")}` : "";
  return ok(state, `已清理 ${deletedCount} 项任务${suffix}。`, { skippedIds });
}

function syncBlockedStatus(state: TodoState, timestamp: string): void {
  // 依赖状态联动只处理活跃任务，避免删除或已完成任务被隐式回滚。
  for (const todo of state.todos) {
    if (todo.status === "deleted" || todo.status === "completed") continue;
    const shouldBlock = todo.blockedBy.length > 0 && hasUnfinishedDependencies(todo, state.todos);
    if (shouldBlock && todo.status !== "blocked") {
      todo.status = "blocked";
      todo.updatedAt = timestamp;
    } else if (!shouldBlock && todo.status === "blocked") {
      todo.status = "pending";
      todo.updatedAt = timestamp;
    }
  }
}

function findExisting(state: TodoState, id: string): TodoItem | undefined {
  return state.todos.find((todo) => todo.id === id && todo.status !== "deleted");
}

function filterTodosForAction(
  todos: TodoItem[],
  options: { includeDeleted: boolean; agentId?: string; agentRole?: string },
): TodoItem[] {
  return todos.filter((todo) => {
    if (!options.includeDeleted && todo.status === "deleted") return false;
    if (options.agentId && todo.agentId !== options.agentId) return false;
    if (options.agentRole && todo.agentRole !== options.agentRole) return false;
    return true;
  });
}

function cleanOptional(value: string | undefined): string | undefined {
  const cleaned = value?.trim();
  return cleaned ? cleaned : undefined;
}

function getNextNumberFromTodos(todos: TodoItem[]): number {
  let max = 0;
  for (const todo of todos) {
    const match = /^todo-(\d+)$/.exec(todo.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max + 1;
}

function ok(state: TodoState, message: string, extra: Partial<TodoActionResult> = {}): TodoActionResult {
  return { ok: true, state, message, ...extra };
}

function fail(state: TodoState, error: string): TodoActionResult {
  return { ok: false, state, message: error, error };
}
