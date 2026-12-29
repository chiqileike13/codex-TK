---
name: tk-br-schedule
description: 按已批准的巴西 TikTok Studio 四条排期执行预约、核对回执或恢复中断批次。适用于 iPad 和 Mac 保护壳视频，不处理达人、商品详情视频或立即发布。
---

从 TK 根目录运行 node .agents/skills/tk-br-schedule/scripts/day.cjs。使用 Node 22+。清单、回执保存在被忽略的 build/br-plan-1218。恢复备份时仅补缺失文件，保留较新回执。check 核查全库，preview YYYY-MM-DD 仅供只读测试。freeze 仅首次从原 plan.xml 生成已批准清单，严禁自动重建或改变校验值。

1. 仅在用户明确授权或已授权的定时任务中提交。用巴西利亚当天结果，空批次退出。按当日各条返回的绝对文件路径执行。blocked、废片、权利不明、过期、冲突均跳过报告。保持原成片音轨，无权利依据不添加音乐。
2. 只用紫鸟巴西店铺，禁止回退其他浏览器。按 ziniao-page 技能操作，先读 references/ziniao-page-upload.md。复用 ~/Documents/ANBIUX-BR/nightly/engine/local.json 的 cli 和 store，不输出配置。CLI 不一定在 PATH。用 page list 确认唯一 Studio 标签及 target-id，缺失时按 ziniao-store 和 ziniao-page 在该店铺新建独立页，不覆盖卖家后台。进入 https://www.tiktok.com/tiktokstudio ，运行 node .agents/skills/tk-br-schedule/scripts/ziniao.cjs 只读核验首页 account=true，zone=America/Sao_Paulo，再进入 Publicações，从账号和作品链接确认任务指定账号，核对当天全部作品、预约、已提交回执及重复内容。已占时段、已有回执、同素材或不确定提交结果都禁止重发。不得覆盖其他草稿。登录失效交给用户。逐条串行，每次提交前重新核对，不超过每日四条。
3. 抽帧核对产品与场景，同一 Studio 页 Carregar → Vídeos → Selecionar vídeo，运行 ziniao.cjs 确认 ready=true、files=1。用紫鸟 page snapshot 和 page upload --purpose file 上传批准的本地文件，按上传规则处理外部路径确认，遇到 confirmation_pending 或 confirmationRequired 且 uploadConfirmed 未通过时停止并向用户展示确认包。若 uploadConfirmed=true 且 input_consumed，先核对页面 Enviado 和文件名，已上传则不得再次上传，未确认不得绕过。核对页面实际上传结果，替换文件名为自然巴葡描述和相关标签，不虚构效果或价格。用我的商店按 ID 搜索，核准唯一激活、有库存、同颜色同机型商品。候选映射见私有批次 products.json。待核链接先在商店查找，不能唯一确认则跳过，禁止错色、空挂或擅换视频。限 iPad 10代 10.9、A16 11 或 MacBook Neo 2026 13 A3404。短标题不超过30字符，检查预览。
4. 每条上传前运行 node .agents/skills/tk-br-schedule/scripts/covers.cjs 素材编号，查看两行六列候选图和按行排列的秒数。优先选保护壳主体清楚、颜色准确、折盖支架或安装细节明显、裁切后仍看得清的一帧，避开遮挡、黑场、转场和只见人物或食物的画面。上传后在紫鸟 Capa → Editar capa 主动移动时间轴到选中帧，保存后截图对比实际缩略图，记录秒数与核验结果。不得直接使用默认封面。无法核验先保留编辑页并报告，禁止重传。平台内容检查与封面分别核对。
5. 预约发布选 Agendar。先核实页面时区，GMT-3 圣保罗使用 date 和 br 当日时间，仅明确 GMT+8 才使用 shanghai 次日时间，未知时区停止。回读列表按显示时区换算同一时刻，选分钟后 Escape 关闭浮层，回读日期时间。所有人，高清，自有品牌披露，按素材来源正确标记 AI，版权和内容检查通过才可提交。仅点一次预约发布。列表回读账号、文案、日期、时分、作品 ID 后立即运行 node .agents/skills/tk-br-schedule/scripts/day.cjs record 素材编号 作品ID 商品ID 。只用19位数字原文。异常先回查，单条异常继续其他安全项，身份或全局校验失败停止。记录双时区、成功、跳过、异常和作品链接。不得创建第二个调度器。

每日北京时间19:00或用户要求立即执行时，先运行 node .agents/skills/tk-br-schedule/scripts/brief.cjs。自动核验首页账号、时区、作品和回执，生成 build/br-plan-1218/YYYY-MM-DD-brief.md。运行前先确认无待继续的上传确认或编辑，遇到未完成操作保留现场。非零退出停止提交。待处理仍需按上文核对内容和商品。返回 confirmation_pending 时运行 node .agents/skills/tk-br-schedule/scripts/pending.cjs YYYY-MM-DD 素材编号 更新简报并按紫鸟规则展示确认包。全部提交后重跑 brief.cjs 回读。
防重复上传：每条实际首次上传前执行 node .agents/skills/tk-br-schedule/scripts/guard.cjs claim 素材编号 独占登记文件哈希。命令失败或已有登记禁止重新选文件。遇确认用 confirmation_pending 记录，只能延续用户确认的同一上传请求。页面显示已上传后用 uploaded，点击预约前用 submitting，参数位置与 claim 相同。中断恢复先 check 并查 Studio 原页和列表，沿用已上传现场，未确定状态绝不重传。成功仍用 day.cjs record 记录。


在 Editar capa 时间轴加载后，用 node .agents/skills/tk-br-schedule/scripts/pick-cover.cjs 素材编号 目标秒数 定位，紫鸟 CLI 截图核实后点 Salvar。关闭弹窗后对 .cover-container 实际矩形截图，核实与预期一致。仅用户点名提前预约时，在 brief.cjs、guard.cjs 动作和编号、day.cjs record 三参数、covers.cjs 编号及 pick-cover.cjs 秒数之后分别追加目标巴西日期 YYYY-MM-DD，使用同一哈希回执，不影响默认日程。
