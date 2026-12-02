# evals

**中文**　运行 `node evals/documents-smoke.mjs` 验证文档迁移、历史私阅隔离、失败重试、去重和长段引用定位。 2026-12-02 在隔离 DSH 配置和 Edge 中完成真实模型验收。两页虚构中文 PDF 的两条引用均逐字高亮，PDF 与 TXT 可同时选入访谈，并能再加入已有记录启动真人访谈。组合筛选与展开资料前后说明卡的位置也已核对。

**English**　Run `node evals/documents-smoke.mjs` to check archive migration, legacy private sources, retries, deduplication and exact offsets in long paragraphs. On 2026-12-02, the live DSH model and Edge were tested in an isolated profile. Both citations in a two-page fictional Chinese PDF highlighted the matching text. A PDF, a TXT file and an existing record were selected together to start a human interview. Combined filters and the position of the guide card were also verified.

**中文**　在仓库根目录运行 `node evals/materials-smoke.mjs`，以虚构材料验证长文末尾、引文、私有来源、主持交接及重复保存。桌面真实模型验收可临时挂载该模块，传入本地结果文件路径 `config.result`。验收用独立的临时访谈目录。

**English**　Run `node evals/materials-smoke.mjs` from the repository root for a synthetic regression check covering long input, citations, private sources, host handoff, and duplicate saves. To check the desktop model, temporarily load the same module with a local `config.result` path. The test uses an isolated interview store.

真实模型验收脚本与结果记录。

## 现状

P1–P4 的验收是在 `parable-harness` 工作区里用临时脚本跑的（`dsh-runtime/smoke-*.mjs`），结论已整理进 `docs/reports/`。这些脚本依赖本机的 DSH_HOME 与私有语料，暂不入库。

## 计划

| 脚本 | 用途 |
|---|---|
| `interview.mjs` | 真人模式 N 轮：检查状态连续、失败率、耗时 |
| `vision.mjs` | 愿景上下文：引用校验的拒绝率、无效输出样本分类 |
| `simulation.mjs` | 模拟访谈：Jobs 语料的命中与人物一致性抽查 |
| `polish.mjs` | 润色：输入输出对比、字数变化、异常样本 |

## 原则

- 只用虚构素材，不把真实受访者隐私或私有语料发到模型。
- 结果记 HTTP 状态、业务错误码、耗时、token 用量；不记正文与引用原文。
- 失败样本保留，不用重新抽样覆盖旧失败。
