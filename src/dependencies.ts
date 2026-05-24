import type { TodoItem } from "./types.js";

export function hasUnfinishedDependencies(todo: TodoItem, todos: TodoItem[]): boolean {
  return todo.blockedBy.some((id) => todos.find((item) => item.id === id)?.status !== "completed");
}

export function findMissingDependencyIds(blockedBy: string[], todos: TodoItem[]): string[] {
  const ids = new Set(todos.filter((todo) => todo.status !== "deleted").map((todo) => todo.id));
  return blockedBy.filter((id) => !ids.has(id));
}

export function findDependents(todoId: string, todos: TodoItem[]): TodoItem[] {
  return todos.filter((todo) => todo.status !== "deleted" && todo.blockedBy.includes(todoId));
}

export function wouldCreateCycle(todoId: string, blockedBy: string[], todos: TodoItem[]): boolean {
  const graph = new Map<string, string[]>();
  for (const todo of todos) {
    if (todo.status !== "deleted") graph.set(todo.id, [...todo.blockedBy]);
  }
  graph.set(todoId, [...blockedBy]);

  const visiting = new Set<string>();
  const visited = new Set<string>();

  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const depId of graph.get(id) ?? []) {
      if (visit(depId)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };

  return visit(todoId);
}

export function normalizeBlockedBy(blockedBy: string[] | undefined, selfId?: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of blockedBy ?? []) {
    const value = id.trim();
    if (!value || value === selfId || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}
