# 架构

## 形态

一个 DSH bundle（组合包），内含一个「双面」插件：

```text
DSH 宿主（Node）
└─ @parable/dsh-workbench
   ├─ 服务端半边 lib/index.js    → 注册 /parable-api/* 路由
   ├─ 领域逻辑 lib/interview.js  → 一场访谈 = 一个 DSH session
   └─ 客户端半边 lib/client.js   → 注册 main 页面 + 侧栏图标
```

`cordis.patch.yml` 只有一行 insert，把本包插进 profile 的插件树；`package.json` 的 `dsh.client` 声明浏览器半边。客户端以 `window.__ModuleLoader__.load({ id, factory })` 的工厂形式交出 `inject` / `apply`，不经过构建。

## 会话模型

| 角色 | 会话 | 说明 |
|---|---|---|
| 采访者 | 每场访谈一个常驻 session | 第一条消息带角色设定与已发生的对话，之后只发受访者新回答 |
| 受访者（模拟） | 每场访谈一个常驻 session | 第一条消息带人物设定 + 检索到的语料片段；之后只发采访者最新问题 |
| 润色 | 全局一个，40 轮后重建 | 每次带完整润色指令，避免上下文无限增长 |

访谈记录（`interviews/<id>.json`）是事实来源；DSH session 是运行时。进程重启后按记录重建会话。

## 为什么不改系统提示词

DSH 的 `ctx.systemPrompt.section()` 是全局的，`complete: true` 会替换整个系统提示词——装进用户自己的 DSH 会污染正常使用。因此本插件**不注册任何系统提示词**，角色约定随每条会话的第一条消息给出。

## 接口

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/parable-api/ping` | 存活检查（不鉴权） |
| GET | `/parable-api/state` | 配置 + 访谈列表 |
| PUT | `/parable-api/config` | 保存采访者配置 |
| POST | `/parable-api/interviews` | 新建访谈（含固定开场） |
| GET | `/parable-api/interviews/:id` | 单场详情 |
| POST | `/parable-api/interviews/:id/answer` | 保存回答 |
| POST | `/parable-api/interviews/:id/step` | 采访者生成下一轮 |
| POST | `/parable-api/interviews/:id/simulate` | 模拟受访者生成回答 |
| POST | `/parable-api/interviews/:id/finish` | 结束访谈 |
| GET | `/parable-api/interviews/:id/export?format=md\|json` | 导出 |
| POST | `/parable-api/interviews/:id/meta` | 改文件夹 / 受访者 / 标题 |
| POST | `/parable-api/interviews/:id/summary` | 生成纪要总结（三档口径） |
| POST | `/parable-api/folders` | 新建文件夹 |
| DELETE | `/parable-api/folders/:id` | 删除文件夹（里面的纪要移回未分类） |
| POST | `/parable-api/import/document` | 解析导入的 .docx / 文本，返回预览 |
| POST | `/parable-api/polish` | 口语转写润色 |

除 `ping` 外，请求先过 DSH 的连接校验（`ctx.get('connection').requestRejection`），经隧道或反代暴露时不会变成匿名接口。

## 存储

```text
$DSH_HOME/parable/
├─ config.json              采访者与受访者配置（含版本快照来源）
├─ folders.json             记录页文件夹（id、名称、创建时间）
├─ interviews/<id>.json     每场访谈：标题、模式、状态、配置快照、消息、文件夹、总结
└─ jobs/0.7.0/              Jobs 语料（可选覆盖；缺省用插件自带的 jobs/0.7.0）
```

访谈记录里与记录页相关的字段：

| 字段 | 含义 |
|---|---|
| `folder` | 所属文件夹 id；空串表示未分类 |
| `respondentName` | 记录页筛选用；模拟访谈取快照，导入时由用户填 |
| `source` | `interview`（现场问答）或 `import`（导入的纪要，只读） |
| `summary` | `{ text, mode, at, messages }`，最近一次生成的纪要总结 |

语料查找顺序：先 `$DSH_HOME/parable/jobs/<版本>`，没有再退回 `packages/dsh-workbench/jobs/<版本>`。

写入走「临时文件 + 原子改名」，避免半截记录。

## 模型

沿用 DSH 的默认模型路由（`ctx.agentDefaultModel.currentSelection()`），插件不持有密钥、不直连供应商。
