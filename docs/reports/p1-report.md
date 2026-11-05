# P1 骨架验证记录

日期：2026-11-05
目标：验证「DSH 插件形态的工作台」这条链路成立——插件能装进 profile、服务端路由能通、客户端插件能出现在 DSH 页面里。

## 结论

链路成立。四项里三项已自动验证，最后一项（页面视觉）需要你在浏览器里看一眼。

| 验证项 | 结果 | 证据 |
|---|---|---|
| DSH 能按自定义 profile 启动 | ✅ | `--dump-config` 输出末尾出现 `# == @parable/dsh-workbench` 与对应插件行 |
| 服务端插件路由可用 | ✅ | `GET http://127.0.0.1:3081/parable-api/ping` → `200 {"ok":true,"plugin":"parable-workbench","version":"0.0.1",...}` |
| 客户端插件被页面加载 | ✅ | 页面 boot 图中含 `@parable/dsh-workbench/client.js`；对应 bundle 请求返回 200 且包含工作台文案 |
| 页面视觉与交互 | ⏳ 待你看 | 打开下面 URL，点左侧栏「Parable」图标 |

## 环境布局（都在 `D:\Desktop\parable-harness`）

```
dsh-dev\             DSH 源码副本（0.2.2-alpha.2，仅源码 + 已安装依赖，供读代码/查契约）
dsh-runtime\         运行宿主：npm 发布版 @deepseek-ai/dsh@0.2.2-rc.1（免构建，已跑通）
dsh-home\            本工作台专用的 DSH_HOME（与桌面版 C:\Users\MR\.dsh 隔离）
  profiles\parable\  自定义 profile：base + web-app + 我们的 bundle
parable-workbench\   插件本体（服务端 + 客户端，纯 JS，无需构建）
P1-report.md         本文件
```

## 启动 / 停止

```powershell
$env:DSH_HOME = 'D:\Desktop\parable-harness\dsh-home'
$node = 'C:\Users\MR\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
& $node 'D:\Desktop\parable-harness\dsh-runtime\node_modules\@deepseek-ai\dsh\lib\bin.js' `
  --profile parable --port 3081 --no-open
```

终端会打印带 token 的地址；当前这次是：

```
http://127.0.0.1:3081/?token=tgKSHbEBsvaemq_pIGx-6OVM3QvoWgR2_RcxZv5OVrM
```

token 每次启动都会变，以终端打印为准。停止：结束该 node 进程。

## 期间踩到的坑（已解决，记录备查）

0. **首次打开报「无法创建默认工作区」**：DSH 首次启动会把默认工作区建在系统「文档」目录（`Documents\deepseek-harness\default-workspace`），而本会话的沙箱只允许写项目目录，于是创建失败。修法是给 profile 打补丁，把 `workspace-controller.documentsDirectory` 指到 `dsh-home/documents`，并清掉旧的 `storages/workspace.json` 让它重新初始化。
1. **源码副本 2 GB、10 万+ 文件**：pnpm 的 junction 被 robocopy 展开，复制失控。改为「只复制源码 + 重新 `pnpm install`」，源码 185 MB。
2. **沙箱下 pnpm 生命周期脚本 spawn EPERM**：安装改用 `--ignore-scripts`。
3. **tsx 找不到 esbuild**：本机 Node 解析 junction 时不回退真实路径，把 `esbuild` 与 `@esbuild/win32-x64` 显式装到根 `node_modules`。
4. **发布版 CLI 同样受 junction 影响**：`dsh-runtime` 改用 `--node-linker=hoisted`（扁平 node_modules）才跑起来。
5. **源码版 CLI 需要 esbuild 服务进程**（piped stdio），在沙箱里被拦；因此运行宿主改用发布版 CLI，源码副本只用于阅读与后续类型参考。
6. **插件缺 `inject` 声明**：Cordis 要求 `export const inject = ['webServer']`，否则激活失败（日志里能看到 `1 entry did not activate`）。

## 尚未做的

- 服务端路由未接 Connection 鉴权（当前只监听回环；接业务前要补）。
- 只在 `dsh web`（浏览器）验证；DSH 桌面版走 file:// + IPC 传输，自定义 HTTP 路由不适用。
- 未接模型：profile 里还没配置 paratera 网关与密钥，P2 再配。
- 页面只在 boot 图与 bundle 层验证，未做视觉/交互回归。

## 下一步（P2）

1. 在 profile 里配置模型适配器（paratera / DeepSeek max）。
2. 服务端插件接「访谈会话」：创建、推进一轮、固定开场、愿景上下文。
3. 客户端实现访谈空间页：对话、回答问题、导出。
