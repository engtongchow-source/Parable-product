# domain

领域模块：与运行时无关的纯逻辑，插件与网站共同引用。

## 计划中的模块

| 模块 | 来源 | 状态 |
|---|---|---|
| `vision.js` | `Lin lab/Parable/src/interviewer/vision-context.mjs`（网站镜像同源） | 待抽取，P5 第一步 |
| `evidence.js` | 同上：引用校验（消息归属、连续子串、CRLF 归一） | 待抽取 |
| `record.js` | 访谈记录 schema、公开投影白名单 | 待抽取 |

## 抽取原则

- 零依赖：只用 `node:` 内置与普通对象，不 import DSH、不 import 网站框架。
- 输入是纯数据：`(previousState, delta, messages)` → `nextState` 或抛类型化错误。
- 错误带结构诊断（`issue` / `field` / 索引 / 长度 / hash），不含正文与引用原文。
- 版本跟人设版本走（2.6.2 / 2.6.3），每次改动留指纹。

## 为什么单独抽

同一份愿景校验规则目前在网站与本地应用各有一份，插件一旦接入就是第三份。抽到这里之后，三个位置引用同一实现，改动只需要一次。
