import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createGuGuGuGunToolConfig,
  loadGuGuGuGunToolConfig,
  saveGuGuGuGunToolConfig,
} from "../src/config.js";

describe("GuGuGuGun-tool 配置", () => {
  it("默认同时启用 todo 与 subagent，并提供安全的 subagent 默认值", () => {
    const config = createGuGuGuGunToolConfig({});

    expect(config.todo.enabled).toBe(true);
    expect(config.subagent.enabled).toBe(true);
    expect(config.subagent.maxParallelTasks).toBe(8);
    expect(config.subagent.maxConcurrency).toBe(4);
    expect(config.subagent.agentScope).toBe("user");
    expect(config.subagent.confirmProjectAgents).toBe(true);
    expect(config.subagent.registerPrompts).toBe(true);
  });

  it("支持通过环境变量分别关闭 todo 与 subagent", () => {
    const config = createGuGuGuGunToolConfig({
      GUGUGUGUN_TOOL_TODO: "off",
      GUGUGUGUN_TOOL_SUBAGENT: "false",
    });

    expect(config.todo.enabled).toBe(false);
    expect(config.subagent.enabled).toBe(false);
  });

  it("支持通过环境变量调整 subagent 并行、并发、scope 与项目 agent 确认策略", () => {
    const config = createGuGuGuGunToolConfig({
      GUGUGUGUN_TOOL_SUBAGENT_MAX_PARALLEL_TASKS: "12",
      GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY: "6",
      GUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE: "both",
      GUGUGUGUN_TOOL_SUBAGENT_CONFIRM_PROJECT_AGENTS: "no",
      GUGUGUGUN_TOOL_SUBAGENT_PROMPTS: "0",
    });

    expect(config.subagent.maxParallelTasks).toBe(12);
    expect(config.subagent.maxConcurrency).toBe(6);
    expect(config.subagent.agentScope).toBe("both");
    expect(config.subagent.confirmProjectAgents).toBe(false);
    expect(config.subagent.registerPrompts).toBe(false);
  });

  it("非法数值会回退默认值，且并发不会超过并行上限", () => {
    const config = createGuGuGuGunToolConfig({
      GUGUGUGUN_TOOL_SUBAGENT_MAX_PARALLEL_TASKS: "bad",
      GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY: "99",
      GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE: "unsafe",
    });

    expect(config.subagent.maxParallelTasks).toBe(8);
    expect(config.subagent.maxConcurrency).toBe(8);
    expect(config.subagent.agentScope).toBe("user");
  });

  it("保存后的配置可在下一次启动时从持久化文件恢复", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gugugugun-tool-config-"));
    const configPath = path.join(dir, "config.json");

    try {
      const saved = createGuGuGuGunToolConfig({
        GUGUGUGUN_TOOL_TODO: "off",
        GUGUGUGUN_TOOL_SUBAGENT_MAX_PARALLEL_TASKS: "12",
        GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY: "6",
        GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE: "both",
        GUGUGUGUN_TOOL_SUBAGENT_CONFIRM_PROJECT_AGENTS: "off",
        GUGUGUGUN_TOOL_SUBAGENT_PROMPTS: "off",
      });

      saveGuGuGuGunToolConfig(saved, configPath);

      const loaded = loadGuGuGuGunToolConfig({ configPath, env: {} });

      expect(loaded).toEqual(saved);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("持久化文件缺失或损坏时使用环境变量默认值", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gugugugun-tool-config-"));
    const missingPath = path.join(dir, "missing.json");
    const brokenPath = path.join(dir, "broken.json");

    try {
      const env = {
        GUGUGUGUN_TOOL_TODO: "off",
        GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE: "project",
      };

      expect(loadGuGuGuGunToolConfig({ configPath: missingPath, env }).todo.enabled).toBe(false);

      writeFileSync(brokenPath, "{ broken json", "utf8");
      const loaded = loadGuGuGuGunToolConfig({ configPath: brokenPath, env });

      expect(loaded.todo.enabled).toBe(false);
      expect(loaded.subagent.agentScope).toBe("project");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
