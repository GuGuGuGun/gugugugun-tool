import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { describe, expect, it } from "vitest";
import type { SubagentFeatureConfig } from "../src/config.js";
import { registerSubagentFeature } from "../src/subagent/tool.js";

function baseConfig(): SubagentFeatureConfig {
  return {
    enabled: true,
    maxParallelTasks: 8,
    maxConcurrency: 4,
    agentScope: "user",
    confirmProjectAgents: true,
    registerPrompts: true,
  };
}

function createPiStub(existingTools: Array<{ name: string }> = []) {
  const registeredTools: string[] = [];
  const eventHandlers = new Map<string, Array<() => void>>();
  let runtimeReady = false;
  const pi = {
    getAllTools: () => {
      if (!runtimeReady) throw new Error("扩展运行时尚未初始化");
      return [...existingTools, ...registeredTools.map((name) => ({ name }))];
    },
    on: (eventName: string, handler: () => void) => {
      const handlers = eventHandlers.get(eventName) ?? [];
      handlers.push(handler);
      eventHandlers.set(eventName, handlers);
    },
    registerTool: (tool: { name: string }) => {
      registeredTools.push(tool.name);
    },
    registerCommand: () => undefined,
  } as unknown as ExtensionAPI;

  const emit = (eventName: string) => {
    runtimeReady = true;
    for (const handler of eventHandlers.get(eventName) ?? []) handler();
  };

  return { pi, registeredTools, eventHandlers, emit };
}

describe("Subagent 工具注册", () => {
  it("加载阶段不调用 getAllTools，避免触发 Pi 扩展运行时未初始化错误", () => {
    const { pi, registeredTools, eventHandlers } = createPiStub();

    expect(() => registerSubagentFeature(pi, baseConfig())).not.toThrow();

    expect(registeredTools).toEqual([]);
    expect([...eventHandlers.keys()]).toEqual(["resources_discover", "session_start", "session_tree", "agent_end", "session_shutdown"]);
  });

  it("已有同名 subagent 工具时在 session_start 跳过 subagent 注册，但仍注册 agent_orchestrator", () => {
    const { pi, registeredTools, emit } = createPiStub([{ name: "subagent" }]);

    registerSubagentFeature(pi, baseConfig());
    emit("session_start");

    expect(registeredTools).toEqual(["agent_orchestrator"]);
  });

  it("没有同名工具时在 session_start 注册内置 subagent 与 agent_orchestrator 工具", () => {
    const { pi, registeredTools, emit } = createPiStub();

    registerSubagentFeature(pi, baseConfig());
    emit("session_start");

    expect(registeredTools).toEqual(["subagent", "agent_orchestrator"]);
  });

  it("已有同名 agent_orchestrator 工具时只跳过编排器注册", () => {
    const { pi, registeredTools, emit } = createPiStub([{ name: "agent_orchestrator" }]);

    registerSubagentFeature(pi, baseConfig());
    emit("session_start");

    expect(registeredTools).toEqual(["subagent"]);
  });
});
