# Parable 工作台 · 安装说明

一个装在 DeepSeek Harness（DSH）里的访谈工作台插件。装好之后，DSH 左侧栏会多一个 **Parable** 图标。

## 前提

- 已安装 DeepSeek Harness（桌面版或 `dsh web` 均可），版本 ≥ `0.2.1-rc.1`
- 至少启动过一次 DSH（桌面版首次打开会初始化 `desktop` profile，安装命令依赖它）
- DSH 里已经能正常调用模型（插件沿用 DSH 自己的默认模型路由，不单独配密钥）

## 安装（2 步）

1. 把压缩包解压到一个固定目录，例如 `D:\parable-workbench`。**装好之后不要删除或移动这个目录**——profile 指向的是这个本地路径。

2. 把它装进 profile，二选一：

   - **双击目录里的 `install.cmd`**：自动找 DSH，默认装进 `desktop` profile（`dsh web` 用 `install.cmd web`）。
   - **手动执行一条命令**：

     ```powershell
     & "<DSH 安装目录>\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add link:D:/parable-workbench
     ```

     `dsh` 已经在 PATH 上时，直接：

     ```powershell
     dsh plugin --profile desktop add link:D:/parable-workbench
     ```

3. 完全退出并重新打开 DSH。左侧栏出现 **Parable** 图标即可。

这条命令会同时写好 profile 的 `dependencies` 和 `dsh.profile.bundles`：

- 不需要手改 `package.json`；
- 不需要单独装 pnpm（DSH 运行时自带）；
- 路径里有空格也可以，交给 `install.cmd` 时用引号包住即可。

### 找不到 dsh.cmd

桌面版的默认安装在 `%LOCALAPPDATA%\Programs\DeepSeek Harness\`，也可能在安装时选的目录（例如 `D:\DeepSeek Harness\`）。把启动器路径作为第二个参数传给 `install.cmd`：

```powershell
install.cmd desktop "D:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
```

## 首次使用语音输入

在有插件管理权限的 Harness 窗口中，进入真人访谈，点击「语音输入」。模型就绪时会直接打开麦克风。需要准备时，点击「启用并下载」，可在当前页查看进度。默认 SenseVoice 模型约 241 MB，模型由 Harness 校验并保存在运行宿主的电脑上。律师面板的「按角色听写」共用这份模型。

In a Harness window with plugin management access, open a human interview and select Voice Input. A ready model opens the microphone immediately. Otherwise, select Enable and Download and follow progress in the workbench. Harness verifies and caches the default SenseVoice model (about 241 MB) on the host computer. Role-based dictation in the lawyer panel shares the same model.

## 验证

刷新页面（`Ctrl+Shift+R`），左侧栏出现 **Parable** 图标即装好。想确认服务端也起来了：在 DSH 地址后加 `/parable-api/ping`，应返回类似

```json
{"ok":true,"plugin":"parable-workbench","version":"0.7.3"}
```

`version` 应与压缩包版本一致；不一致说明还跑着旧进程，完全退出重开一次。

## 升级

1. 新版本解压覆盖到同一个目录（或解压到新目录，重新执行一次安装命令）；
2. 完全退出并重新打开 DSH。

数据不受影响。若换了目录，旧目录可以删，但需要重新执行安装命令把 `link:` 指过去。

## 数据与语料

- 访谈记录、配置都写在 `%USERPROFILE%\.dsh\parable\` 下（`config.json`、`interviews/*.json`）。
- **Jobs 语料已经随插件打包**（`jobs/0.7.0/` 的 manifest、人物卡、系统提示词与 knowledge），装好即可用「乔布斯 · Jobs」模拟受访者。
- 想换一份语料：把新版本放到 `%USERPROFILE%\.dsh\parable\jobs\<版本>\`，插件会优先用本机这份，找不到才退回自带的那份。

## 卸载

一条命令，然后重启 DSH（`dsh` 在 PATH 上时可直接写 `dsh plugin ...`）：

```powershell
& "<DSH 安装目录>\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop remove @parable/dsh-workbench
```

访谈数据不会自动删除，需要的话手动删 `%USERPROFILE%\.dsh\parable\`。

## 已知限制

- 只支持浏览器形态的界面（`dsh web` 与桌面版窗口都可用）。
- 插件里的接口只监听本机，未经反向代理不要直接暴露到公网。
- 模拟访谈的回答由模型生成，不代表本人观点。
- 插件跟随 DSH 的插件接口版本；DSH 大版本升级后若左侧栏图标消失，重跑一次安装命令即可。
