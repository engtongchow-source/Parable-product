# 传记覆盖与来源身份 / Biography coverage and attribution

本文件是研究索引，不是乔布斯原话，也不是传记正文。核验日期：2026-10-30。

## 最新本地补充：用户提供 EPUB

以下状态取代下文早先的“正文未取得”：两部传记的中英文 EPUB，以及英文 Make Something Wonderful，现已按 EPUB spine 顺序提取到忽略入库的 local-books/，共 5 本、342 个非空正文资源。历史公开网页获取记录保留，不能据此判断当前本地缺书。
local-books/MANIFEST.json 保存书内元数据、文件 SHA-256、语言、资源路径与 spine 序号。只有 local-books/ 实际存在时才能读到这些正文；导入配置包不会携带全书，换电脑需重新导入 EPUB。
两种语言只建立作品层关联，未声称章节、页码或段落一一对应。中文版本的修订内容不能自动视为英文版也有。引用优先定位到实际读到的语言版本、文件名、spine 与资源路径；没有纸书页码就不提供页码。
Make Something Wonderful 是混合文集，逐段区分本人原话、编者与他人文字；不能把整本书归为本人自述。
目前完成容器 CRC 与文本提取检查，未逐页校对版面、翻译或全文完整性；不得声称经过出版物级校勘。正文许可未经核验，仅本地使用，不进入 Git 或公开配置包。

## Walter Isaacson — Steve Jobs
作者官网：https://isaacson.tulane.edu/books/steve-jobs/
已有：raw/054-isaacson-steve-jobs-excerpts-daily-beast.md 与 raw/055-cbs-ap-isaacson-excerpts-2011.md，均为媒体报道与书内引语的混合，不能称作全书。引用其中的话必须标明“媒体转引传记”，没有书页定位时不得补造页码。
作者网页说明其研究包括本人及相关人士访谈，并提供 Selected Chapters 入口。早期网页获取阶段，该入口返回 HTML，未取得有效 PDF；随后用户提供的中英文 EPUB 已入本地库。网页获取失败不代表当前本地没有书。网页简介不作为家庭事件的证据。

## Brent Schlender / Rick Tetzeli — Becoming Steve Jobs
出版方：https://www.penguinrandomhouse.com/books/223401/becoming-steve-jobs-by-brent-schlender-and-rick-tetzeli-with-a-new-foreword-by-marc-andreessen/
已核验书目信息：Crown Currency，平装 ISBN 9780385347426，2016-06-07，480 页；电子版出版日 2015-03-24，464 页。页码不可跨版本混用。
早期网页阶段仅取得出版方介绍；随后用户提供的中英文 EPUB 已入本地库。出版方将管理方式的变化作为本书主题；这只是选材线索，不能据此认定某段私人经历。实际阅读进度见 READING-PROGRESS.md。

## 资料获取状态
| 资料 | 状态 | 尚需补齐 |
| --- | --- | --- |
| Isaacson 传记 | 中英文用户提供 EPUB 已在 local-books，另有两篇媒体转引 | 继续全量阅读与跨版本核对；当前英文还含十周年作者后记，不等同2011初版 |
| 作者官网 Selected Chapters | 找到入口，下载返回 HTML | 有效 PDF、章节范围、文本与页码核验 |
| Becoming Steve Jobs | 中英文用户提供 EPUB 已入本地库 | 全量中英对照及叙述者、版本差异核验 |
| Small Fry（Lisa Brennan-Jobs 回忆录） | 尚未取得 | 本人回忆与其他家庭成员叙述分别核验 |
| 2011 辞职与接班 | raw/035 实际缺末尾；文集 spine129 另有完整信 | 区分文件截断与完整版本，不外推为对子女继承的意见 |
| 2010 给自己的邮件 | raw/056 是短引；完整邮件已在文集中 | 同源版本不能算两份独立证据；不是遗嘱 |
| 财富与对子女的遗产原则 | raw/001 Playboy1985 L525—543 有本人表达：不希望留下大笔财富、回馈及尚未做很多的自承 | 是1985年公开立场，不证明实际遗嘱、金额或后来是否遵守 |

## 入库规范
保留原文；书目必须记录作者、书名、语言、版次/ISBN、章节、页码或电子书位置、取得方式和许可状态。尚未确定的位置写 unknown，不猜测。
每个证据分别注明 jobs_direct（本人直接原话）、author_narrative（作者叙述）、witness_recollection（他人回忆）、research_inference（研究推断）。转引另注明转引链。
传记只作背景与旁证，不能替代一手原话；冲突并列展示，按时间与叙述者拆开，不强行裁决。
公开可访问不等于可再分发。合法持有但未获再分发许可的全书仅存本地且加入忽略规则，不打进公开配置包。
