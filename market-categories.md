# 巴西保护壳与梯具交接
报告 1 为保护壳，报告 3 为梯具。沿用 catalog.json 原编号，私有文件在 TK-Market/source/1.html、1.json、3.html、3.json。以 manifest.json 的 reportId、revision、htmlSha256、jsonSha256 和 payloadSha256 为准。视图为 V19，原始数据保留 V3.19.0。统计近 7 天、近 28 天及历史累计，禁止将其当月销或跨报告合并。

执行 node market-handoff.cjs ensure --categories，再执行 node market-online.cjs --categories，检查 SHA-256 和独立云端版本。用采集技能 create-queue.cjs 读取原链接或已登记的单份文件。核对云端和浏览器编辑后，数据端仅更新对应的完整 JSON，按报告、站点、字符串商品 ID 关联，保留项目、存储键、审核历史、财务、竞品与快照。勿用队列代替完整 JSON。

网页端在 CSS 运行 node build/case-ladder/build.cjs，再核对 dist，获准修改发布源时才执行 node market-handoff.cjs apply build/case-ladder/dist --categories。同步后运行 ensure 和 check。双向冲突、商品丢失和版本不符均停止。原件和基线保存在 .handoff。线上草稿独立于静态文件，不由同步写回。发布及恢复暂停采集需分别授权。
