# 三站市场报告交接
运行环境为 Node 22 以上。命令从 TK 项目根目录执行，CSS 项目使用同名入口。默认读取当前用户 Documents/TK-Market/reports.json 中的站点登记，不凭文件名或修改日期选旧快照。

## 交接顺序
1. 用 node market-handoff.cjs check 读取 manifest.json，检查站点、版本、全量 ID 和文件 SHA-256。相同网址允许有不同修订。线上任务还要运行 node market-online.cjs，回读线上加密包和云端编辑版本，遇到差异先排查。
2. 在 TK 项目运行 node .agents/skills/tiktok-product-collection/scripts/create-queue.cjs "站点报告网址或本地 HTML、JSON 文件路径" --out "私有目录中新队列文件名"。网址按报告编号定位到通过校验的本机发布文件。不要用目录页、旧版 last 文件或历史三词快照代替全量商品。
3. 用站点与字符串 ID 关联采集记录。保留每条现有商品和证据，按需增量补充。一次只改一侧。采集端更新同名完整 JSON，网页端只更新模板。保留 manualReviews、manualReviewOriginal、strongCompetitors 和平台存储键。云草稿、浏览器未导出的审核以及 HTML 独有的 facts16 和媒体均不在普通 JSON 中。
4. 在私有副本先执行 node market-handoff.cjs sync 及 check，再在授权范围内同步共享目录。可用 TK_MARKET_ROOT 指定包含 reports.json 的测试根目录。CSS 构建通过清单读取最新数据，先在 dist 检查，再用 node market-handoff.cjs apply "构建目录"。同步本身不发起采集或远程上传。TK 的原有 VS Code 自动发布任务可能随后发布已同步文件。
5. 同步会校验数据，刷新汇总和同名文件，生成 schema.json、manifest.json 和 CHANGELOG.md。旧文件在私有 .handoff/修订号，基线按哈希压缩保存。发生双向冲突、丢失 ID、降级或同时间审核冲突时，保留现场，以最近基线和已导出编辑逐项合并。不得直接用旧 JSON 重建新版 HTML。
6. 核对线上和云端后，先处理已有人工记录，再开始增量操作。云端草稿独立保存，不能将空的静态审核表当作清空指令。浏览器存在未同步记录时应先用原站导出完整 JSON，保留原件并在隔离目录核对。不要将私有数据提交到公开仓库。

## 数据边界
- HTML 内唯一的 const PAYLOAD 与同站 JSON 结构一致。按 poolVersion 识别池版本，按清单 revision、哈希及变更记录判断具体更新。schemaVersion 表示原编辑器格式。
- 链接池按站点去重。salesMonth 仅计商品月销，market19.video 单独统计。7 天、28 天和累计销量各用原窗口，缺测为 null。
- 总览按来源类目展示。人工分类与标签以审核层为准。三词历史报告仅作快照参考。字段表见 schema.json。
