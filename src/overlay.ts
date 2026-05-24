import type { ExtensionContext, ExtensionUIContext } from "@mariozechner/pi-coding-agent";
import { formatOverlayLines } from "./formatter.js";
import type { TodoState } from "./types.js";

export const TODO_WIDGET_KEY = "gugugugun-todos";

export class TodoOverlay {
  private hiddenCompletedIds = new Set<string>();
  private completedIdsPendingHide = new Set<string>();
  private ui: ExtensionUIContext | undefined;

  setUI(ctx: ExtensionUIContext): void {
    this.ui = ctx;
  }

  refresh(state: TodoState): void {
    if (!this.ui) return;
    this.ui.setWidget(TODO_WIDGET_KEY, this.getLines(state), { placement: "aboveEditor" });
  }

  getLines(state: TodoState): string[] | undefined {
    this.syncCompletedTracking(state);
    const lines = formatOverlayLines(state, { hiddenCompletedIds: this.hiddenCompletedIds });
    this.markDisplayedCompletedTasks(state);
    return lines;
  }

  resetCompletedDisplayState(): void {
    this.hiddenCompletedIds.clear();
    this.completedIdsPendingHide.clear();
  }

  hideCompletedTasksFromPreviousTurn(): void {
    for (const id of this.completedIdsPendingHide) this.hiddenCompletedIds.add(id);
    this.completedIdsPendingHide.clear();
  }

  dispose(): void {
    this.ui?.setWidget(TODO_WIDGET_KEY, undefined);
    this.ui = undefined;
    this.resetCompletedDisplayState();
  }

  private syncCompletedTracking(state: TodoState): void {
    const completedIds = new Set(state.todos.filter((todo) => todo.status === "completed").map((todo) => todo.id));
    pruneMissingIds(this.hiddenCompletedIds, completedIds);
    pruneMissingIds(this.completedIdsPendingHide, completedIds);
  }

  private markDisplayedCompletedTasks(state: TodoState): void {
    const displayedCompletedIds = state.todos
      .filter((todo) => todo.status === "completed" && !this.hiddenCompletedIds.has(todo.id))
      .map((todo) => todo.id);
    for (const id of displayedCompletedIds) this.completedIdsPendingHide.add(id);
  }
}

export function refreshTodoOverlay(ctx: ExtensionContext, state: TodoState, overlay?: TodoOverlay): void {
  if (!ctx.hasUI) return;
  if (overlay) {
    overlay.setUI(ctx.ui);
    overlay.refresh(state);
    return;
  }
  ctx.ui.setWidget(TODO_WIDGET_KEY, formatOverlayLines(state), { placement: "aboveEditor" });
}

function pruneMissingIds(target: Set<string>, existing: ReadonlySet<string>): void {
  for (const id of target) {
    if (!existing.has(id)) target.delete(id);
  }
}
