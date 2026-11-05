# Parable 产品库

家族传承预访谈的产品资产与交付物。**人设、契约、验收记录的唯一来源**放在这里，各交付形态从这里取。

## 仓库结构

```text
parable-product/
├─ docs/                  需求、架构、安装、路线图、验收记录
│  ├─ architecture.md
│  ├─ install.md
│  ├─ roadmap.md
│  └─ reports/            P1–P4 阶段验证记录
├─ packages/
│  └─ dsh-workbench/      DeepSeek Harness 插件（当前唯一交付形态）
│     ├─ lib/             服务端 · 会话 · 存储 · 语料 · 客户端
│     ├─ prompts/         采访者 2.6.2 人设与方法（产品资产的代码侧来源）
│     ├─ scripts/         安装到 DSH profile 的小工具
│     └─ package.json     dsh.bundle.patch / dsh.client
├─ domain/                领域模块（愿景上下文、证据校验）—— 从插件与网站抽取的共享实现
└─ evals/                 真实模型验收脚本与结果
```

## 现在能做什么

装在 DSH 里的访谈工作台：真人/模拟访谈、语音输入与自动润色、记录与导出、采访者配置。

详见 [packages/dsh-workbench/README.md](packages/dsh-workbench/README.md)。

## 安装

见 [docs/install.md](docs/install.md)。

## 边界

- 访谈数据与 Jobs 私有语料**不入库**（`$DSH_HOME/parable/`）。
- 部署产物、DSH 运行底座副本不入库。
- 网站（vinext / Workers）目前仍在原仓库，待 domain 抽取后再决定是否迁入。

## 路线

见 [docs/roadmap.md](docs/roadmap.md)。下一步是 P5 愿景上下文：先把 `applyVisionDelta` / `validateVisionState` 抽到 `domain/vision.js`，插件与网站共同引用。
