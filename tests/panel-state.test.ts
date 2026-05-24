import { describe, expect, it } from "vitest";
import {
  applyGuGuGuGunToolConfigPatch,
  createGuGuGuGunToolConfig,
  createPanelSettingItems,
  type GuGuGuGunToolConfig,
} from "../src/config.js";

const baseConfig = (): GuGuGuGunToolConfig => createGuGuGuGunToolConfig({});

describe("GuGuGuGun-tool 控制面板状态", () => {
  it("生成用于 SettingsList 的配置项", () => {
    const items = createPanelSettingItems(baseConfig());

    expect(items.map((item) => item.id)).toEqual([
      "todo.enabled",
      "subagent.enabled",
      "subagent.agentScope",
      "subagent.confirmProjectAgents",
      "subagent.registerPrompts",
      "subagent.maxParallelTasks",
      "subagent.maxConcurrency",
    ]);
    expect(items.find((item) => item.id === "todo.enabled")?.currentValue).toBe("on");
    expect(items.find((item) => item.id === "subagent.agentScope")?.values).toEqual(["user", "project", "both"]);
  });

  it("可从控制面板变更布尔、枚举和数值配置", () => {
    let config = baseConfig();

    config = applyGuGuGuGunToolConfigPatch(config, "todo.enabled", "off");
    config = applyGuGuGuGunToolConfigPatch(config, "subagent.agentScope", "both");
    config = applyGuGuGuGunToolConfigPatch(config, "subagent.maxParallelTasks", "12");
    config = applyGuGuGuGunToolConfigPatch(config, "subagent.maxConcurrency", "6");

    expect(config.todo.enabled).toBe(false);
    expect(config.subagent.agentScope).toBe("both");
    expect(config.subagent.maxParallelTasks).toBe(12);
    expect(config.subagent.maxConcurrency).toBe(6);
  });

  it("调整最大任务数时会钳制并发数", () => {
    let config = baseConfig();
    config = applyGuGuGuGunToolConfigPatch(config, "subagent.maxConcurrency", "8");
    config = applyGuGuGuGunToolConfigPatch(config, "subagent.maxParallelTasks", "3");

    expect(config.subagent.maxParallelTasks).toBe(3);
    expect(config.subagent.maxConcurrency).toBe(3);
  });

  it("非法控制面板输入不会破坏现有配置", () => {
    const config = baseConfig();

    expect(applyGuGuGuGunToolConfigPatch(config, "subagent.agentScope", "unsafe")).toEqual(config);
    expect(applyGuGuGuGunToolConfigPatch(config, "subagent.maxConcurrency", "bad")).toEqual(config);
    expect(applyGuGuGuGunToolConfigPatch(config, "unknown", "off")).toEqual(config);
  });
});
