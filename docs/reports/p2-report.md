# P2 采访者核心 · 验证记录

日期：2026-11-05
目标：把「一场访谈」跑通——创建、固定开场、采访者逐轮生成、记录与导出、配置编辑，并把界面重做成工作台。

## 已完成

| 能力 | 入口 | 状态 |
|---|---|---|
| 配置读写 | `GET /parable-api/state`、`PUT /parable-api/config` | ✅ |
| 新建访谈 + 固定开场（不调模型） | `POST /parable-api/interviews` | ✅ |
| 回答落库 | `POST /parable-api/interviews/:id/answer` | ✅ |
| 采访者生成下一轮 | `POST /parable-api/interviews/:id/step` | ✅ |
| 结束访谈 | `POST /parable-api/interviews/:id/finish` | ✅ |
| 记录列表 / 单场读取 | `GET /parable-api/state`、`GET /interviews/:id` | ✅ |
| 导出 Markdown / JSON | `GET /interviews/:id/export?format=md\|json` | ✅ |
| Agent 设置（人设 / 方法文本 / 名称） | 设置页 | ✅ |
| 工作台界面重做 | 访谈 / 记录 / 设置 三页 | ✅ |

## 实现要点

- **一场访谈 = 一个 DSH session**：首次生成时用 `ctx.agentLoop.create()` 建 agent，模型路由取 `ctx.agentDefaultModel.currentSelection()`（当前为 `deepseek-account / deepseek-flash / high`）。
- **系统提示词**：2.6.2 的 CORE/SOUL/STRATEGY/STATE 与人设合并成一份，经 `ctx.systemPrompt` 的 `parable:interviewer` section 注入；Skills 文本作为方法附在后面。
- **首轮重建**：新 session 的第一条消息携带「已发生的对话」+「请给出下一轮发言」，之后每轮只发受访者新回答，走原生多轮。
- **读取回复**：订阅 `session/event`，取 `assistant/message` 的正文块；3 秒内没有正文且 agent 已 idle 则判定本轮失败，不写半成品。
- **存储**：`$DSH_HOME/parable/{config.json, interviews/<id>.json}`，原子写入。

## 实测

真实模型（DeepSeek 账号路由）两轮连续：

```
第 2 轮 2599ms：“对做事的人有交代”这句话我想听具体一点……
第 3 轮 3326ms：那一年最后是怎么处理的——工人工资和供应商的货款，各是什么结果……
```

第二轮起能承接第一轮的「诚信 / 有交代」，说明会话上下文在 DSH session 内是连续的。

## 未完成

- **模拟访谈**：入口已标注「下一版」。受访者需要独立的系统提示词，当前系统提示词是全局 section，下一版改为按角色作用域注入。
- **愿景上下文（2.6.2 增量状态）**：尚未接入，当前每轮只有正文，没有 `visionState`。
- **服务端路由鉴权**：仍是同源裸路由，只监听回环。
- **桌面版不可用**：桌面走 file:// + IPC 传输，自定义 HTTP 路由不适用。

## 踩坑：设置页乱码（已修）

首版提示词是用 PowerShell 的 `Get-Content`/`Out-File` 拼的。本机控制台是 GBK，读 UTF-8 源文件时按 GBK 解码、再以 UTF-8 写出，造成二次编码——`采访者` 变成 `閲囪鑰`。开场文案是代码常量，所以正常；设置页展示的是被污染的配置，于是乱码。

修法：改用 Node 以 UTF-8 重读 `docs/agents/interviewer-v2.6.2/` 的源文件并重写 `prompts/`，删掉被污染的 `config.json` 让它按新提示词重新初始化。校验：persona 4503 字、无 `閲/浣/鏄` 等乱码样本，真实模型两轮回复正常。

## 下一版（P3）

1. 愿景上下文：愿景清单、每轮增量、引用校验、随发言保存。
2. 模拟访谈：受访者独立会话与提示词作用域。
3. 记录页增强：轮次跳转、导出格式选项、删除/归档。
