# 巴西达人消息验证

在 night-inbox 目录运行。禁止用真实发送做回归。

1. node --test *.test.cjs 覆盖手动、夜班模拟、路由、案例、同名竞争锁、断点、晚到回执、错人、改稿、空列表和本地标星。node D:/codex/git/dist/tk-handoff/messages/test.mjs 复核交接契约。
2. node replay.cjs rollback-1221-1159 对比私有备份与现版。只用本地临时账本和 100 个模拟末条店铺消息，无 CLI、输入、模型或外发实现。首轮冷读、第二轮相同预览，统计接口调用与会话读取，耗时含本地持久化。node benchmark.cjs 后接多个历史 manual 文件的数字编号，读取历史总耗时与事件错误。不同任务的耗时不可直接相减。
3. node reconcile.cjs --index 每组三个日志并行读取，写本地派生索引。node observe.cjs --list --save 仅读既有紫鸟会话列表，核对账号去重数、未读前后值。node lookup-receipts.cjs 可在未回复菜单顶端只查全部菜单列表后返回。CLI 指令数与模拟接口数分开。查不到不补发。调试不启用定时任务。
4. 访问本机 17836 端口首页与 /data 比较未回复人数、唯一账号、重点状态和翻译。翻译单独计量，不与回复用量混合。当地时间与 UTC 分开记录。
5. 回退时确认没有任务持锁，关闭本机面板服务。从本机 engine/rollback-1221-1159 恢复原 manual、inbox、onepass、routing、audit.test、panel-data、panel-thread、panel-server 的 cjs 文件及 panel.html，并还原技能 SKILL.md。保留现有 seen、人工名单、全部回执及翻译，新增模块可保留不调用。旧程序不识别新意图，回退后必须先人工核清所有 pending 和 uncertain 再考虑恢复真实发送。重启面板并验证 /data。不得修改调度或外发权限。
