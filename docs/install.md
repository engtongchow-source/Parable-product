# Parable 工作台 · 安装说明

一个装在 DeepSeek Harness（DSH）里的访谈工作台插件。装好之后，DSH 左侧栏会多一个 **Parable** 图标。

## 前提

- 已安装 DeepSeek Harness（桌面版或 `dsh web` 均可），版本 ≥ `0.2.1-rc.1`
- 已能正常调用模型（插件沿用 DSH 自己的默认模型路由）

## 安装（3 步）

1. 把压缩包解压到一个固定目录，例如 `D:\parable-workbench`（路径不要带空格也行，但不要删掉这个目录，profile 用的是本地链接）。

2. 找到你的 profile 目录：

   - 桌面版：`%USERPROFILE%\.dsh\profiles\desktop`
   - `dsh web` 版：`%USERPROFILE%\.dsh\profiles\web`

   用文本编辑器打开其中的 `package.json`，改成下面这样（把 `<解压目录>` 换成你的实际路径，注意用正斜杠）：

   ```json
   {
     "name": "dsh-profile-desktop",
     "private": true,
     "dependencies": {
       "@parable/dsh-workbench": "link:D:/parable-workbench"
     },
     "dsh": {
       "profile": {
         "bundles": [
           "@deepseek-ai/dsh-base",
           "@deepseek-ai/dsh-web-app",
           "@parable/dsh-workbench"
         ]
       }
     }
   }
   ```

   > 原来的 `dependencies` 和 `bundles` 内容都要保留，只是加一条。

3. 在这个 profile 目录里执行一次安装：

   ```powershell
   cd $env:USERPROFILE\.dsh\profiles\desktop
   pnpm install
   ```

   没有 pnpm 的话，DSH 自带的运行时里有一个：
   `"<安装目录>\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add link:D:/parable-workbench`

4. 完全退出并重新打开 DeepSeek Harness。左侧栏出现 **Parable** 图标即可。

## 数据与语料

- 访谈记录、配置都写在 `%USERPROFILE%\.dsh\parable\` 下（`config.json`、`interviews/*.json`）。
- **Jobs 语料已经随插件打包**（`jobs/0.7.0/` 的 manifest、人物卡、系统提示词与 knowledge），装好即可用「乔布斯 · Jobs」模拟受访者。
- 想换一份语料：把新版本放到 `%USERPROFILE%\.dsh\parable\jobs\<版本>\`，插件会优先用本机这份，找不到才退回自带的那份。

## 卸载

1. 从 profile 的 `package.json` 里删掉 `@parable/dsh-workbench` 依赖与 bundles 条目；
2. 在该目录执行 `pnpm install`；
3. 重启 DSH。

访谈数据不会自动删除，需要的话手动删 `%USERPROFILE%\.dsh\parable\`。

## 已知限制

- 只支持浏览器形态的界面（`dsh web` 与桌面版窗口都可用）。
- 插件里的接口只监听本机，未经反向代理不要直接暴露到公网。
- 模拟访谈的回答由模型生成，不代表本人观点。
