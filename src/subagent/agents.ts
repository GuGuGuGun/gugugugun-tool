/**
 * Agent discovery and configuration for enhanced pi subagents.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { getAgentDir, parseFrontmatter } from "@mariozechner/pi-coding-agent";

export type AgentScope = "user" | "project" | "both";
export type PermissionMode = "default" | "readonly" | "ask" | "dangerous";
export type AgentMemoryMode = "none" | "project" | "session";
export type AgentIsolationMode = "none" | "worktree";

export interface AgentConfig {
	name: string;
	description: string;
	tools?: string[];
	model?: string;
	permissionMode: PermissionMode;
	maxTurns?: number;
	memory: AgentMemoryMode;
	background: boolean;
	isolation: AgentIsolationMode;
	outputContract?: string;
	systemPrompt: string;
	source: "package" | "user" | "project";
	filePath: string;
}

export interface AgentDiscoveryResult {
	agents: AgentConfig[];
	projectAgentsDir: string | null;
}

type RawFrontmatter = Record<string, unknown>;

const DEFAULT_PERMISSION_MODE: PermissionMode = "default";
const DEFAULT_MEMORY_MODE: AgentMemoryMode = "none";
const DEFAULT_ISOLATION_MODE: AgentIsolationMode = "none";
const SOURCE_DIR = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_DIR = path.resolve(SOURCE_DIR, "..", "..");

function parseString(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : undefined;
}

export function parseToolList(value: unknown): string[] | undefined {
	if (Array.isArray(value)) {
		const tools = value.map((item) => parseString(item)).filter((item): item is string => Boolean(item));
		return tools.length > 0 ? tools : undefined;
	}

	const text = parseString(value);
	if (!text) return undefined;

	const tools = text
		.split(",")
		.map((tool) => tool.trim())
		.filter(Boolean);
	return tools.length > 0 ? tools : undefined;
}

function parseBoolean(value: unknown, defaultValue: boolean): boolean {
	if (typeof value === "boolean") return value;
	if (typeof value === "string") {
		const normalized = value.trim().toLowerCase();
		if (["true", "yes", "1", "on"].includes(normalized)) return true;
		if (["false", "no", "0", "off"].includes(normalized)) return false;
	}
	return defaultValue;
}

function parsePositiveInteger(value: unknown): number | undefined {
	const numericValue = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : NaN;
	if (!Number.isInteger(numericValue) || numericValue <= 0) return undefined;
	return numericValue;
}

function parseEnum<T extends string>(value: unknown, allowed: readonly T[], defaultValue: T): T {
	const text = parseString(value)?.toLowerCase();
	if (!text) return defaultValue;
	return allowed.includes(text as T) ? (text as T) : defaultValue;
}

function buildEnhancedSystemPrompt(agent: AgentConfig, body: string): string {
	const metadata = [
		`- agent: ${agent.name}`,
		`- source: ${agent.source}`,
		`- permissionMode: ${agent.permissionMode}`,
		`- memory: ${agent.memory}`,
		`- isolation: ${agent.isolation}`,
		agent.maxTurns ? `- maxTurns: ${agent.maxTurns}` : undefined,
		agent.outputContract ? `- outputContract: ${agent.outputContract}` : undefined,
	]
		.filter(Boolean)
		.join("\n");

	return [
		body.trim(),
		"",
		"## pi subagent 运行边界",
		"你是由 pi 主 agent 启动的独立 subagent。你的职责是完成被委派的单一任务，并把结果结构化返回给主 agent。",
		"",
		metadata,
		"",
		"强制规则：",
		"1. 严格执行收到的 Task，不要擅自扩大范围。",
		"2. 不要创建新的 subagent，也不要要求主 agent 递归委派。",
		"3. 工具调用之间保持简洁，不输出无意义解释。",
		"4. 若权限、工具或上下文不足，明确说明缺口与建议的下一步。",
		"5. 最终报告必须使用中文，并包含：范围、结论、关键文件、变更文件、验证结果、风险或遗留问题。",
	].join("\n");
}

export function parseAgentConfig(
	frontmatter: RawFrontmatter,
	body: string,
	source: "package" | "user" | "project",
	filePath: string,
): AgentConfig | null {
	const name = parseString(frontmatter.name);
	const description = parseString(frontmatter.description);
	if (!name || !description) return null;

	const baseConfig: AgentConfig = {
		name,
		description,
		tools: parseToolList(frontmatter.tools),
		model: parseString(frontmatter.model),
		permissionMode: parseEnum(
			frontmatter.permissionMode,
			["default", "readonly", "ask", "dangerous"] as const,
			DEFAULT_PERMISSION_MODE,
		),
		maxTurns: parsePositiveInteger(frontmatter.maxTurns),
		memory: parseEnum(frontmatter.memory, ["none", "project", "session"] as const, DEFAULT_MEMORY_MODE),
		background: parseBoolean(frontmatter.background, false),
		isolation: parseEnum(frontmatter.isolation, ["none", "worktree"] as const, DEFAULT_ISOLATION_MODE),
		outputContract: parseString(frontmatter.outputContract),
		systemPrompt: "",
		source,
		filePath,
	};

	return {
		...baseConfig,
		systemPrompt: buildEnhancedSystemPrompt(baseConfig, body),
	};
}

function loadAgentsFromDir(dir: string, source: "package" | "user" | "project"): AgentConfig[] {
	const agents: AgentConfig[] = [];

	if (!fs.existsSync(dir)) {
		return agents;
	}

	let entries: fs.Dirent[];
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return agents;
	}

	for (const entry of entries) {
		if (!entry.name.endsWith(".md")) continue;
		if (!entry.isFile() && !entry.isSymbolicLink()) continue;

		const filePath = path.join(dir, entry.name);
		let content: string;
		try {
			content = fs.readFileSync(filePath, "utf-8");
		} catch {
			continue;
		}

		const { frontmatter, body } = parseFrontmatter<RawFrontmatter>(content);
		const agent = parseAgentConfig(frontmatter, body, source, filePath);
		if (agent) agents.push(agent);
	}

	return agents;
}

function isDirectory(p: string): boolean {
	try {
		return fs.statSync(p).isDirectory();
	} catch {
		return false;
	}
}

function findNearestProjectAgentsDir(cwd: string): string | null {
	let currentDir = cwd;
	while (true) {
		const candidate = path.join(currentDir, ".pi", "agents");
		if (isDirectory(candidate)) return candidate;

		const parentDir = path.dirname(currentDir);
		if (parentDir === currentDir) return null;
		currentDir = parentDir;
	}
}

export function discoverAgents(cwd: string, scope: AgentScope): AgentDiscoveryResult {
	const packageDir = path.join(PACKAGE_DIR, "agents");
	const userDir = path.join(getAgentDir(), "agents");
	const projectAgentsDir = findNearestProjectAgentsDir(cwd);

	const packageAgents = scope === "project" ? [] : loadAgentsFromDir(packageDir, "package");
	const userAgents = scope === "project" ? [] : loadAgentsFromDir(userDir, "user");
	const projectAgents = scope === "user" || !projectAgentsDir ? [] : loadAgentsFromDir(projectAgentsDir, "project");

	const agentMap = new Map<string, AgentConfig>();

	if (scope === "both") {
		// 包内默认 agent 最先注册，用户级和项目级定义可按需覆盖。
		for (const agent of packageAgents) agentMap.set(agent.name, agent);
		for (const agent of userAgents) agentMap.set(agent.name, agent);
		for (const agent of projectAgents) agentMap.set(agent.name, agent);
	} else if (scope === "user") {
		for (const agent of packageAgents) agentMap.set(agent.name, agent);
		for (const agent of userAgents) agentMap.set(agent.name, agent);
	} else {
		for (const agent of projectAgents) agentMap.set(agent.name, agent);
	}

	return { agents: Array.from(agentMap.values()), projectAgentsDir };
}

export function formatAgentList(agents: AgentConfig[], maxItems: number): { text: string; remaining: number } {
	if (agents.length === 0) return { text: "none", remaining: 0 };
	const listed = agents.slice(0, maxItems);
	const remaining = agents.length - listed.length;
	return {
		text: listed.map((a) => `${a.name} (${a.source}): ${a.description}`).join("; "),
		remaining,
	};
}
