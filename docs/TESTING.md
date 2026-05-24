# 测试说明

## 当前验证命令

```bash
PYTHONIOENCODING=utf-8 conda run -n mix npm test
PYTHONIOENCODING=utf-8 conda run -n mix npm run typecheck
PYTHONIOENCODING=utf-8 conda run -n mix npm pack --dry-run
```

## 当前验证结果

- Test Files：12 passed
- Tests：45 passed
- Typecheck：passed
- npm pack --dry-run package size：47.1 kB

## agent_orchestrator 覆盖范围

- 计划生成：目标分流、代码开发才触发 TDD、显式 `execution` 严格生效。
- 参数优先级：`preferredAgents`、`blockedAgents`、`requiresTdd` 覆盖自动规则。
- 降级与失败：自动模板缺失可降级，显式 preferred agent 不存在会失败。
- parallel 任务：内置目标会生成角色化任务说明。
- 注册行为：`agent_orchestrator` 随 `registerSubagentFeature` 在 `session_start` 注册，并在同名工具存在时跳过。
