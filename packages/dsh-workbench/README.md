# Parable 工作台

## 0.4.0 · 文档与访谈资料选择

**中文**　在「文档」上传 DOCX、带文字层的 PDF、UTF-8 TXT 或 Markdown（每份最多 15 MB）。上传成功后，DSH 当前模型在后台逐段生成总结。打开文档并点击总结下的引用，可在旁边查看带高亮的原文；PDF 同时显示页码。支持按名称搜索，组合筛选用户命名的家族、内容种类和文件格式。单份文档可修改归档信息，也可导入为访谈记录。历史上传件可手动生成首份总结，旧版标为私阅的资料保留在原访谈准备中。

真人访谈勾选「用已有资料开始访谈」，通过「选择文件」和「选择已有记录」打开右侧窗口，按名称搜索并多选。点击「开始访谈」后，模型根据所选资料准备开场。

律师现场可键入实际发言，或在支持中文语音识别的浏览器中「按角色听写」，暂停后更换角色。律师侧会读取稳定转写并建议追问，可以切换静默显示或朗读所选问题。收音、校订及保存实际发言与建议各自独立。家属版可在访谈结束后的总结页勾选本人发言导出。

可选的「双人云转写」将麦克风音频发送至 Deepgram。使用此方式需为 **DSH 宿主进程**设置环境变量 `PARABLE_DEEPGRAM_KEY` 并重启，服务密钥需要具备获取短期令牌的权限。首次为每位说话人指定律师或当事人，断线重连后重新核对。浏览器听写由浏览器及其语音服务处理；实际可用性取决于浏览器和麦克风。朗读通过系统当前音频输出播放，播放前暂停收音。[语音服务认证](https://developers.deepgram.com/guides/fundamentals/token-based-authentication)

PDF 文字提取使用随插件分发的 @hyzyla/pdfium 3.0.0。对应授权文件位于 lib/vendor/pdfium。

**English**　Upload DOCX, text-layer PDF, UTF-8 TXT or Markdown files (up to 15 MB each) in Documents. The configured DSH model summarizes each new upload in the background. Open a summary and select a citation to highlight the exact passage in the adjacent reader. PDF citations include page numbers. Search by filename and combine family, content category and format filters. Open a document to edit its labels or convert it into an interview record. Previously uploaded documents can be analyzed on demand. Legacy private sources retain their restricted preparation view.

For a human interview, enable “用已有资料开始访谈”. Open either picker on the right to search and select multiple archived documents or records. Start the interview to prepare an opening from the selected sources.

PDF text extraction uses the bundled @hyzyla/pdfium 3.0.0. The associated licenses are in lib/vendor/pdfium.

The lawyer can type, use browser dictation with manually assigned roles, or enable optional Deepgram streaming transcription. Set `PARABLE_DEEPGRAM_KEY` for the DSH host and restart it to enable the cloud option. Audio is sent to Deepgram only after that option is selected and confirmed. Map speaker labels to participants and check the transcript before saving. Suggested questions stay separate from actual speech. Pause capture to read a question aloud through the current system output. After the interview, the narrator can select passages for a family copy.

装在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）里的家族传承访谈工作台。

一场访谈 = 一个 DSH session。采访者、模拟受访者、润色助手各跑在独立会话里，问答、配置与导出都留在本机。

## 能力

| 模块 | 现在能做什么 |
|---|---|
| 访谈空间 | 新建真人/模拟访谈；固定开场不调模型；逐轮追问；结束；导出 Markdown / JSON |
| 模拟访谈 | 本地虚构人物与 Jobs 历史人物（本地语料检索）；单步或连续 N 轮，可暂停 |
| 语音输入 | 浏览器语音识别转写；停止后自动润色一次，可「还原」回原始转写 |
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
lib/interview.js  一场访谈 ↔ DSH session；采访者/受访者/润色三轮生成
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
