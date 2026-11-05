# AGENTS.md

本仓库的协作约束。任何人（包括 AI 助手）在这里工作都按此执行。

## 推送规则（硬约束）

- **未经负责人明确说「推送 / push」，不要执行 `git push`**，也不要用其他方式发布到远端（GitHub API、`gh`、force push 等）。
- 本地 `commit` 可以正常进行；需要推送时，先把「要推的提交、分支、远端」列出来，等负责人确认。
- 负责人说推送后再推；推完回报 commit hash 与远端分支状态。

## 仓库边界

- **Private**：Jobs 语料含大量原文摘录，不得公开。
- 不入库：访谈数据（`$DSH_HOME/parable/`）、`jobs/` 下的 `raw/` 与 `local-books/` 全文库、DSH 运行底座副本、构建产物与 node_modules。

## 版本与提交

- 插件版本在 `packages/dsh-workbench/package.json` 与 `lib/index.js` 的 `VERSION` 两处同步修改。
- 对外可见的改动写进 `packages/dsh-workbench/CHANGELOG.md`。
- 中文提交信息，一条提交对应一个可理解的任务。

## 验证

- 改 `lib/*.js` 后跑 `node --check <file>`。
- **不要在 PowerShell 里用 `Get-Content` / `Set-Content` 改写含中文的文件**：控制台是 GBK，会二次编码把中文写成乱码。用编辑器工具写入，或改用 Node 读写。
- 涉及真实模型的改动，先用虚构素材跑一轮，再交给负责人验收。
