import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SettingItem } from "@mariozechner/pi-tui";
import type { AgentScope } from "./subagent/agents.js";

export interface TodoFeatureConfig {
  enabled: boolean;
}

export interface SubagentFeatureConfig {
  enabled: boolean;
  maxParallelTasks: number;
  maxConcurrency: number;
  agentScope: AgentScope;
  confirmProjectAgents: boolean;
  registerPrompts: boolean;
}

export interface GuGuGuGunToolConfig {
  todo: TodoFeatureConfig;
  subagent: SubagentFeatureConfig;
}

export interface GuGuGuGunToolConfigState {
  config: GuGuGuGunToolConfig;
}

export interface LoadGuGuGuGunToolConfigOptions {
  configPath?: string;
  env?: EnvLike;
}

type PersistedGuGuGuGunToolConfig = Partial<{
  todo: Partial<TodoFeatureConfig>;
  subagent: Partial<SubagentFeatureConfig>;
}>;

type EnvLike = Record<string, string | undefined>;

const DEFAULT_MAX_PARALLEL_TASKS = 8;
const DEFAULT_MAX_CONCURRENCY = 4;
const CONFIG_FILE_NAME = "config.json";
const BOOLEAN_VALUES = ["on", "off"] as const;
const AGENT_SCOPE_VALUES = ["user", "project", "both"] as const;
const PARALLEL_TASK_VALUES = ["1", "2", "3", "4", "6", "8", "12", "16"] as const;
const CONCURRENCY_VALUES = ["1", "2", "3", "4", "6", "8"] as const;

function readBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on", "enable", "enabled"].includes(normalized)) return true;
  if (["0", "false", "no", "off", "disable", "disabled"].includes(normalized)) return false;
  return defaultValue;
}

function readPositiveInteger(value: string | undefined, defaultValue: number): number {
  if (value === undefined) return defaultValue;
  const parsed = Number(value.trim());
  if (!Number.isInteger(parsed) || parsed <= 0) return defaultValue;
  return parsed;
}

function readAgentScope(value: string | undefined, defaultValue: AgentScope): AgentScope {
  if (value === undefined) return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (normalized === "user" || normalized === "project" || normalized === "both") return normalized;
  return defaultValue;
}

function readPersistedBoolean(value: unknown, defaultValue: boolean): boolean {
  return typeof value === "boolean" ? value : defaultValue;
}

function readPersistedPositiveInteger(value: unknown, defaultValue: number): number {
  return Number.isInteger(value) && Number(value) > 0 ? Number(value) : defaultValue;
}

function readPersistedAgentScope(value: unknown, defaultValue: AgentScope): AgentScope {
  return value === "user" || value === "project" || value === "both" ? value : defaultValue;
}

function boolValue(value: boolean): "on" | "off" {
  return value ? "on" : "off";
}

function parsePanelBoolean(value: string): boolean | undefined {
  if (value === "on") return true;
  if (value === "off") return false;
  return undefined;
}

function parsePanelPositiveInteger(value: string): number | undefined {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return undefined;
  return parsed;
}

function cloneConfig(config: GuGuGuGunToolConfig): GuGuGuGunToolConfig {
  return {
    todo: { ...config.todo },
    subagent: { ...config.subagent },
  };
}

function normalizeSubagentConfig(config: GuGuGuGunToolConfig): GuGuGuGunToolConfig {
  const next = cloneConfig(config);
  next.subagent.maxConcurrency = Math.min(next.subagent.maxConcurrency, next.subagent.maxParallelTasks);
  return next;
}

function getDefaultConfigPath(env: EnvLike = process.env): string {
  const explicitPath = env.GUGUGUGUN_TOOL_CONFIG_PATH?.trim();
  if (explicitPath) return explicitPath;

  const homeDir = env.HOME?.trim() || env.USERPROFILE?.trim();
  const baseDir = env.PI_CONFIG_HOME?.trim() || env.XDG_CONFIG_HOME?.trim() || join(homeDir || process.cwd(), ".pi", "agent");
  return join(baseDir, "gugugugun-tool", CONFIG_FILE_NAME);
}

function mergePersistedConfig(
  baseConfig: GuGuGuGunToolConfig,
  persisted: PersistedGuGuGuGunToolConfig,
): GuGuGuGunToolConfig {
  const next = cloneConfig(baseConfig);

  next.todo.enabled = readPersistedBoolean(persisted.todo?.enabled, next.todo.enabled);
  next.subagent.enabled = readPersistedBoolean(persisted.subagent?.enabled, next.subagent.enabled);
  next.subagent.maxParallelTasks = readPersistedPositiveInteger(
    persisted.subagent?.maxParallelTasks,
    next.subagent.maxParallelTasks,
  );
  next.subagent.maxConcurrency = readPersistedPositiveInteger(
    persisted.subagent?.maxConcurrency,
    next.subagent.maxConcurrency,
  );
  next.subagent.agentScope = readPersistedAgentScope(persisted.subagent?.agentScope, next.subagent.agentScope);
  next.subagent.confirmProjectAgents = readPersistedBoolean(
    persisted.subagent?.confirmProjectAgents,
    next.subagent.confirmProjectAgents,
  );
  next.subagent.registerPrompts = readPersistedBoolean(persisted.subagent?.registerPrompts, next.subagent.registerPrompts);

  return normalizeSubagentConfig(next);
}

export function createGuGuGuGunToolConfig(env: EnvLike = process.env): GuGuGuGunToolConfig {
  const maxParallelTasks = readPositiveInteger(
    env.GUGUGUGUN_TOOL_SUBAGENT_MAX_PARALLEL_TASKS,
    DEFAULT_MAX_PARALLEL_TASKS,
  );
  const requestedMaxConcurrency = readPositiveInteger(
    env.GUGUGUGUN_TOOL_SUBAGENT_MAX_CONCURRENCY,
    DEFAULT_MAX_CONCURRENCY,
  );

  return {
    todo: {
      enabled: readBoolean(env.GUGUGUGUN_TOOL_TODO, true),
    },
    subagent: {
      enabled: readBoolean(env.GUGUGUGUN_TOOL_SUBAGENT, true),
      maxParallelTasks,
      maxConcurrency: Math.min(requestedMaxConcurrency, maxParallelTasks),
      agentScope: readAgentScope(env.GUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE ?? env.GUGUGUGUN_TOOL_SUBAGENT_AGENT_SCOPE, "user"),
      confirmProjectAgents: readBoolean(env.GUGUGUGUN_TOOL_SUBAGENT_CONFIRM_PROJECT_AGENTS, true),
      registerPrompts: readBoolean(env.GUGUGUGUN_TOOL_SUBAGENT_PROMPTS, true),
    },
  };
}

export function loadGuGuGuGunToolConfig(options: LoadGuGuGuGunToolConfigOptions = {}): GuGuGuGunToolConfig {
  const env = options.env ?? process.env;
  const baseConfig = createGuGuGuGunToolConfig(env);
  const configPath = options.configPath ?? getDefaultConfigPath(env);

  if (!existsSync(configPath)) return baseConfig;

  try {
    const rawConfig = JSON.parse(readFileSync(configPath, "utf8")) as PersistedGuGuGuGunToolConfig;
    return mergePersistedConfig(baseConfig, rawConfig);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[gugugugun-tool] Failed to load persisted config from ${configPath}: ${message}`);
    return baseConfig;
  }
}

export function saveGuGuGuGunToolConfig(config: GuGuGuGunToolConfig, configPath = getDefaultConfigPath()): void {
  try {
    mkdirSync(dirname(configPath), { recursive: true });
    const tempPath = `${configPath}.tmp-${process.pid}-${Date.now()}`;
    // 采用临时文件再 rename，避免进程中断时留下半截 JSON 配置。
    writeFileSync(tempPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
    renameSync(tempPath, configPath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[gugugugun-tool] Failed to save persisted config to ${configPath}: ${message}`);
  }
}

export function createPanelSettingItems(config: GuGuGuGunToolConfig): SettingItem[] {
  return [
    {
      id: "todo.enabled",
      label: "Todo 工具与 /todos 命令",
      currentValue: boolValue(config.todo.enabled),
      values: [...BOOLEAN_VALUES],
    },
    {
      id: "subagent.enabled",
      label: "Subagent 工具",
      currentValue: boolValue(config.subagent.enabled),
      values: [...BOOLEAN_VALUES],
    },
    {
      id: "subagent.agentScope",
      label: "Subagent 默认 agent scope",
      currentValue: config.subagent.agentScope,
      values: [...AGENT_SCOPE_VALUES],
    },
    {
      id: "subagent.confirmProjectAgents",
      label: "运行项目级 agents 前确认",
      currentValue: boolValue(config.subagent.confirmProjectAgents),
      values: [...BOOLEAN_VALUES],
    },
    {
      id: "subagent.registerPrompts",
      label: "注册内置 subagent prompts",
      currentValue: boolValue(config.subagent.registerPrompts),
      values: [...BOOLEAN_VALUES],
    },
    {
      id: "subagent.maxParallelTasks",
      label: "Subagent parallel 最大任务数",
      currentValue: String(config.subagent.maxParallelTasks),
      values: [...PARALLEL_TASK_VALUES],
    },
    {
      id: "subagent.maxConcurrency",
      label: "Subagent parallel 实际并发数",
      currentValue: String(config.subagent.maxConcurrency),
      values: [...CONCURRENCY_VALUES],
    },
  ];
}

export function applyGuGuGuGunToolConfigPatch(
  config: GuGuGuGunToolConfig,
  id: string,
  newValue: string,
): GuGuGuGunToolConfig {
  const next = cloneConfig(config);

  switch (id) {
    case "todo.enabled": {
      const enabled = parsePanelBoolean(newValue);
      if (enabled === undefined) return config;
      next.todo.enabled = enabled;
      return next;
    }
    case "subagent.enabled": {
      const enabled = parsePanelBoolean(newValue);
      if (enabled === undefined) return config;
      next.subagent.enabled = enabled;
      return next;
    }
    case "subagent.agentScope": {
      if (!AGENT_SCOPE_VALUES.includes(newValue as AgentScope)) return config;
      next.subagent.agentScope = newValue as AgentScope;
      return next;
    }
    case "subagent.confirmProjectAgents": {
      const enabled = parsePanelBoolean(newValue);
      if (enabled === undefined) return config;
      next.subagent.confirmProjectAgents = enabled;
      return next;
    }
    case "subagent.registerPrompts": {
      const enabled = parsePanelBoolean(newValue);
      if (enabled === undefined) return config;
      next.subagent.registerPrompts = enabled;
      return next;
    }
    case "subagent.maxParallelTasks": {
      const value = parsePanelPositiveInteger(newValue);
      if (value === undefined) return config;
      next.subagent.maxParallelTasks = value;
      return normalizeSubagentConfig(next);
    }
    case "subagent.maxConcurrency": {
      const value = parsePanelPositiveInteger(newValue);
      if (value === undefined) return config;
      next.subagent.maxConcurrency = value;
      return normalizeSubagentConfig(next);
    }
    default:
      return config;
  }
}
