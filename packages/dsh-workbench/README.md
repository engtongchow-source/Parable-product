# Parable 工作台

## 0.7.1 · 首次语音设置

在真人访谈点「语音输入」，或在律师面板点「按角色听写」。工作台会检查本地识别器，已就绪就打开麦克风。首次需要准备时，点「启用并下载」即可在当前页启用 Harness 语音插件、下载并校验模型。默认模型约 241 MB，已有文件会复用。页面会显示下载进度，准备完成后再次点击听写按钮开始录音。若宿主提示需要重启，重启后回到听写按钮即可继续。

首页的主持方式、已有资料和开始访谈按钮现在排在访谈名称下方，间距为 16 像素。

Select Voice Input in a human interview or role-based dictation in the lawyer panel. If the local recognizer is ready, the microphone opens immediately. On first use, select Enable and Download to activate the Harness voice bundle and prepare its model in the workbench. The default download is about 241 MB. Existing verified files are reused. Progress appears in place. Once ready, select dictation again to record. If Harness requires a restart to activate the bundle, return to the same button after restarting.

On the landing page, the host selector, existing-materials option and Start Interview button sit 16 pixels below the interview name.

## 0.7.0 · 本地语音与流式输出

在真人访谈中点击「语音输入」，或在律师面板点击「按角色听写」，说完后点击「停止并转写」。录音交给 DeepSeek Harness 的本地语音引擎，转写文字回到当前输入框或所选角色的草稿。首次使用时，在 DSH 插件页启用「语音输入」并准备 SenseVoice 模型，约需下载 241 MB。宿主缺少可用语音引擎时，可在支持的浏览器里手动选择「使用浏览器听写（可能联网）」。真人回答会自动润色，点击「还原」可以找回转写原文。

采访者提问、模拟回答、律师追问建议、润色、模型生成的访前简报、访谈纪要与采访者复盘都会随生成更新。文档总结先显示正在生成的正文，每块引文通过段号和原文核对后即可点击。访谈记录和导出使用最终确认的内容。

In a human interview, select Voice Input, or choose role-based dictation in the lawyer panel. Stop the recording to transcribe it with the local DeepSeek Harness speech provider. The text appears in the answer box or under the selected speaker. For first use, enable Voice Input in DSH Plugins and prepare SenseVoice (about 241 MB). When the native provider is unavailable, supported browsers offer a separate opt-in dictation button that may use their online service. Human answers are polished automatically and Restore brings back the original transcript.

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


## 0.4.0 · 文档与访谈资料选择

**中文**　在「文档」上传 DOCX、带文字层的 PDF、UTF-8 TXT 或 Markdown（每份最多 15 MB）。上传成功后，DSH 当前模型在后台逐段生成总结。打开文档并点击总结下的引用，可在旁边查看带高亮的原文；PDF 同时显示页码。支持按名称搜索，组合筛选用户命名的家族、内容种类和文件格式。单份文档可修改归档信息，也可导入为访谈记录。历史上传件可手动生成首份总结，旧版标为私阅的资料保留在原访谈准备中。

真人访谈勾选「用已有资料开始访谈」，通过「选择文件」和「选择已有记录」打开右侧窗口，按名称搜索并多选。点击「开始访谈」后，模型根据所选资料准备开场。

律师现场可键入实际发言，或使用宿主的本地语音引擎「按角色听写」，暂停后更换角色。律师侧会读取稳定转写并建议追问，可以切换静默显示或朗读所选问题。收音、校订及保存实际发言与建议各自独立。家属版可在访谈结束后的总结页勾选本人发言导出。

可选的「双人云转写」将麦克风音频发送至 Deepgram。使用此方式需为 **DSH 宿主进程**设置环境变量 `PARABLE_DEEPGRAM_KEY` 并重启，服务密钥需要具备获取短期令牌的权限。首次为每位说话人指定律师或当事人，断线重连后重新核对。按角色听写使用 DSH 选定的本地识别器。朗读通过系统当前音频输出播放，播放前暂停收音。[语音服务认证](https://developers.deepgram.com/guides/fundamentals/token-based-authentication)

PDF 文字提取使用随插件分发的 @hyzyla/pdfium 3.0.0。对应授权文件位于 lib/vendor/pdfium。

**English**　Upload DOCX, text-layer PDF, UTF-8 TXT or Markdown files (up to 15 MB each) in Documents. The configured DSH model summarizes each new upload in the background. Open a summary and select a citation to highlight the exact passage in the adjacent reader. PDF citations include page numbers. Search by filename and combine family, content category and format filters. Open a document to edit its labels or convert it into an interview record. Previously uploaded documents can be analyzed on demand. Legacy private sources retain their restricted preparation view.

For a human interview, enable “用已有资料开始访谈”. Open either picker on the right to search and select multiple archived documents or records. Start the interview to prepare an opening from the selected sources.

PDF text extraction uses the bundled @hyzyla/pdfium 3.0.0. The associated licenses are in lib/vendor/pdfium.

The lawyer can type, use local DSH dictation with manually assigned roles, or enable optional Deepgram streaming transcription. Set `PARABLE_DEEPGRAM_KEY` for the DSH host and restart it to enable the cloud option. Audio is sent to Deepgram only after that option is selected and confirmed. Map speaker labels to participants and check the transcript before saving. Suggested questions stay separate from actual speech. Pause capture to read a question aloud through the current system output. After the interview, the narrator can select passages for a family copy.

装在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）里的家族传承访谈工作台。

### 新访谈会记得上一次聊过什么吗？

默认新建访谈时，插件会创建独立记录。即使是同一位受访者，新场次也不会自动载入旧场次的聊天。旧记录保存在本机，可在「记录」中回看。普通 AI 主持访谈会沿用本场问答继续追问，模拟受访者与采访者各有独立会话。不同场次可以使用相同的采访者设定，模拟访谈也可以使用同一套人物语料。

如果希望第二次真人访谈接着上次的内容聊，勾选「用已有资料开始访谈」，在「选择已有记录」中选中上次访谈，也可以在「选择文件」中补充文档。插件据此准备访前提纲。之后 AI 主持每次追问会参考本场最近 10 条发言（每条最多取末尾 2,200 个字符）、本场已整理的愿景要点、访前提纲和最多 4 条相关引文。

### What does a new interview remember?

The plugin creates a separate record for each new interview. Even when the same person returns, the plugin does not automatically load their earlier conversations. Past interviews remain available locally under Records (记录). In a standard AI-led interview, follow-up questions use the conversation within that interview. The interviewer and simulated respondent have separate sessions. Interviews can share interviewer settings, and simulations can draw on the same persona materials.

To build on a previous conversation with a real respondent, enable “用已有资料开始访谈” and select the earlier interview under “选择已有记录”. You can also add documents under “选择文件”. The plugin uses the selected sources to prepare a briefing. For each subsequent AI-led question, it supplies the latest 10 messages from the current interview (up to the final 2,200 characters of each), the current interview’s accumulated vision notes, the briefing, and up to four relevant quotations.

## 能力

| 模块 | 现在能做什么 |
|---|---|
| 访谈空间 | 新建真人/模拟访谈；固定开场不调模型；逐轮追问；结束；导出 Markdown / JSON |
| 模拟访谈 | 本地虚构人物与 Jobs 历史人物（本地语料检索）；单步或连续 N 轮，可暂停 |
| 语音输入 | DSH 本地转写，停止后自动润色一次，可「还原」回原始转写 |
| 文档 | 原件归档、三维度分类、模型总结、引用原文对照和记录导入 |
| 记录 | 按场次列表；进行中可一键结束（带确认）；只读回看与导出；每场可下载调试记录（`.debug.jsonl`） |
| 采访者视角 | 模拟访谈右侧：阶段、聚焦愿景、愿景清单（含张力点）与逐轮思考；阶段由本轮 skill 推出 |
| 设置 | 采访者人设 / 方法文本（只读，产品方维护）；新访谈按当前版本建档，旧访谈保留快照 |
| 说明 | 静态页：定位图（家族 / Parable / 律师）、访谈方法图与三条分寸；给第一次打开 demo 的人看 |

## 安装

见仓库的 `docs/install.md`（压缩包里是同内容的 `INSTALL.md`）。一句话版本：解压后双击 `install.cmd`（或执行 `dsh plugin --profile desktop add link:<目录>`），重启 DSH。

## 开发

插件是「双面包」：`lib/index.js` 跑在 DSH 的 Node 进程里（HTTP 路由 + 会话），`lib/client.js` 跑在浏览器里（React 页面 + 侧栏图标）。纯 JS、无构建步骤，改完重启 DSH 即可。

```text
lib/index.js      服务端插件：/parable-api/*（配置、访谈、模拟、润色、导出）
lib/interview.js  本场采访者与模拟受访者的会话、逐轮追问和润色
lib/store.js      本地存储（$DSH_HOME/parable，原子写）
lib/corpus.js     Jobs 语料加载与关键词检索
lib/client.js     客户端插件：工作台三页与侧栏图标
prompts/          2.6.10 人设与方法文本，首次运行据此初始化配置
scripts/          install.cmd：装进 DSH profile 的入口
```

打包分发件（zip 内含 `install.cmd` 与 `INSTALL.md`）：

```powershell
powershell -ExecutionPolicy Bypass -File tools\package.ps1
```

独立调试（不装进 DSH profile）：

```powershell
$env:DSH_HOME = '<你的 DSH_HOME>'
dsh --profile <profile> --port 3081 --no-open
```

## 数据与隐私

- 访谈记录与配置：`$DSH_HOME/parable/`（`config.json`、`interviews/*.json`）。
- Jobs 语料：`$DSH_HOME/parable/jobs/0.7.0/`，**不随仓库分发**。
- 插件接口只监听回环；经隧道或反向代理暴露时必须自行加鉴权。
- 模拟回答由模型生成，不代表本人观点。

## 已知限制

- 界面只支持浏览器形态（`dsh web` 与桌面版窗口）。
- 模拟访谈的关键词检索不是语义检索，抽象问题可能命中弱相关段落。
- 长会话里人设可能随轮次漂移，尚未做周期性约束重申。
- 愿景状态在两种模式都会写入，但「采访者视角」侧栏目前只在模拟访谈显示；真人访谈只能从调试记录查看。

## 路线图

见 [docs/roadmap.md](docs/roadmap.md)。
