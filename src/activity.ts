import type { TodoItem, TodoState } from "./types.js";

export const TODO_WORKING_STATUS_KEY = "gugugugun-todo-activity";

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export function getCurrentActivity(state: TodoState): TodoItem | undefined {
  return getCurrentActivities(state)[0];
}

export function getCurrentActivities(state: TodoState): TodoItem[] {
  return state.todos.filter((todo) => todo.status === "in_progress");
}

export function getCurrentActivityText(state: TodoState): string | undefined {
  const current = getCurrentActivity(state);
  return current ? formatActivityTodo(current) : undefined;
}

export function formatCurrentActivityMessage(state: TodoState): string | undefined {
  const activities = getCurrentActivities(state).map(formatActivityTodo);
  if (activities.length === 0) return undefined;
  return `正在做：${activities.join("；")}`;
}

function formatActivityTodo(todo: TodoItem): string {
  const text = todo.activeForm?.trim() || todo.title;
  return todo.agentId ? `${todo.agentId}: ${text}` : text;
}

export function createTodoWorkingIndicator(colorize: (text: string) => string): { frames: string[]; intervalMs: number } {
  return {
    frames: SPINNER_FRAMES.map((frame) => colorize(frame)),
    intervalMs: 80,
  };
}
