## 改什么

<!-- 一句话说清目标；关联 issue 写 #123 -->

## 影响面

- [ ] 只动本插件（`packages/dsh-workbench`），不碰采访者人设/契约
- [ ] 动了采访者人设或运行时契约（`prompts/`、`lib/interview.js`）—— 需负责人确认
- [ ] 动了落盘字段或接口形状（老记录是否仍可读：______）
- [ ] 只改文档/打包脚本

## 提交前自检

- [ ] `node --check packages/dsh-workbench/lib/*.js` 全过
- [ ] 版本两处同步：`package.json` 与 `lib/index.js` 的 `VERSION`
- [ ] `CHANGELOG.md` 有本版本条目
- [ ] 本地实际跑过（怎么跑的 + 看到什么：______）
- [ ] 没有带入访谈数据、`jobs/raw/`、构建产物、`node_modules`

## 评审看什么

- 契约/字段有没有悄悄改（改了就说明兼容策略）
- 并发路径（`/answer`、`/step`、`/finish`）有没有绕开锁
- 新增依赖是否必要（本插件目前零第三方运行时依赖）

## 回滚

<!-- 直接 revert 本 PR 是否够？有没有数据/配置需要一起退？ -->
