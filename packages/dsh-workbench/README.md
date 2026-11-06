# Parable 工作台

装在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）里的家族传承访谈工作台。

一场访谈 = 一个 DSH session。采访者、模拟受访者、润色助手各跑在独立会话里，问答、配置与导出都留在本机。

## 能力

| 模块 | 现在能做什么 |
|---|---|
| 访谈空间 | 新建真人/模拟访谈；固定开场不调模型；逐轮追问；结束；导出 Markdown / JSON |
| 模拟访谈 | 本地虚构人物与 Jobs 历史人物（本地语料检索）；单步或连续 N 轮，可暂停 |
| 语音输入 | 浏览器语音识别转写；停止后自动润色一次，可「还原」回原始转写 |
| 记录 | 文件夹分组与筛选（文件夹 / 受访者）；进行中可一键结束（带确认）；只读回看与导出；每场可下载调试记录（`.debug.jsonl`） |
| 纪要总结 | 每份记录三档口径：整体梳理（默认）/ 受访者要点 / 采访者复盘；手动生成、可重做，随记录保存并进导出 |
| 导入 | Word（`.docx`）与文本（`.txt` / `.md`）：自动识别说话人拆成逐轮，认不出就整篇导入；导入件只读 |
| 采访者视角 | 模拟访谈右侧：阶段、聚焦愿景、愿景清单（含张力点）与逐轮思考；阶段由本轮 skill 推出 |
| 设置 | 采访者人设 / 方法文本（只读，产品方维护）；新访谈按当前版本建档，旧访谈保留快照 |

## 安装

见仓库的 `docs/install.md`（压缩包里是同内容的 `INSTALL.md`）。一句话版本：解压后双击 `install.cmd`（或执行 `dsh plugin --profile desktop add link:<目录>`），重启 DSH。

## 开发

插件是「双面包」：`lib/index.js` 跑在 DSH 的 Node 进程里（HTTP 路由 + 会话），`lib/client.js` 跑在浏览器里（React 页面 + 侧栏图标）。纯 JS、无构建步骤，改完重启 DSH 即可。

```text
lib/index.js      服务端插件：/parable-api/*（配置、访谈、模拟、润色、总结、导入、导出）
lib/interview.js  一场访谈 ↔ DSH session；采访者/受访者/润色三轮生成 + 三档纪要总结
lib/store.js      本地存储（$DSH_HOME/parable，原子写；config / folders / interviews）
lib/corpus.js     Jobs 语料加载与关键词检索
lib/import.js     导入：.docx 解 zip 取文本、对话体切分（零第三方依赖）
lib/client.js     客户端插件：工作台三页与侧栏图标
prompts/          2.6.4 人设与方法文本，首次运行据此初始化配置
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
- 文件夹只有一层，不支持嵌套；暂不支持重命名（可新建后把纪要移过去）。
- 总结依赖模型，超过约 4.5 万字的记录会保留首尾、省略中间；生成结果按纯文本保存，不随记录变化自动更新。
- 导入暂时只认 `.docx` / `.txt` / `.md`；录音导入还没接。

## 路线图

见 [docs/roadmap.md](docs/roadmap.md)。
