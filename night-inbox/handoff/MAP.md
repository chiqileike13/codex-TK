# 同机转接说明

本包提供入口和索引。原件继续在本机使用。备份包不含达人数据、原始图片、登录态或密钥，不能单独迁移到另一台机器。新对话无需打开整份索引。

## 按任务定位原件
在 D:\codex\TK 运行，以下代码文件相对 night-inbox。私有引擎目录为 %USERPROFILE%\Documents\ANBIUX-BR\nightly\engine。

|需要核对的事项|仅按需定位|
|---|---|
|项目授权、人工复核和产品事实|根目录 AGENTS.md、.agents/skills/tk-br-creator-messages/SKILL.md 及 references/product-facts.md|
|历史规则、合作与账号标签|creator-policy.cjs、creator-policy-24.cjs、approved-policy.cjs、creator-tags.cjs|
|最近九项 A|service-rules.cjs；私有 rule-review/2026-12-21/approved-A.json。国籍、缺货、库存冲突、投流、问候合并、设备查询、换款、重邀和按钮异常|
|常规消息、模型与防重|manual.cjs、patrol-tools.cjs、reliability.cjs、local-intent.cjs、business-intent.cjs、lean-draft.cjs、model-context.cjs|
|适配、作品、推荐、Brief|creator-guide.cjs、creative-flow.cjs、shop-priority.cjs、ladder-review.cjs、panel-top.cjs。核当款、交流创作、既往作品和本店成交。建议通过只采电商视频前三，缺项标明|
|样品和到货后跟进|panel-sync.cjs、sample-review.cjs、shipment-follow.cjs、panel-track.cjs。申请已存在不重申，人工审批不变|
|达人库与证据|私有 threads、followup.json、reply-cases.sqlite、review.json、seen.json、panel-samples.json、panel-top-three.json。只提取当前账号、当款、当前事件的必要字段，未知留空|
|新材料|rule-inbox.cjs 产出私有 rule-review/班次开始日/delta-*.json。新对话只用 handoff/next.cjs，旧文件仅比较元数据。未审批次与已读编号在私有 handoff-review-v1，不是业务锁|
|夜班与早报|Windows ANBIUX-BR-Inbox 北京时间 20:00 至次日 09:00 每 10 分钟，含独立末轮共 79 次。09:10 早报启用，旧的半小时巡检和 08:00 早报保持暂停。不另建任务。状态查询只用 node night-inbox/local-status.cjs YYYY-MM-DD，按北京时间班次开始日|
|面板|http://127.0.0.1:17836/ 。规则审核不必启动面板或紫鸟|

## 交接机制

默认命令只看新增或发生变化的增量文件，按稳定 ID 去重。新账号与同一账号的新问题分别登记。首次接入已有历史只保留 ID 基线，不代表全部历史已批准。程序不导入外发模块。只需查看批号和数量时用 `node night-inbox/handoff/next.cjs --status`。批号是 16 位，案例编号是 24 位。未完成批次可按 START.md 恢复。未收到用户意见前不关闭。

不要回读旧 Codex 会话、大段系统输出、完整消息库或截图集。仅按需查询新的少数问题。对账以模型实际调用记录为准，主对话与程序分开统计，无法拆分的批次不平摊。程序无模型调用不代表主对话无用量。

## 维护与回退

实测环境使用 Node.js 26。入口异常先核对 Windows 用户、项目路径、私有游标和原有夜班落盘情况。读取被占用时先核实 reader.lock 对应进程。禁止直接清空进度或重新初始化。只执行离线检查可运行 `node --test night-inbox/handoff/next.test.cjs`。原有复审页仍在私有 rule-review/班次开始日/index.html，仅供明确要求的历史查证。停用新入口不会停止夜班或改变审批。旧版增量生成器和技能文件已备份在私有 handoff-review-v1/before，恢复前先比较差异，保留后续修改。