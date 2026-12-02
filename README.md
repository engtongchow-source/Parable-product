# Parable 产品库

家族传承预访谈的产品资产与交付物。**人设、契约、验收记录的唯一来源**放在这里，各交付形态从这里取。

## 仓库结构

```text
parable-product/
├─ docs/                  需求、架构、安装、路线图、验收记录
│  ├─ architecture.md
│  ├─ brand.md            品牌叙事与界面文案落点
│  ├─ install.md
│  ├─ roadmap.md
│  └─ reports/            P1–P5.5 阶段验证记录
├─ packages/
│  └─ dsh-workbench/      DeepSeek Harness 插件（当前唯一交付形态）
│     ├─ lib/             服务端 · 会话 · 存储 · 语料 · 客户端
│     ├─ prompts/         采访者 2.6.10 人设与方法（产品资产的代码侧来源）
│     ├─ scripts/         安装到 DSH profile 的小工具
│     └─ package.json     dsh.bundle.patch / dsh.client
├─ domain/                领域模块（愿景上下文、证据校验）—— 从插件与网站抽取的共享实现
└─ evals/                 真实模型验收脚本与结果
```

## 现在能做什么

装在 DSH 里的访谈工作台：真人/模拟访谈、语音输入与自动润色、记录与导出、采访者设置（只读查看）。

记录页支持文件夹分组与筛选，每份纪要可生成三档总结（整体梳理 / 受访者要点 / 采访者复盘）；已有的 Word（`.docx`）或文本纪要可以直接导入。

详见 [packages/dsh-workbench/README.md](packages/dsh-workbench/README.md)。

## 安装

见 [docs/install.md](docs/install.md)。

## 边界

- **Jobs 语料随包入库**：`packages/dsh-workbench/jobs/0.7.0/` 只包含插件实际读取的部分（manifest、人物卡、系统提示词、27 个 knowledge 文件，约 180 KB）；`raw/` 与 `local-books/` 全文库（约 6 MB）不入库，需要时放本机 `$DSH_HOME/parable/jobs/`。
- **访谈数据不入库**：`$DSH_HOME/parable/`（config 与 interviews）。
- 部署产物、DSH 运行底座副本不入库。
- 网站（vinext / Workers）目前仍在原仓库，待 domain 抽取后再决定是否迁入。

> 语料含大量原文摘录，仓库请保持 **Private**。

## 路线

**中文**　工作台 0.3.0 支持从首页导入家族旧资料，按出处核对模型提取的访谈线索，选择 AI 或律师主持。律师可使用文字、分角色听写、可选的双人云转写及语音播报。[使用与配置](packages/dsh-workbench/README.md) · [产品与技术规划](docs/document-import-plan.md)

**English**　Workbench 0.3.0 can prepare AI-led or lawyer-led interviews from existing family records, with source-linked findings, optional live speech input, and spoken prompts. [Usage and setup](packages/dsh-workbench/README.md) · [Design plan](docs/document-import-plan.md)

见 [docs/roadmap.md](docs/roadmap.md)。下一步是 P5 愿景上下文：先把 `applyVisionDelta` / `validateVisionState` 抽到 `domain/vision.js`，插件与网站共同引用。
