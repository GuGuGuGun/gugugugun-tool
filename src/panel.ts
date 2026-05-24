import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@mariozechner/pi-coding-agent";
import { getSettingsListTheme } from "@mariozechner/pi-coding-agent";
import { Container, type SettingItem, SettingsList, Text } from "@mariozechner/pi-tui";
import {
  applyGuGuGuGunToolConfigPatch,
  createPanelSettingItems,
  saveGuGuGuGunToolConfig,
  type GuGuGuGunToolConfig,
  type GuGuGuGunToolConfigState,
} from "./config.js";

const CONFIG_CUSTOM_TYPE = "gugugugun-tool-config";
const MANAGED_TOOL_NAMES = ["todo", "subagent"] as const;

export interface GuGuGuGunToolRuntime {
  getConfig(): GuGuGuGunToolConfig;
  setConfig(config: GuGuGuGunToolConfig, ctx?: ExtensionContext): void;
}

function readConfigFromBranch(ctx: ExtensionContext): GuGuGuGunToolConfig | undefined {
  let config: GuGuGuGunToolConfig | undefined;
  for (const entry of ctx.sessionManager.getBranch()) {
    if (entry.type !== "custom" || entry.customType !== CONFIG_CUSTOM_TYPE) continue;
    const data = entry.data as GuGuGuGunToolConfigState | undefined;
    if (data?.config) config = data.config;
  }
  return config;
}

function persistConfig(pi: ExtensionAPI, config: GuGuGuGunToolConfig): void {
  pi.appendEntry<GuGuGuGunToolConfigState>(CONFIG_CUSTOM_TYPE, { config });
  saveGuGuGuGunToolConfig(config);
}

function applyActiveTools(pi: ExtensionAPI, config: GuGuGuGunToolConfig): void {
  const active = new Set(pi.getActiveTools());
  const available = new Set(pi.getAllTools().map((tool) => tool.name));

  for (const toolName of MANAGED_TOOL_NAMES) {
    if (!available.has(toolName)) continue;
    const enabled = toolName === "todo" ? config.todo.enabled : config.subagent.enabled;
    if (enabled) active.add(toolName);
    else active.delete(toolName);
  }

  pi.setActiveTools(Array.from(active));
}

function formatStatus(config: GuGuGuGunToolConfig): string {
  const todo = config.todo.enabled ? "todo:on" : "todo:off";
  const subagent = config.subagent.enabled ? "subagent:on" : "subagent:off";
  return `${todo} ${subagent} scope:${config.subagent.agentScope} 并发:${config.subagent.maxConcurrency}/${config.subagent.maxParallelTasks}`;
}

function notifyRuntimeLimit(ctx: ExtensionCommandContext): void {
  ctx.ui.notify("工具启停会立即影响当前会话；prompt 注册变更需要 /reload 后完全生效。", "info");
}

export function registerGuGuGuGunToolPanel(
  pi: ExtensionAPI,
  runtime: GuGuGuGunToolRuntime,
): void {
  const restore = (ctx: ExtensionContext) => {
    const restored = readConfigFromBranch(ctx);
    if (restored) runtime.setConfig(restored, ctx);
    else runtime.setConfig(runtime.getConfig(), ctx);
  };

  pi.on("session_start", async (_event, ctx) => restore(ctx));
  pi.on("session_tree", async (_event, ctx) => restore(ctx));

  pi.registerCommand("GuGuGuGun-tool", {
    description: "打开 GuGuGuGun-tool 控制面板，启停 todo/subagent 并调整 subagent 配置。",
    handler: async (_args, ctx) => {
      let panelConfig = runtime.getConfig();
      let changed = false;

      await ctx.ui.custom((tui, theme, _kb, done) => {
        const container = new Container();
        container.addChild(new Text(theme.fg("accent", theme.bold("GuGuGuGun-tool 控制面板")), 1, 0));
        container.addChild(new Text(theme.fg("dim", "使用方向键选择，回车切换配置，Esc 关闭。"), 1, 0));

        const buildItems = (): SettingItem[] => createPanelSettingItems(panelConfig);
        const settingsList = new SettingsList(
          buildItems(),
          11,
          getSettingsListTheme(),
          (id, newValue) => {
            const next = applyGuGuGuGunToolConfigPatch(panelConfig, id, newValue);
            if (next === panelConfig) return;
            panelConfig = next;
            changed = true;
            runtime.setConfig(panelConfig, ctx);
            persistConfig(pi, panelConfig);
            ctx.ui.setStatus("gugugugun-tool", theme.fg("muted", formatStatus(panelConfig)));
          },
          () => done(undefined),
          { enableSearch: true },
        );

        container.addChild(settingsList);
        container.addChild(new Text(theme.fg("dim", "说明：prompt 注册变更需 /reload 后完全生效。"), 1, 0));

        return {
          render(width: number) {
            return container.render(width);
          },
          invalidate() {
            container.invalidate();
          },
          handleInput(data: string) {
            settingsList.handleInput?.(data);
            tui.requestRender();
          },
        };
      });

      if (changed) notifyRuntimeLimit(ctx);
      ctx.ui.setStatus("gugugugun-tool", ctx.ui.theme.fg("muted", formatStatus(runtime.getConfig())));
    },
  });
}

export function applyGuGuGuGunToolRuntimeState(pi: ExtensionAPI, config: GuGuGuGunToolConfig, ctx?: ExtensionContext): void {
  applyActiveTools(pi, config);
  if (ctx?.hasUI) ctx.ui.setStatus("gugugugun-tool", ctx.ui.theme.fg("muted", formatStatus(config)));
}
