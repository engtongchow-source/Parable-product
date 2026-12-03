# Parable 产品库

## 0.7.1 · 首次语音设置

在真人访谈点「语音输入」，或在律师面板点「按角色听写」。工作台会检查本地识别器，已就绪就打开麦克风。首次需要准备时，点「启用并下载」即可在当前页启用 Harness 语音插件、下载并校验模型。默认模型约 241 MB，已有文件会复用。页面会显示下载进度，准备完成后再次点击听写按钮开始录音。若宿主提示需要重启，重启后回到听写按钮即可继续。

首页的主持方式、已有资料和开始访谈按钮现在排在访谈名称下方，间距为 16 像素。

Select Voice Input in a human interview or role-based dictation in the lawyer panel. If the local recognizer is ready, the microphone opens immediately. On first use, select Enable and Download to activate the Harness voice bundle and prepare its model in the workbench. The default download is about 241 MB. Existing verified files are reused. Progress appears in place. Once ready, select dictation again to record. If Harness requires a restart to activate the bundle, return to the same button after restarting.

On the landing page, the host selector, existing-materials option and Start Interview button sit 16 pixels below the interview name.

## 0.7.0 · 本地语音与流式输出

在真人访谈中点击「语音输入」，或在律师面板点击「按角色听写」，说完后点击「停止并转写」。录音交给 DeepSeek Harness 的本地语音引擎，转写文字回到当前输入框或所选角色的草稿。首次使用时，在 DSH 插件页启用「语音输入」并准备 SenseVoice 模型，约需下载 241 MB。真人回答会自动润色，点击「还原」可以找回转写原文。

采访者提问、模拟回答、律师追问建议、润色、模型生成的访前简报、访谈纪要与采访者复盘都会随生成更新。文档总结先显示正在生成的正文，每块引文通过段号和原文核对后即可点击。访谈记录和导出使用最终确认的内容。

In a human interview, select Voice Input, or choose role-based dictation in the lawyer panel. Stop the recording to transcribe it with the local DeepSeek Harness speech provider. The text appears in the answer box or under the selected speaker. For first use, enable Voice Input in DSH Plugins and prepare SenseVoice (about 241 MB). Human answers are polished automatically and Restore brings back the original transcript.

Questions, simulated answers, lawyer suggestions, polishing, model-generated briefs and both interview summaries update as the model writes. Document summaries show provisional prose, then enable citations after checking the paragraph and quotation. Records and exports use the completed results.

## 0.6.0 · 访谈开场与简报

用已有资料开始访谈时，工作台会优先读取所选文档已完成的总结，逐条核对引文与原文位置。全部文档都可复用时，简报取每份文档的一个要点，首问取自已有主题，启动阶段无需调用模型。选中访谈记录、总结尚未完成或引文不匹配时，页面会显示正在核对的文件和分析块。开始后，当前问题和回答框位于主栏，右栏常显访前简报，点击出处可查看高亮原文。窄屏可以在对话和简报之间跳转。

When starting an interview, the workbench first checks completed document summaries and verifies their citations against the source text. If all selected documents qualify, it assembles one brief point per document and opens with a question based on an existing topic, with no model call during startup. For interview records, unfinished summaries or invalid citations, progress identifies the source and chunk being checked. The main column shows the current question and reply box. The adjacent brief links to highlighted passages. Narrow screens provide shortcuts between the conversation and the brief.


## 0.5.0 · 回收站

在「文档」或「记录」列表点击「删除」，确认后该项移入本页的「回收站」。打开回收站，点击「恢复」，即可用原来的编号再次打开。记录支持导入、真人和模拟访谈，也包括进行中的访谈。删除只作用于选中项；其他记录及旧访谈已保存的引文仍可查阅。回收项会从新访谈的资料选择器中隐藏。

Choose Delete in Documents or Records and confirm to move the item to that page’s recycle bin. Select Restore in the bin to return it with its original ID. This applies to imported records and to active or ended human and simulated interviews. Each item is independent. Existing interviews retain their citations, and the source picker omits recycled items when starting a new interview.


## 0.4.1 · 文档分析重试

工作台 0.4.1 将文档总结的单次模型调用上限从 3 分钟延长到 10 分钟。文档页显示已核对的块数，并分别提示插件超时与模型请求中断。每块通过逐字引文校验后即保存；中断后用同一模型重试会复用已完成的块。已有总结可以继续查看。

Workbench 0.4.1 allows up to ten minutes per document-summary model call, previously three. The document page shows the number of verified chunks and distinguishes a plugin timeout from an interrupted model request. Each chunk is saved after quotation verification. Retrying with the same model reuses completed chunks. Existing summaries remain readable.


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
