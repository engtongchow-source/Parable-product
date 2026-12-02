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

记录页支持文件夹分组与筛选，每份纪要可生成三档总结（整体梳理 / 受访者要点 / 采访者复盘）；文档页可将归档纪要导入为访谈记录。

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

**中文**　在「文档」上传 DOCX、带文字层的 PDF、UTF-8 TXT 或 Markdown（每份最多 15 MB）。上传成功后，DSH 当前模型在后台逐段生成总结。打开文档并点击总结下的引用，可在旁边查看带高亮的原文；PDF 同时显示页码。支持按名称搜索，组合筛选用户命名的家族、内容种类和文件格式。单份文档可修改归档信息，也可导入为访谈记录。历史上传件可手动生成首份总结，旧版标为私阅的资料保留在原访谈准备中。

真人访谈勾选「用已有资料开始访谈」，通过「选择文件」和「选择已有记录」打开右侧窗口，按名称搜索并多选。点击「开始访谈」后，模型根据所选资料准备开场。 [使用与配置](packages/dsh-workbench/README.md)

**English**　Upload DOCX, text-layer PDF, UTF-8 TXT or Markdown files (up to 15 MB each) in Documents. The configured DSH model summarizes each new upload in the background. Open a summary and select a citation to highlight the exact passage in the adjacent reader. PDF citations include page numbers. Search by filename and combine family, content category and format filters. Open a document to edit its labels or convert it into an interview record. Previously uploaded documents can be analyzed on demand. Legacy private sources retain their restricted preparation view.

For a human interview, enable “用已有资料开始访谈”. Open either picker on the right to search and select multiple archived documents or records. Start the interview to prepare an opening from the selected sources. [Usage and setup](packages/dsh-workbench/README.md)

见 [docs/roadmap.md](docs/roadmap.md)。下一步是 P5 愿景上下文：先把 `applyVisionDelta` / `validateVisionState` 抽到 `domain/vision.js`，插件与网站共同引用。
