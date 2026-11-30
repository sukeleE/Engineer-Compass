export const manualContent = {
  manual: {
    title: 'Engineer-Compass 使用说明书',
    shortTitle: '使用说明书',
    version: '2026.11',
    updatedAt: '2026-11-30',
    description: '从发现竞赛、制定计划，到团队协作、资源预约和项目事务，一套覆盖网页端与微信小程序的完整操作指南。',
    supportNote: '遇到说明未覆盖的问题，可在页面底部提交纠错与建议。',
  },
  audiences: [
    { id: 'all', label: '全部角色' },
    { id: 'student', label: '参赛学生' },
    { id: 'leader', label: '负责人 / 组长' },
    { id: 'member', label: '队员' },
    { id: 'admin', label: '管理员' },
  ],
  platforms: [
    { id: 'all', label: '全部端' },
    { id: 'web', label: '网页端' },
    { id: 'mp', label: '微信小程序' },
  ],
  categories: [
    {
      id: 'start',
      title: '开始使用',
      short: '入门',
      icon: 'compass',
      color: '#0f766e',
      description: '账号准备、首次登录、实名认证与两端差异。',
    },
    {
      id: 'discover',
      title: '发现竞赛',
      short: '找比赛',
      icon: 'map',
      color: '#2563eb',
      description: '时间轴、筛选、竞赛详情、技术栈、AI 问答与收录。',
    },
    {
      id: 'plan',
      title: '备赛规划',
      short: '做计划',
      icon: 'calendar',
      color: '#b45309',
      description: 'AI 计划、自编计划、文档导入、日程执行与学习规划。',
    },
    {
      id: 'team',
      title: '项目小组',
      short: '带团队',
      icon: 'users',
      color: '#7c3aed',
      description: '建组、角色权限、任务、进度、文件、群聊与考勤。',
    },
    {
      id: 'management',
      title: '负责人与管理',
      short: '管理',
      icon: 'shield',
      color: '#9f1239',
      description: '组长、项目负责人、审批人与管理员的分权、审批、审核和审计。',
    },
    {
      id: 'resource',
      title: '资源与社交',
      short: '找资源',
      icon: 'library',
      color: '#0369a1',
      description: '资源库、分享帖、好友私信、个人主页与荣誉墙。',
    },
    {
      id: 'ops',
      title: '项目事务',
      short: '办事务',
      icon: 'briefcase',
      color: '#be123c',
      description: '报销、采购、资源预约、审批与借用记录。',
    },
    {
      id: 'account',
      title: '账号与安全',
      short: '管账号',
      icon: 'shield',
      color: '#475569',
      description: '个人资料、密码、邮箱、手机号、飞书和 GitHub 绑定。',
    },
    {
      id: 'other',
      title: '工具与帮助',
      short: '工具箱',
      icon: 'wrench',
      color: '#15803d',
      description: '学习工具、通知、常见问题、管理员入口与版本说明。',
    },
  ],
  articles: [
    {
      id: 'quick-start',
      category: 'start',
      title: '10 分钟完成首次使用',
      summary: '登录、补齐实名信息，按一条最短路径完成竞赛发现、计划生成和小组建设的首次体验。',
      intro: '第一次打开时，不必先探索所有功能。先完成账号和数据准备，再走一遍“选竞赛 → 出计划 → 建小组”的主流程。',
      tags: ['新手', '登录', '实名认证', '快速开始'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 4,
      updated: '2026-11-30',
      featured: true,
      image: 'app-home-desktop.png',
      sections: [
        {
          id: 'first-login',
          title: '1. 选择登录方式',
          blocks: [
            { type: 'paragraph', text: '网页端支持账号密码、邮箱验证码和第三方登录；微信小程序优先使用微信一键登录。首次使用微信登录且没有站内账号时，会进入绑定或注册流程。' },
            {
              type: 'steps',
              items: [
                { title: '打开入口', text: '网页端访问站点首页；小程序从微信搜索或分享卡片进入。' },
                { title: '完成登录', text: '网页端可用用户名/邮箱和密码登录，也可发送邮箱验证码；小程序点击“微信一键登录”。' },
                { title: '绑定已有账号', text: '如果此前用邮箱注册过，在微信绑定步骤选择“已有账号”，再输入邮箱和密码或验证码。' },
                { title: '补齐资料', text: '首次登录后按提示设置昵称、真实姓名和学号，便于后续项目协作与资源预约。' },
              ],
            },
            { type: 'callout', tone: 'info', title: '两端数据同步', text: '网页端与小程序共用同一账号、竞赛数据和业务数据库。换端登录后，日程、小组和项目事务会自动同步。' },
          ],
        },
        {
          id: 'first-run',
          title: '2. 走完主流程',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '在竞赛时间轴选一项比赛', text: '按月份、赛道或难度筛选，打开竞赛详情，先看赛制、技术栈和推荐资源。' },
                { title: '生成一份备赛计划', text: '在详情页选择“加入日程”或“AI 制定计划”，确认比赛后生成阶段任务。' },
                { title: '检查日程任务', text: '进入“日程规划”，修正时间、阶段和内容，必要时改用自编或对话式计划。' },
                { title: '建立项目小组', text: '创建小组并邀请成员，设置角色后把计划分配给不同部门。' },
                { title: '开启协作', text: '在小组内使用任务、进度汇报、资料、群聊和考勤；涉及实验室时再进入资源预约。' },
              ],
            },
            { type: 'callout', tone: 'tip', title: '先完成实名认证', text: '资源预约、物料采购和报销整理需要实名。提前填写可避免进入业务页时被门禁拦截。' },
          ],
        },
        {
          id: 'navigation',
          title: '3. 认识导航',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '网页端顶部导航', text: '桌面端从顶部进入竞赛、日程、小组、分享、报销、采购、预约和荣誉墙；窄屏时高频入口在底部，其余收进“更多”。' },
                { title: '小程序底部 Tab', text: '竞赛、日程、小组、资源、我的五个主入口。二级页面通过列表卡片或底部操作按钮进入。' },
                { title: '学习浮标', text: '两端都提供可拖动的学习浮标，可打开番茄钟、倒数日、待办、笔记、消息等工具。' },
                { title: '说明书', text: '网页端和小程序均从“我的 → 快捷入口 → 使用说明书”进入本帮助中心。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '不建议同时开多个账号操作同一小组，以免任务勾选和通知归属混乱。',
        '首次使用 AI 计划时，目标、截止时间和每周可投入时间写得越具体，生成结果越容易执行。',
      ],
      faqs: [
        { q: '网页端和小程序的功能完全一样吗？', a: '核心业务完全互通；管理后台、复杂 Office 文件预览和部分桌面交互仅网页端提供。小程序会提示跳到网页端完成这些操作。' },
        { q: '为什么打开报销、采购或预约时要求实名？', a: '这些模块涉及经费、资产和场地责任，真实姓名用于管理追责。真实姓名不会作为公开资料展示。' },
      ],
      related: ['account-profile', 'competition-timeline', 'schedule-ai'],
    },
    {
      id: 'account-profile',
      category: 'account',
      title: '个人资料、实名认证与账号安全',
      summary: '维护头像昵称、真实姓名、学号、手机号、邮箱、密码，以及飞书和 GitHub 绑定。',
      intro: '账号资料分为公开资料、校内业务资料和安全凭证三类。按用途填写，避免把只在业务审核中使用的信息误当成公开资料。',
      tags: ['头像昵称', '实名认证', '学号', '密码', '邮箱', '手机号', '飞书', 'GitHub'],
      audiences: ['student', 'leader', 'member', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: false,
      sections: [
        {
          id: 'profile',
          title: '公开资料',
          blocks: [
            { type: 'paragraph', text: '头像、昵称和用户名会出现在小组、公开主页、帖子和评论中。头像支持常见图片格式，上传后会自动裁剪压缩。' },
            {
              type: 'table',
              headers: ['字段', '网页端位置', '小程序位置', '说明'],
              rows: [
                ['头像与昵称', '我的 → 编辑资料', '我的 → 头像与昵称', '昵称不能为空，建议使用可识别的姓名或代号'],
                ['公开主页', '点头像或昵称', '资源分享 → 用户主页', '展示公开计划、小组、帖子等只读信息'],
                ['用户名', '注册时确定', '账号信息', '用于登录、公开项目链接和搜索'],
              ],
            },
          ],
        },
        {
          id: 'real-name',
          title: '实名认证与学号',
          blocks: [
            { type: 'paragraph', text: '真实姓名须为 2–20 个字符，支持汉字、英文字母、空格和间隔号，不可为纯数字或符号。学号为选填，但实验室借用登记需要学号。' },
            {
              type: 'steps',
              items: [
                { title: '网页端', text: '进入“账号安全”或按实名门禁提示填写真实姓名；学号在同一页保存。' },
                { title: '小程序', text: '进入“我的 → 实名认证”，填写真实姓名和学号后保存。' },
                { title: '检查业务入口', text: '保存后重新进入报销、采购或预约页面；仍被拦截时刷新登录状态再试。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '请填写真实信息', text: '实名信息用于资产管理、经费流程和责任追踪。使用虚假信息可能导致审批被拒或账号受限。' },
          ],
        },
        {
          id: 'security',
          title: '密码、邮箱、手机号与第三方绑定',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '修改密码', text: '网页端进入“账号安全”，使用当前密码或邮箱验证码修改。初始密码账号会在全站顶部收到安全提醒。' },
                { title: '绑定邮箱', text: '邮箱用于验证码登录、找回密码和安全通知。换邮箱时按验证码流程完成校验。' },
                { title: '手机号', text: '手机号用于负责人联系，可在网页端账号安全或小程序“我的 → 手机号”维护。' },
                { title: '飞书', text: '绑定后可在网页端把笔记、计划、帖子或进度导出到飞书文档，并可从飞书云盘导入资料。' },
                { title: 'GitHub', text: '绑定后可使用 GitHub 登录，并在资源分享中展示代码项目；解绑前确认已有其他登录方式。' },
              ],
            },
            { type: 'callout', tone: 'danger', title: '安全原则', text: '不要把验证码、密码或飞书/GitHub 授权信息发给他人。负责人也不会向你索要登录密码。' },
          ],
        },
      ],
      tips: [
        '绑定飞书前先在浏览器完成飞书登录，授权过程更顺畅。',
        '如果邮箱验证码未收到，先检查垃圾邮件并等待发送冷却结束，再重新发送。',
      ],
      faqs: [
        { q: '实名姓名可以修改吗？', a: '可以。网页端账号安全页或小程序实名认证弹窗可重新保存；已经产生的历史业务记录不会自动改名。' },
        { q: '学号必须填写吗？', a: '普通浏览和小组协作不强制；实验室借用登记、部分审批档案会使用学号，建议提前填写。' },
        { q: '忘记密码怎么办？', a: '在网页端登录页使用“忘记密码”，通过绑定邮箱验证码重置。无法收信时请联系管理员。' },
      ],
      related: ['quick-start', 'account-notifications', 'troubleshooting'],
    },
    {
      id: 'competition-timeline',
      category: 'discover',
      title: '竞赛时间轴、筛选与搜索',
      summary: '按月份浏览 A 类竞赛，组合赛道、难度和关键词快速定位目标比赛。',
      intro: '时间轴是发现竞赛的主入口。纵向月份帮助你判断报名与备赛节奏，筛选条用于缩小范围，搜索用于直接找名称或简称。',
      tags: ['竞赛时间轴', '筛选', '赛道', '月份', '难度', '搜索'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-timeline.png',
      sections: [
        {
          id: 'browse',
          title: '浏览全年竞赛',
          blocks: [
            { type: 'paragraph', text: '首页按月排布竞赛卡片。卡片通常包含竞赛名称、赛道、难度、关键月份和收录状态。点击卡片打开详情。' },
            {
              type: 'steps',
              items: [
                { title: '先看全年', text: '默认显示全年分布，适合判断哪些月份比赛集中、哪些阶段需要提前准备。' },
                { title: '切到单月', text: '网页端使用月份胶囊，小程序使用月份横向条；选择具体月份后只显示当月比赛。' },
                { title: '处理时间待定', text: '官方尚未公布时间的比赛会进入“时间待定”分组，建议详情页查看官网入口。' },
              ],
            },
          ],
        },
        {
          id: 'filters',
          title: '组合筛选',
          blocks: [
            {
              type: 'table',
              headers: ['筛选', '适合场景', '注意'],
              rows: [
                ['赛道', '电子机器人、机械、综合、数学基础、设计艺术、经管商科、医学技能', '赛道与竞赛内容相关，不等于院系限制'],
                ['难度', '按 1–5 星评估备赛门槛', '星级是平台参考，不替代官方参赛资格'],
                ['月份', '判断报名、校赛或国赛的大致时间', '以官方通知为准，平台时间用于规划参考'],
                ['关键词', '直接搜竞赛全名、简称、方向', '无结果时可尝试更短关键词或收录未知竞赛'],
              ],
            },
            { type: 'callout', tone: 'tip', title: '组合使用', text: '例如选择“电子机器人 + 3 星 + 5 月”，可以快速找到春季集中备赛、门槛适中的项目。' },
          ],
        },
        {
          id: 'search',
          title: '搜索与无结果处理',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '输入关键词', text: '优先输入竞赛全名中的一个完整词，如“电子设计”“机器人大赛”“数学建模”。' },
                { title: '查看结果', text: '点击搜索结果直接进入详情；小程序搜索模式可点“取消”回到浏览模式。' },
                { title: '没有结果', text: '缩短关键词；仍未找到时，网页端可通过 AI 问答提交官方通知，等待管理员审核入库。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '时间轴上的月份表示平台记录的关键时间，不一定等于报名截止日期。',
        '先把感兴趣的比赛加入计划，再按月份回头看整年安排，比临时找比赛更稳定。',
      ],
      faqs: [
        { q: '为什么某个竞赛没有显示具体月份？', a: '官方当年通知尚未发布或平台还未核验时间，因此归入“时间待定”。可先查看官网链接并关注后续更新。' },
        { q: '筛选后列表为空怎么办？', a: '减少筛选条件，或清空关键词；也可能是当前没有满足全部条件的竞赛。' },
      ],
      related: ['competition-detail', 'competition-ai', 'schedule-ai'],
    },
    {
      id: 'competition-detail',
      category: 'discover',
      title: '读懂竞赛详情、赛制、技术栈与资源',
      summary: '用详情页判断比赛是否适合自己，并找到赛项、技术要求、官方链接和学习资源。',
      intro: '竞赛详情不是简单的介绍页。它把竞赛主信息、子赛项、技术栈、资源和官方入口放在一起，帮助你从“感兴趣”走到“知道怎么准备”。',
      tags: ['竞赛详情', '赛制', '技术栈', '子赛项', '学习资源', '官网'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-competition-detail.png',
      sections: [
        {
          id: 'overview',
          title: '先看主信息',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '竞赛定位', text: '看赛道、难度、适合年级和核心方向，判断是否与自己的能力阶段匹配。' },
                { title: '时间与状态', text: '关注月份、报名与比赛节点；pending 表示仍在审核或用 AI 收录，active 才是稳定入库内容。' },
                { title: '官方入口', text: '优先从官网或官方通知核对报名资格、费用、组队人数和材料要求。' },
                { title: '平台说明', text: '平台的难度、推荐技术栈和资源属于备赛参考，不替代当年官方规则。' },
              ],
            },
          ],
        },
        {
          id: 'process',
          title: '选择子赛项',
          blocks: [
            { type: 'paragraph', text: '同一竞赛可能包含多个赛项。展开子赛项后重点看赛制、组队方式、技术栈和达标建议。网页端信息更完整，小程序适合快速浏览。' },
            {
              type: 'steps',
              items: [
                { title: '筛选方向', text: '按自己会的硬件、软件、算法、设计或商业能力选择赛项。' },
                { title: '查看技术栈树', text: '从基础到进阶了解需要补齐的知识点；不要一次学完所有节点。' },
                { title: '记录差距', text: '把当前不会但必须掌握的技术写成学习计划或小组任务。' },
              ],
            },
          ],
        },
        {
          id: 'resources',
          title: '使用推荐资源',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '官方文档', text: '规则、器件手册、软件文档优先。平台会标注来源类型，人工核验资源带有“已核实”标记。' },
                { title: '课程与视频', text: '适合补齐基础概念；看之前先确认发布时间和版本。' },
                { title: '项目与工具', text: '用于参考实现、搭建环境和寻找练习项目。' },
                { title: '搜索模板', text: '部分资源是平台搜索入口，不是固定链接；点击后会到对应平台继续检索。' },
              ],
            },
            { type: 'callout', tone: 'info', title: '先规则后技术', text: '在投入大量时间学习技术栈前，先确认赛项规则、器材限制和提交要求，避免准备方向与当年赛制不一致。' },
          ],
        },
      ],
      tips: [
        '详情页看到合适赛项后，直接生成备赛计划，比先收藏再整理更不容易遗漏。',
        '组队前把技术栈页面发给潜在队友，能更快判断分工。',
      ],
      faqs: [
        { q: 'pending 状态的竞赛能查看吗？', a: '可以查看，但内容可能来自 AI 提炼，需以官方通知核对。管理员审核后会转为 active。' },
        { q: '技术栈节点是否必须全部掌握？', a: '不需要。节点用于说明知识范围，实际比赛通常只需要其中一部分；按赛项和分工选择。' },
      ],
      related: ['competition-timeline', 'competition-ai', 'schedule-ai'],
    },
    {
      id: 'competition-ai',
      category: 'discover',
      title: 'AI 问答与未知竞赛收录',
      summary: '围绕当前竞赛提问、粘贴官方通知让 AI 提炼，并了解从待审核到正式入库的流程。',
      intro: 'AI 问答适合解释赛制、梳理技术路线和制定初步方案；未知竞赛收录适合平台尚未覆盖的比赛。两者都应以官方资料为最终依据。',
      tags: ['AI 问答', 'DeepSeek', '未知竞赛', '收录', '官方通知', '审核'],
      audiences: ['student', 'leader', 'member', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: false,
      sections: [
        {
          id: 'chat',
          title: '在竞赛上下文里提问',
          blocks: [
            { type: 'paragraph', text: '从竞赛详情进入问答中心时，当前竞赛会作为上下文带入。问题越具体，回答越可执行。' },
            {
              type: 'bullets',
              items: [
                { title: '适合问', text: '“这个赛项需要哪些基础？”“给我一个 8 周备赛安排。”“三个人如何分工？”' },
                { title: '不适合直接依赖', text: '报名截止时间、当年器材限制、证书要求等高风险信息必须再查官网。' },
                { title: '追加追问', text: '同一会话可持续追问，让 AI 根据前文压缩范围或调整计划。' },
              ],
            },
          ],
        },
        {
          id: 'ingest',
          title: '收录未知竞赛',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '准备官方材料', text: '复制官方通知正文，附上可访问的来源链接；没有来源的 AI 提炼不会直接入库。' },
                { title: '提交提炼', text: '网页端进入 AI 收录入口，小程序使用“收录未知竞赛”页面，粘贴材料并提交。' },
                { title: '等待审核', text: '结果先以 pending 状态保存，管理员核对赛制、时间、来源和资源后转为 active。' },
                { title: '后续修改', text: '正式入库后可按普通竞赛使用；如发现错误，通过反馈说明竞赛名和需修改字段。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '来源必须可核验', text: '只提交截图或二手转述容易造成时间和规则误判。优先使用官网、学校通知或赛事组织方公众号原文。' },
          ],
        },
      ],
      tips: [
        '让 AI 制定计划时同时给出截止日期、每周时间和现有基础。',
        'AI 给出的资源链接可能失效，优先使用详情页中带“已核实”标记的资源。',
      ],
      faqs: [
        { q: 'AI 回答能当作官方规则吗？', a: '不能。AI 用于理解和规划，报名资格、时间、材料与评审规则必须以官方通知为准。' },
        { q: '收录审核一般多久？', a: '取决于材料完整度和管理员处理时间；来源清晰、字段齐全的材料通常更容易通过。' },
      ],
      related: ['competition-detail', 'admin-console', 'troubleshooting'],
    },
    {
      id: 'schedule-ai',
      category: 'plan',
      title: '用 AI 生成第一份备赛计划',
      summary: '选择竞赛和目标后，让 AI 拆成阶段、任务与检查点，再据此安排每周投入。',
      intro: 'AI 备赛计划的价值不是自动替你决定一切，而是把大目标拆成能勾选、能分工、能检查的任务。生成后仍需要你确认时间和内容。',
      tags: ['AI 计划', '备赛日程', '阶段任务', '目标', '截止时间'],
      audiences: ['student', 'leader'],
      platforms: ['web', 'mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-schedule.png',
      sections: [
        {
          id: 'prepare',
          title: '准备输入',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '明确比赛', text: '先选竞赛和子赛项。不同赛项的知识范围与交付物差异很大。' },
                { title: '写清目标', text: '例如“第一次参赛，完成可演示作品并进入校赛”。' },
                { title: '给出可用时间', text: '说明每周能投入的小时数、不能训练的日期和队伍当前基础。' },
                { title: '指定截止节点', text: '把比赛提交或校赛日期设为最终节点。' },
              ],
            },
          ],
        },
        {
          id: 'generate',
          title: '生成与检查',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '从竞赛详情进入', text: '点击“AI 制定计划”或“加入日程”，按页面提示确认比赛和目标。' },
                { title: '等待生成', text: 'AI 可能耗时较长，页面会显示生成状态。不要重复点击导致重复计划。' },
                { title: '检查阶段', text: '确认是否覆盖选题、基础学习、方案设计、制作、联调、测试、答辩和复盘。' },
                { title: '修改任务', text: '删除不现实的任务，调整顺序与日期，补充器材采购、场地预约等实际事项。' },
                { title: '保存并开始', text: '保存后到日程页逐项执行；完成情况会用于后续进度统计。' },
              ],
            },
            { type: 'callout', tone: 'tip', title: '给计划留缓冲', text: '不要把每个周末排满。至少预留一次整机联调、返工和材料提交检查时间。' },
          ],
        },
        {
          id: 'optimize',
          title: '根据进度优化',
          blocks: [
            { type: 'paragraph', text: '计划执行滞后时，使用“AI 修改”或在对话中说明已完成内容、剩余时间和阻塞点。系统会基于当前计划重新排布，而不是从零生成。' },
            {
              type: 'bullets',
              items: [
                { title: '先说真实进度', text: '例如“硬件完成 70%，软件联调未开始，距校赛 18 天”。' },
                { title: '说明约束', text: '列出考试周、器材到货时间、成员空闲时间等约束。' },
                { title: '保留关键节点', text: '不要让优化结果挤掉必须提交材料、测试或答辩准备的节点。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '计划生成后先看总时长是否超过可用时间，再看任务顺序。',
        '小组计划应在成员确定后生成，这样分工更接近真实角色。',
      ],
      faqs: [
        { q: '生成失败或超时怎么办？', a: '先检查网络，再重新生成一次。若持续失败，可自编计划或用文档导入；AI 服务异常不影响其他模块。' },
        { q: '一个人可以生成多份计划吗？', a: '可以。建议按竞赛或学习主题区分，过期计划及时删除，避免日程页过于拥挤。' },
      ],
      related: ['schedule-manual', 'schedule-execution', 'team-plan'],
    },
    {
      id: 'schedule-manual',
      category: 'plan',
      title: '自编、导入与对话式计划',
      summary: '除 AI 一键生成外，还可以手动编写、导入 Word/PDF/Excel/Markdown，或先和 AI 对话再成稿。',
      intro: '不同场景适合不同创建方式。已有成熟计划时用导入，信息还不完整时用对话，明确知道每一步时直接自编。',
      tags: ['自编计划', '文档导入', '对话式计划', '飞书文档', 'Excel', 'PDF'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: false,
      sections: [
        {
          id: 'choose',
          title: '选择创建方式',
          blocks: [
            {
              type: 'table',
              headers: ['方式', '适合情况', '结果'],
              rows: [
                ['AI 生成', '只有比赛名称和大致目标', '自动生成阶段与任务，适合首版'],
                ['自编', '已有明确周计划和分工', '完全按你填写的内容保存'],
                ['文档导入', 'Word、PDF、Excel、Markdown 或飞书文档里已有计划', 'AI 只做格式划分，尽量保留原文'],
                ['对话式', '目标、时间或分工还需要讨论', '先问清条件，再输出计划'],
              ],
            },
          ],
        },
        {
          id: 'manual',
          title: '手动编写',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '新建计划', text: '在日程页选择“自编计划”，填写标题、竞赛和周期。' },
                { title: '按阶段添加任务', text: '每个阶段写清目标，任务尽量具体到一个可验证结果。' },
                { title: '设置时间与负责人', text: '个人计划可只写时间；小组计划可指定部门和负责人。' },
                { title: '保存后调整', text: '后续可在详情页直接勾选、编辑或删除任务。' },
              ],
            },
          ],
        },
        {
          id: 'import',
          title: '导入已有文档',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '上传文件', text: '支持常见计划文档，单文件不要超过页面提示上限；扫描图片型 PDF 可能没有可读文字。' },
                { title: '等待解析', text: '系统会识别标题、阶段和任务，并在预览中展示。' },
                { title: '核对原文', text: '检查任务是否被漏掉、错分阶段或合并；AI 只做格式划分，仍需人工确认。' },
                { title: '保存', text: '确认无误后保存为备赛或学习计划。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '复杂表格', text: '带合并单元格、大量颜色标注或图片的表格可能识别不完整。先整理成简单标题和列表再导入更稳。' },
          ],
        },
        {
          id: 'chat',
          title: '对话式生成',
          blocks: [
            { type: 'paragraph', text: '对话式计划会先询问必要信息，例如比赛、目标、周期、每周时间、成员基础和分工。信息足够后生成计划。' },
            {
              type: 'bullets',
              items: [
                { title: '回答具体', text: '不要只回复“都可以”，给出真实约束更容易得到可执行结果。' },
                { title: '中途修改', text: '发现方向不对时直接说明，例如“硬件基础较弱，前两周增加基础训练”。' },
                { title: '确认保存', text: '生成后先预览，再保存；如果只是试验，可以不保存并关闭。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '导入前删除目录、页眉页脚和无关说明，可以提升识别准确度。',
        '飞书文档导入要求文档中有可读文本，纯图片文档无法解析。',
      ],
      faqs: [
        { q: '文档导入会改写原文吗？', a: '系统会尽量保留原文，只把内容拆进阶段和任务；预览阶段可人工修正。' },
        { q: '导入失败怎么办？', a: '先确认文件格式和大小，再尝试将内容复制成纯文本或简化表格。扫描版 PDF 需先 OCR。' },
      ],
      related: ['schedule-ai', 'schedule-execution', 'team-plan'],
    },
    {
      id: 'schedule-execution',
      category: 'plan',
      title: '执行日程、笔记、月历与导出',
      summary: '计划保存后如何勾选任务、写每日笔记、查看月历完成情况，并导出 Markdown、Excel 或飞书文档。',
      intro: '计划的真正价值在执行。日程页同时承担任务跟踪、每日笔记、月历回顾和导出归档。',
      tags: ['任务勾选', '日程笔记', '月历', '导出', 'Markdown', 'Excel', '飞书'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: false,
      sections: [
        {
          id: 'tasks',
          title: '勾选与调整任务',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '完成任务', text: '勾选任务后会记录完成状态和完成时间，用于进度统计。' },
                { title: '多次任务', text: '需要重复执行的训练任务可记录多次完成，不必一次勾死。' },
                { title: '拆分任务', text: '任务过大时拆成子任务，分别设置负责人或时间。' },
                { title: '调整计划', text: '时间冲突时及时修改，不要为了保持“完成率”把已完成任务误删。' },
              ],
            },
          ],
        },
        {
          id: 'notes-calendar',
          title: '写笔记与查看月历',
          blocks: [
            { type: 'paragraph', text: '日程笔记用于记录当天进展、问题和下一步。月历把完成任务和笔记聚合到日期上，方便复盘备赛节奏。' },
            {
              type: 'steps',
              items: [
                { title: '选择日期', text: '在日程或月历中打开当天。' },
                { title: '记录内容', text: '写下完成事项、阻塞点、决策和明日计划。' },
                { title: '关联飞书', text: '网页端绑定飞书后，可从飞书导入或导出笔记，便于长文编辑。' },
                { title: '月度回顾', text: '切换月份查看完成事项，关注连续停滞和周分布，而不只看总完成率。' },
              ],
            },
          ],
        },
        {
          id: 'export',
          title: '导出与分享',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: 'Markdown', text: '适合归档、版本管理和导入其他文档工具。' },
                { title: 'Excel', text: '适合按任务表格查看、筛选和打印。' },
                { title: '飞书文档', text: '网页端绑定飞书后可新建飞书文档并写入计划内容。' },
                { title: '小程序', text: '可查看和勾选任务；复杂导出与飞书操作建议使用网页端。' },
              ],
            },
            { type: 'callout', tone: 'info', title: '导出不是备份账号', text: '导出用于归档和分享。账号数据仍保存在服务器，换端登录后可继续使用。' },
          ],
        },
      ],
      tips: [
        '每天结束前补齐当天笔记，比周末一次性回忆更可靠。',
        '项目比赛前至少导出一次最终计划，便于复盘和后续队伍复用。',
      ],
      faqs: [
        { q: '为什么月历没有显示某些任务？', a: '月历通常按完成日期聚合；未完成任务不会出现在已完成事项中。请检查任务是否真实勾选。' },
        { q: '删除计划后还能恢复吗？', a: '删除通常不可撤销。重要计划先导出，再删除旧版本。' },
      ],
      related: ['schedule-ai', 'schedule-manual', 'study-plan'],
    },
    {
      id: 'study-plan',
      category: 'plan',
      title: '建立学习日程与专题训练',
      summary: '把技术短板、课程学习和长期训练拆成独立学习计划，并配套资源、笔记和任务跟踪。',
      intro: '学习日程和竞赛日程分开管理：竞赛日程围绕比赛节点，学习日程围绕能力建设。两者可以关联，但不必把所有学习任务塞进比赛计划。',
      tags: ['学习日程', '技术栈', '专题训练', '学习资源', '学习笔记'],
      audiences: ['student', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: false,
      image: 'feature-study.png',
      sections: [
        {
          id: 'create',
          title: '创建学习主题',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '确定主题', text: '例如“STM32 GPIO 与定时器”“数据结构图论基础”“机械制图规范”。' },
                { title: '写清起点和目标', text: '起点影响资源难度，目标要可验证，例如“能独立完成一个定时器中断实验”。' },
                { title: '估算时间', text: '填写每周可投入时间和预计周期，避免计划过密。' },
                { title: '选择生成方式', text: 'AI、自编、文档导入和对话式均可使用。' },
              ],
            },
          ],
        },
        {
          id: 'execute',
          title: '执行专题训练',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '任务按产出写', text: '“看完教程”不如“完成一个可运行示例并记录问题”。' },
                { title: '配套资源', text: '在详情中查看课程、文档、视频和项目建议；资源按类型标记。' },
                { title: '记录笔记', text: '把概念、代码片段、调试过程和待复习点写入当天笔记。' },
                { title: '定期回顾', text: '每周回看未完成任务，判断是时间不足、资源不合适还是目标过大。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '一个学习计划只解决一个主要能力，不要把整个专业课程都塞进去。',
        '学习任务完成后可在小组任务中复用，避免重复录入。',
      ],
      faqs: [
        { q: '学习日程和备赛日程有什么区别？', a: '学习日程关注能力成长，备赛日程关注赛事节点和交付物；两者可以相互引用。' },
        { q: '没有明确资源怎么办？', a: '先写目标，系统会基于技术栈给出资源建议；也可自行上传资源并在任务中引用。' },
      ],
      related: ['schedule-manual', 'schedule-execution', 'resource-library'],
    },
    {
      id: 'team-create',
      category: 'team',
      title: '创建小组、邀请成员与加入团队',
      summary: '从零建组，生成邀请码或分享卡片，并处理加入、预览和成员初始设置。',
      intro: '小组是协作数据的主容器。计划、任务、资料、群聊、考勤和预约项目都围绕小组组织。',
      tags: ['创建小组', '邀请码', '加入小组', '分享', '成员'],
      audiences: ['leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-team.png',
      sections: [
        {
          id: 'create',
          title: '创建小组',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '新建小组', text: '填写组名、目标竞赛、简介和方向。组名应能区分项目，不要只写“比赛小组”。' },
                { title: '确定角色', text: '先保留负责人和核心角色；后期成员加入后再细化部门。' },
                { title: '开启协作模块', text: '按需要启用任务、进度、资料、考勤和资源预约。' },
                { title: '邀请成员', text: '复制邀请码或分享卡片；小程序可直接分享到好友或朋友圈。' },
              ],
            },
          ],
        },
        {
          id: 'join',
          title: '加入已有小组',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '获取邀请码', text: '向组长索取 8 位邀请码，或打开分享链接。' },
                { title: '预览小组', text: '小程序会先显示组名、人数和加入状态，确认后再加入。' },
                { title: '登录并加入', text: '未登录时先完成登录，邀请码会暂存，登录后继续。' },
                { title: '确认角色', text: '加入后查看自己的部门和权限，必要时请组长调整。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '不要公开邀请码', text: '邀请码等同于入组凭证，发到公开群或帖子中可能引入无关成员。' },
          ],
        },
        {
          id: 'manage',
          title: '组长初始管理',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '设置角色', text: '按硬件、软件、算法、结构、运营、文档等职责创建角色。' },
                { title: '分配成员', text: '每位成员可拥有少量关键角色，避免人人全权限。' },
                { title: '固定规范', text: '在小组公告或资料中写清命名、文件归档、汇报和考勤规则。' },
                { title: '转让与解散', text: '组长变更或解散属于高风险操作，执行前先确认成员和资料已备份。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '建组后第一件事是写项目目标和比赛节点，而不是立刻拉满所有功能。',
        '邀请链接适合私聊发送，公开传播时使用只读介绍页。',
      ],
      faqs: [
        { q: '邀请码在哪里找？', a: '组长在小组详情或成员管理页生成、查看和刷新邀请码。' },
        { q: '加入后看不到某些功能？', a: '功能受角色权限控制。请组长在成员与角色页检查你的权限。' },
      ],
      related: ['team-roles', 'team-plan', 'team-communication'],
    },
    {
      id: 'team-roles',
      category: 'team',
      title: '成员、角色与权限',
      summary: '理解组长、部门角色和任务勾选权限，避免“能看到页面但不能操作”的困惑。',
      intro: '小组采用角色和权限组合。组长拥有完整管理权，普通成员按角色获得对应能力；部分任务还受部门归属限制。',
      tags: ['成员管理', '角色', '权限', '部门', '组长', '转让'],
      audiences: ['leader', 'member', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: false,
      sections: [
        {
          id: 'model',
          title: '权限模型',
          blocks: [
            {
              type: 'table',
              headers: ['身份', '可以做什么', '不能做什么'],
              rows: [
                ['组长', '管理成员、角色、计划、任务、资料、考勤；可勾选全部任务', '不能绕过平台账号安全和管理员审计'],
                ['部门角色', '按被授予的权限管理本部门任务、资料或活动', '不能自动获得其他部门权限'],
                ['普通成员', '查看小组、完成本人任务、参与讨论和上传允许的资料', '不能随意删除他人内容或修改组织设置'],
              ],
            },
            { type: 'callout', tone: 'info', title: '部门任务', text: '部门任务通常由对应部门成员勾选；通用任务全组可参与，组长和具备管理权限的人可协助。' },
          ],
        },
        {
          id: 'manage',
          title: '调整角色',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '进入成员页', text: '组长打开“成员与角色”，先确认角色定义是否清晰。' },
                { title: '创建或编辑角色', text: '填写角色名、层级和权限。权限越集中，管理越简单，但成员自主性越低。' },
                { title: '分配成员', text: '选择成员并勾选角色。一个人可承担多个职责，但建议不超过少量关键角色。' },
                { title: '验证权限', text: '用成员账号检查任务、资料和计划页，确认可操作范围符合预期。' },
              ],
            },
          ],
        },
        {
          id: 'transfer',
          title: '转让、移除与解散',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '移除成员', text: '先处理该成员名下未完成任务和资料引用，再移除。' },
                { title: '转让组长', text: '确认新组长已了解管理职责，并保留双方角色。' },
                { title: '解散小组', text: '这是不可逆操作。提前导出计划、下载资料并通知成员。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '角色名称要与实际工作一致，例如“电控”“视觉”“结构”，不要使用“管理员1/2”。',
        '权限问题先看角色，再看任务所属部门，最后再看登录账号是否正确。',
      ],
      faqs: [
        { q: '为什么我能看到任务但不能勾选？', a: '该任务可能属于其他部门，或你的角色没有对应勾选权限。请联系组长调整。' },
        { q: '组长可以把所有权限都给自己以外的人吗？', a: '组长身份本身保留完整管理权；角色分配用于补充成员的职责范围。' },
      ],
      related: ['team-create', 'team-plan', 'team-progress'],
    },
    {
      id: 'team-plan',
      category: 'team',
      title: '小组备赛计划、任务分配与 AI 建组',
      summary: '把竞赛计划转成部门任务，使用 AI 建议分组，并跟踪多次训练和子任务。',
      intro: '小组计划不是个人计划的复制。它需要明确部门、负责人、任务依赖和完成标准，才能支持多人协作。',
      tags: ['小组计划', '部门分工', 'AI 建组', '任务拆分', '多次任务', '负责人'],
      audiences: ['leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 7,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-team-plan.png',
      sections: [
        {
          id: 'generate',
          title: '生成小组计划',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '确定比赛与目标', text: '在小组详情中选择目标竞赛和本届目标。' },
                { title: '补全成员信息', text: '先设置角色和成员能力，AI 分组建议才有依据。' },
                { title: '生成或导入计划', text: '可 AI 生成、对话式生成、自编或从文档导入。' },
                { title: '检查部门归属', text: '每个任务都应有清晰部门或归为“通用”，避免全部堆在默认部门。' },
                { title: '发布给全组', text: '保存后通知成员查看自己的任务。' },
              ],
            },
          ],
        },
        {
          id: 'tasks',
          title: '任务操作',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '勾选完成', text: '记录完成人和完成时间，用于进度统计。' },
                { title: '拆分子任务', text: '将大任务拆成并行子项，分别描述交付物。' },
                { title: '多次完成', text: '训练、测试、评审等重复任务可多次记录完成，适合迭代项目。' },
                { title: 'AI 任务拆解', text: '对复杂任务请求拆解和关键词资源建议，再人工删改。' },
              ],
            },
          ],
        },
        {
          id: 'grouping',
          title: 'AI 智能分组',
          blocks: [
            { type: 'paragraph', text: '智能分组会综合成员角色、能力和任务需求给出建议，但不会替代负责人决策。' },
            {
              type: 'steps',
              items: [
                { title: '先补齐资料', text: '成员角色、技能和可用时间越完整，建议越接近实际。' },
                { title: '查看建议', text: '检查是否存在一个人承担过多关键任务或职责冲突。' },
                { title: '人工调整', text: '应用建议后仍可修改成员角色和任务负责人。' },
              ],
            },
          ],
        },
        {
          id: 'link-schedule',
          title: '与个人日程联动',
          blocks: [
            { type: 'paragraph', text: '成员可在个人日程页看到自己所在部门及通用任务。这样既保留小组计划统一视图，也让每个人有可执行的个人清单。' },
          ],
        },
      ],
      tips: [
        '任务描述包含验收标准，例如“完成两轮循迹测试并记录误差”。',
        'AI 生成后先删掉重复任务，再发布，减少成员反复确认。',
      ],
      faqs: [
        { q: '为什么任务全部在“通用”？', a: '生成时未提供或未保留部门信息。组长可在计划中逐项调整部门。' },
        { q: '成员可以直接修改计划吗？', a: '取决于角色权限。普通成员通常可完成和评论任务，结构与负责人调整由具备计划权限的人执行。' },
      ],
      related: ['team-roles', 'team-progress', 'schedule-ai'],
    },
    {
      id: 'team-progress',
      category: 'team',
      title: '任务看板、进度汇报与讨论',
      summary: '用看板跟踪状态，用进度汇报记录阶段成果，用评论和讨论解决执行中的问题。',
      intro: '任务看板回答“现在做什么”，进度汇报回答“这一阶段做到哪里”，讨论区回答“遇到的问题怎么解决”。三者配合，避免信息只散落在群聊里。',
      tags: ['任务看板', '进度汇报', '评论', '讨论', '阻塞', '里程碑'],
      audiences: ['leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: false,
      image: 'feature-team-progress.png',
      sections: [
        {
          id: 'board',
          title: '任务看板',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '建任务', text: '填写标题、说明、负责人、截止时间和优先级。' },
                { title: '拖动状态', text: '按待处理、进行中、待验收、完成推进；状态变化应反映真实工作。' },
                { title: '写验收标准', text: '把“做好了”改成可检查的结果，如文件、截图、测试数据或演示视频。' },
                { title: '定期清理', text: '长期不动的任务要重新拆分、改期或关闭，避免看板失真。' },
              ],
            },
          ],
        },
        {
          id: 'report',
          title: '写进度汇报',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '已完成', text: '写结果而不是过程，例如“完成电源板焊接并通过上电测试”。' },
                { title: '下一步', text: '列出下一次检查前要完成的事项。' },
                { title: '阻塞项', text: '明确需要谁、在什么时间前提供什么支持。' },
                { title: '附件', text: '可附截图、文档、代码或测试数据，减少口头解释。' },
              ],
            },
            { type: 'callout', tone: 'tip', title: '固定节奏', text: '例如每周日提交一次组内汇报、每次里程碑后录一段演示。固定节奏比临时追问更有效。' },
          ],
        },
        {
          id: 'discussion',
          title: '评论与讨论',
          blocks: [
            { type: 'paragraph', text: '任务评论适合围绕具体任务讨论；小组讨论区适合跨任务决策。需要长期保留的结论应整理到资料或计划说明中。' },
            {
              type: 'bullets',
              items: [
                { title: '@ 相关成员', text: '把问题直接交给能处理的人，并写清期望结果。' },
                { title: '避免重复群聊', text: '关键决定在讨论区留痕，群聊用于即时沟通。' },
                { title: '结论归档', text: '把最终方案、版本和负责人写进任务说明或小组资料。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '进度汇报只写事实，不用“基本完成”“差不多了”这类无法验收的描述。',
        '红色风险要尽早暴露，不要等到截止前才在群里说明。',
      ],
      faqs: [
        { q: '任务和进度汇报有什么区别？', a: '任务是可执行工作项，进度汇报是阶段状态总结。任务状态便于看板，汇报便于复盘和沟通。' },
        { q: '成员可以看到全组汇报吗？', a: '通常按小组权限查看。敏感内容应放在有权限的资料或私聊中。' },
      ],
      related: ['team-plan', 'team-files', 'team-communication'],
    },
    {
      id: 'team-files',
      category: 'team',
      title: '小组资料、文件预览与飞书导入',
      summary: '管理项目资料、附件和文档，使用网页端预览 Word/Excel/PDF，导入飞书云盘文档。',
      intro: '小组资料集中保存项目文档和附件。重要资料应使用清晰命名和目录，而不是只留在群聊记录中。',
      tags: ['小组资料', '文件上传', 'Office 预览', '飞书云盘', '附件', '归档'],
      audiences: ['leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: false,
      image: 'feature-team-files.png',
      sections: [
        {
          id: 'upload',
          title: '上传和引用资料',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '选择资料类型', text: '新建资料、上传文件或引用个人资源库中的文件。' },
                { title: '命名', text: '使用“阶段_内容_版本_日期”的格式，例如“联调_主控接线_v3_20261120”。' },
                { title: '添加说明', text: '写清用途、负责人和适用范围，避免他人误用旧版本。' },
                { title: '分享给组员', text: '保存后成员可在小组资料页查看和下载有权限的文件。' },
              ],
            },
          ],
        },
        {
          id: 'preview',
          title: '网页端预览',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: 'Word', text: '可在网页内预览内容；复杂排版可能与原文件略有差异。' },
                { title: 'Excel', text: '可预览表格数据，超大文件建议下载后查看。' },
                { title: 'PDF', text: '网页内查看；扫描件可看版式但不可搜索文字。' },
                { title: '图片和文本', text: '可直接预览，HTML/Markdown 使用沙箱方式展示。' },
                { title: '小程序', text: '通常调用微信文件打开能力；复杂 Office 预览建议在网页端完成。' },
              ],
            },
          ],
        },
        {
          id: 'feishu',
          title: '飞书文档导入',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '绑定飞书', text: '先到账号安全页完成飞书授权。' },
                { title: '选择文档', text: '在资料页选择从飞书导入，进入云盘并按文件夹找到文档。' },
                { title: '转换内容', text: '系统会读取可读文本和图片；纯图片、附件型文档可能回退为飞书链接。' },
                { title: '检查预览', text: '导入后打开预览，确认标题、图片和正文完整。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '权限变化', text: '如果飞书原文档权限被收回，已转换的站内内容仍可查看；引用型链接可能失效。' },
          ],
        },
      ],
      tips: [
        '不要把唯一版本放在群聊附件里，正式资料统一进小组资料页。',
        '重要节点前下载一份归档副本，防止软件版本变化影响预览。',
      ],
      faqs: [
        { q: '小程序能预览所有文件吗？', a: '常规文件可调用微信打开；复杂 Office、HTML 或超大文件建议使用网页端。' },
        { q: '飞书导入后还会同步修改吗？', a: '导入是内容快照。后续原文档改动不会自动回写，需要重新导入或使用飞书链接。' },
      ],
      related: ['resource-library', 'team-progress', 'account-profile'],
    },
    {
      id: 'team-communication',
      category: 'team',
      title: '群聊、考勤打卡与周期打卡',
      summary: '使用小组群聊、成员私信、考勤日历、请假审批、位置打卡和周期任务提醒。',
      intro: '沟通与出勤记录帮助团队保持节奏。群聊用于即时协同，考勤和周期打卡用于需要持续记录的团队制度。',
      tags: ['群聊', '私信', '考勤', '请假', '位置打卡', '周期打卡', '提醒'],
      audiences: ['leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: false,
      image: 'feature-team-chat.png',
      sections: [
        {
          id: 'chat',
          title: '群聊与消息',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '小组群聊', text: '用于日常沟通、文件提醒和快速决策。历史消息可向上加载。' },
                { title: '私信好友', text: '网页端和小程序均支持好友私聊；未读消息在消息中心汇总。' },
                { title: '消息通知', text: '小程序可开启订阅消息，接收预约、打卡和小组提醒。' },
                { title: '群信息', text: '查看成员、公告和群设置；离开群或移除成员受角色权限限制。' },
              ],
            },
          ],
        },
        {
          id: 'attendance',
          title: '考勤与请假',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '组长设置考勤', text: '选择日期或周期、打卡方式和时间范围。' },
                { title: '成员打卡', text: '在考勤页提交签到；需要位置时允许微信获取定位。' },
                { title: '提交请假', text: '填写原因和时间，等待审批。' },
                { title: '查看日历', text: '考勤日历显示正常、迟到、请假和缺勤状态。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '定位权限', text: '拒绝微信定位会导致位置打卡无法完成。只在可信设备上授权，并确认小组定位范围。' },
          ],
        },
        {
          id: 'checkin',
          title: '周期打卡',
          blocks: [
            { type: 'paragraph', text: '周期打卡适合连续学习、训练日报或实验记录。组长设定周期和提交要求，系统会生成待办与提醒。' },
            {
              type: 'bullets',
              items: [
                { title: '按时提交', text: '在周期截止前填写内容并提交；部分任务支持补交但会留痕。' },
                { title: '查看统计', text: '组长查看连续提交、漏交和成员概览。' },
                { title: '开启提醒', text: '小程序在打卡页开启微信订阅消息，避免忘记截止时间。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '考勤规则应在建组时写进公告，避免事后争议。',
        '请假审批结论会在通知中展示，紧急情况仍需电话或当面确认。',
      ],
      faqs: [
        { q: '没有收到订阅消息怎么办？', a: '微信订阅消息需要用户主动授权且一次授权通常对应一次下发。可在小程序“我的 → 消息通知”重新开启。' },
        { q: '定位不准确怎么办？', a: '检查系统定位权限、微信定位开关和网络；在开阔处重试，必要时联系组长使用补卡或人工记录。' },
      ],
      related: ['team-create', 'team-progress', 'account-notifications'],
    },
    {
      id: 'leader-role-map',
      category: 'management',
      title: '负责人角色地图与权限来源',
      summary: '分清小组组长、报销负责人、采购负责人、预约项目负责人、考勤负责人和全站管理员各自能做什么。',
      intro: '系统里“负责人”不是一种统一身份，而是由不同业务对象授予的管理角色。先确认自己负责哪个对象、权限来自哪里，再操作对应工作台。',
      tags: ['负责人', '组长', '权限来源', '小组角色', '报销负责人', '采购负责人', '预约负责人', '考勤负责人'],
      audiences: ['leader', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 7,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-team-plan.png',
      sections: [
        {
          id: 'role-types',
          title: '先分清五类负责人',
          blocks: [
            {
              type: 'table',
              headers: ['负责人类型', '身份来源', '核心管理范围'],
              rows: [
                ['项目小组组长', '创建小组的人，或组长转让后的新组长', '成员、角色、计划、任务、考勤、资料、群聊和预约审批（组长恒有全权限）'],
                ['报销项目负责人', '登录后创建报销项目的账号', '队伍与成员名单、所有队伍及项目级费用、票据附件、锁账、Excel 与附件 ZIP 导出'],
                ['采购档案负责人', '创建采购档案的账号，或档案负责人手动添加的人', '审批人配置、采购申请审批、采购状态、发票、统计、仅空档案可删除'],
                ['资源预约项目负责人', '预约项目创建者，或被加入的协同负责人', '资源台账、审批、项目设置、关闭项目；可拥有与主负责人同等的资源管理权'],
                ['考勤负责人', '组长、拥有考勤管理权限的角色，或页面中显式指定的负责人', '考勤设置、请假审批、代签/补签、考勤看板和异常处理'],
              ],
            },
            { type: 'callout', tone: 'info', title: '负责人不等于管理员', text: '业务负责人只能管理自己负责的小组、报销项目、采购档案或预约项目。全站用户、内容、资源和系统状态由管理员后台权限控制。' },
          ],
        },
        {
          id: 'permission-source',
          title: '权限从哪里来',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '组长身份', text: '组长恒有小组全部权限，即使没有单独勾选某个自定义角色。' },
                { title: '自定义角色', text: '成员最多组合 3 个角色，权限取并集。可授予任务、进度、资料、设备、审批、考勤、成员、角色和小组设置等能力。' },
                { title: '业务对象归属', text: '报销、采购和预约的负责人权限绑定具体项目，不会因为你是别的小组组长而自动获得。' },
                { title: '全站管理员', text: '由超级管理员在后台授予。超级管理员为全权，受限管理员只获得勾选的父模块或子权限。' },
              ],
            },
            {
              type: 'table',
              headers: ['小组权限 key', '页面名称', '典型用途'],
              rows: [
                ['task', '任务管理', '建任务、拆子任务、设负责人、创建打卡任务、评分与选优秀'],
                ['progress', '进度汇报', '提交自由汇报或周期汇报，参与打卡'],
                ['message', '发消息', '参与小组群聊和讨论'],
                ['file_upload / file_delete', '上传资料 / 删除资料', '管理小组文档和附件'],
                ['device / device_approve', '设备管理 / 预约审批', '维护预约资源、通过或驳回预约'],
                ['attendance', '考勤管理', '设置考勤、处理请假、代签与补签'],
                ['member / role / team', '成员管理 / 角色管理 / 小组设置', '拉人、调整成员、维护角色和高风险小组设置'],
              ],
            },
          ],
        },
        {
          id: 'first-day',
          title: '上任后的第一轮检查',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '确认对象', text: '明确自己是哪个小组、报销项目、采购档案或预约项目的负责人，不要凭页面相似判断。' },
                { title: '检查权限', text: '进入成员与角色页，确认组长、自己的角色和关键成员权限；业务模块检查负责人/协同负责人列表。' },
                { title: '补齐实名信息', text: '预约、采购和报销涉及责任与资产，负责人应确保账号已实名。' },
                { title: '建立协作规则', text: '写清审批入口、截止时间、资料命名、考勤模式和异常联系人。' },
                { title: '做一次演练', text: '在正式使用前完成一次任务分配、请假、采购或预约审批，确认成员能看到结果和通知。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '转交负责人前先完成数据和文件交接，再修改组长或业务负责人。',
        '看到“无权限”时先确认业务对象和角色，不要直接反复刷新或重复提交。',
      ],
      faqs: [
        { q: '我是小组组长，为什么不能审批某个采购申请？', a: '采购审批取决于该采购档案的负责人/老师配置，不由小组组长身份自动继承。' },
        { q: '协同负责人和主负责人有什么区别？', a: '资源预约中主负责人是创建者且不可移除，协同负责人拥有同等的资源和审批管理权，可由主负责人增删。' },
        { q: '普通成员能看到负责人页面吗？', a: '只能看到自己权限范围内或公开的内容。管理按钮、审批结果和敏感资源会按角色与服务端权限隐藏。' },
      ],
      related: ['leader-daily-workflow', 'leader-approvals', 'team-roles', 'admin-permissions'],
    },
    {
      id: 'leader-daily-workflow',
      category: 'management',
      title: '负责人日常带队与收尾流程',
      summary: '用固定节奏管理建组、计划、任务、汇报、考勤、资料、风险和成员变更，避免负责人只在截止日前救火。',
      intro: '负责人的工作不是替所有人完成任务，而是让目标、责任、进度和异常始终可见。建议把日常工作分成启动、每周、里程碑和收尾四个阶段。',
      tags: ['负责人', '带队', '建组', '任务分配', '进度汇报', '考勤', '资料归档', '项目收尾', '交接'],
      audiences: ['leader', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 8,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-team-progress.png',
      sections: [
        {
          id: 'startup',
          title: '项目启动',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '建组并写目标', text: '组名包含比赛或项目名，简介写清本届目标、最终交付物和时间范围。' },
                { title: '设计角色', text: '按电控、软件、结构、算法、文档、运营等真实职责建角色，不要只设“管理员”和“组员”。' },
                { title: '邀请核心成员', text: '先拉核心成员并分配角色，再让成员完成实名和通知授权。' },
                { title: '生成或导入计划', text: '以竞赛节点为最终期限，拆分阶段、任务、验收标准和负责人。' },
                { title: '建立小组规则', text: '约定群聊用途、资料命名、周会时间、汇报截止、考勤方式和审批入口。' },
              ],
            },
            { type: 'callout', tone: 'tip', title: '第一周只抓三件事', text: '目标是否清楚、角色是否可执行、下一次检查在什么时候。不要一开始就打开所有功能。' },
          ],
        },
        {
          id: 'weekly',
          title: '每周固定节奏',
          blocks: [
            {
              type: 'table',
              headers: ['时点', '负责人动作', '检查结果'],
              rows: [
                ['周初', '确认本周里程碑、关键任务和负责人', '每项任务有截止时间、交付物和依赖'],
                ['周中', '查看卡住的任务、审批和资源冲突', '阻塞项已指派处理人或调整时间'],
                ['周会', '让成员提交进度、风险与下周计划', '结论写回任务或小组资料，不只留在群聊'],
                ['周末', '检查打卡、考勤、未完成任务和资料版本', '异常有处理记录，下一周计划已更新'],
                ['里程碑', '验收演示、测试数据、文档和答辩材料', '未通过项明确返工人和截止时间'],
              ],
            },
          ],
        },
        {
          id: 'risk',
          title: '风险与成员管理',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '进度失真', text: '任务长期停在“进行中”时，要求拆成可验收子任务，不接受“快好了”作为状态。' },
                { title: '关键人风险', text: '核心成员的任务必须至少有一名备份成员知道环境、账号和数据位置。' },
                { title: '资源风险', text: '器材、场地和采购到货时间要提前进入计划，审批通过不等于已到货。' },
                { title: '成员变更', text: '移除成员前先处理其名下任务、文件和审批；转让组长后双方都保留已有角色。' },
                { title: '通知风险', text: '小程序订阅消息一次授权通常对应一次下发，重要审批仍需在消息中心复查。' },
              ],
            },
          ],
        },
        {
          id: 'closeout',
          title: '项目收尾与交接',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '冻结最终版本', text: '给代码、结构、文档和演示材料标版本，停止在旧文件上继续修改。' },
                { title: '导出关键记录', text: '导出备赛计划、采购统计、报销 Excel、预约台账或必要附件。' },
                { title: '完成归档', text: '将最终资料、测试记录、答辩材料和复盘统一放进小组资料。' },
                { title: '处理未结事务', text: '核对未报销费用、未归还设备、未关闭采购档案和未审批预约。' },
                { title: '复盘与移交', text: '记录有效做法、踩坑和下一届可复用资源；转让负责人前确认权限与文件位置。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '不要直接解散', text: '解散小组通常不可逆。先完成导出、归档和未结事务处理，再决定是否解散。' },
          ],
        },
      ],
      tips: [
        '负责人每周只发布一份统一结论，避免任务、群聊、文档中出现三个互相冲突的版本。',
        '小程序适合快速查看和审批，复杂计划编辑、批量导入、统计导出建议在网页端完成。',
      ],
      faqs: [
        { q: '负责人需要自己完成所有审批吗？', a: '不需要，也不能越权。应按业务把审批人配置到具备职责的负责人或老师，并保证至少还有可用的审批人。' },
        { q: '成员长期不提交进度怎么办？', a: '先确认任务是否过大或负责人不明确，再在任务中明确验收标准与截止时间；仍不执行时按小组规则处理和留痕。' },
        { q: '小程序能做完整带队吗？', a: '能查看计划、任务、汇报、考勤和审批主要流程；批量导入、复杂文件预览、后台和完整统计导出仍推荐网页端。' },
      ],
      related: ['leader-role-map', 'leader-approvals', 'team-plan', 'team-communication'],
    },
    {
      id: 'leader-approvals',
      category: 'management',
      title: '负责人审批工作台与权限边界',
      summary: '集中说明请假、周期汇报、资源预约、采购、报销和资源台账中负责人能审批什么、不能审批什么。',
      intro: '审批不是“看到按钮就点通过”。不同业务有不同审批人、审批条件和留痕要求。负责人应先核对对象、时间和材料，再作决定。',
      tags: ['审批', '负责人', '请假', '周期汇报', '预约审批', '采购审批', '报销纠错', '驳回原因', '越权'],
      audiences: ['leader', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 9,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-booking.png',
      sections: [
        {
          id: 'matrix',
          title: '审批类型总表',
          blocks: [
            {
              type: 'table',
              headers: ['业务', '谁可以处理', '通过/操作后发生什么', '重点检查'],
              rows: [
                ['小组请假', '组长、考勤管理权限、显式考勤负责人', '改为已批准或已驳回，并进入考勤日历/通知', '日期、原因、是否与考勤规则冲突'],
                ['周期汇报', '组长或任务管理权限', '评分 1–5、写评语、选为优秀汇报', '是否按周期提交、自评是否完整、是否迟交'],
                ['资源预约', '项目负责人、协同负责人、拥有 device_approve 的角色', '通过后时段正式占用；驳回释放申请', '时间、资源、容量/库存、用途、冲突'],
                ['物料采购', '该采购档案指定的负责人或老师；超级管理员可兜底', '任一审批人通过即生效；不能审批自己提交的申请', '明细、数量、预算、截图、项目归属'],
                ['报销费用', '报销项目负责人', '可代录、纠错、锁账、删改他人记录；普通成员只能维护本人', '金额、票据、支付人、是否统一支付'],
                ['资源台账', '设备管理权限或项目负责人', '新增、编辑、归档资源，处理库存与预约方式', '重名、容量、库存、审批方式和照片'],
              ],
            },
            { type: 'callout', tone: 'warn', title: '不可越级审批', text: '受限管理员不自动拥有预约或采购审批权；这些权限仍取决于业务负责人配置或超级管理员身份。' },
          ],
        },
        {
          id: 'team-approval',
          title: '小组请假与周期汇报',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '打开待处理入口', text: '进入小组考勤的请假页，或在进度页打开周期汇报看板。' },
                { title: '核对原始信息', text: '请假看时段与原因；周期汇报看任务、周期、正文、附件、自评进度和自评等级。' },
                { title: '处理', text: '请假选择批准或驳回；周期汇报进行评分、写评语或设为优秀。' },
                { title: '保留原因', text: '驳回或评分时应写明依据，避免只留一个状态。' },
                { title: '通知成员', text: '提醒成员在消息中心或微信订阅消息中查看结果。' },
              ],
            },
            { type: 'callout', tone: 'info', title: '考勤代签与补签', text: '代签、补签属于负责人纠错能力。操作前确认现场事实，完成后查看看板是否已从缺勤变为正常、请假或可打卡。' },
          ],
        },
        {
          id: 'booking-purchase',
          title: '预约与采购审批',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '预约先看冲突', text: '确认资源未被占用、数量不超库存、空间人数不超容量，再处理审批。' },
                { title: '首次审批只通过真实时段', text: '不要为未确定的课程、考试或活动提前占位。' },
                { title: '采购核对行项目', text: '检查规格、数量、单价、截图和预算用途；金额异常先退回而不是直接通过。' },
                { title: '不能审批自己', text: '采购申请提交人与审批人相同时，应找另一位负责人或老师处理。' },
                { title: '通过后继续跟踪', text: '审批通过只是进入采购执行，仍需更新状态、收货核对和上传发票。' },
              ],
            },
            {
              type: 'table',
              headers: ['状态', '负责人应关注', '下一步'],
              rows: [
                ['待审批', '材料是否完整、是否重复申请', '通过、驳回或退回补充'],
                ['已通过', '供应商、到货时间和实际金额', '采购执行与收货'],
                ['已驳回', '驳回原因是否已修正', '申请人修改后重提'],
                ['已到货', '数量规格与发票', '核对、上传凭证、归档'],
              ],
            },
          ],
        },
        {
          id: 'expense',
          title: '报销负责人纠错与锁账',
          blocks: [
            {
              type: 'paragraph',
              text: '报销不是审批流，但负责人拥有项目级核对与纠错权。成员只能操作本人名下记录，负责人可以处理代垫、统一支付、公用开销和错误票据。',
            },
            {
              type: 'steps',
              items: [
                { title: '核对归属', text: '确认队伍、成员、费用类型、支付人和票据一致。' },
                { title: '修正异常', text: '在截止前修改本人或他人记录；截止后按项目解锁/纠错流程处理。' },
                { title: '导出前复核', text: '检查总金额、分类统计、票据附件和成员缺项。' },
                { title: '锁账归档', text: '锁账后成员不能随意修改；导出 Excel 与附件 ZIP 留档。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '所有驳回都应写可执行的原因，例如“数量与 BOM 不一致，请改为 2 个并补截图”。',
        '负责人临时不在时，应提前增加协同负责人或备用审批人，不要共享账号。',
      ],
      faqs: [
        { q: '管理员为什么也不能审批我的采购？', a: '预约与采购审批权按业务负责人配置。受限管理员不自动拥有，只有超级管理员可以兜底。' },
        { q: '预约通过后还能取消吗？', a: '可以按预约详情流程取消，但应尽早释放资源和库存，并让参与成员知道。' },
        { q: '报销负责人能修改成员已经提交的票据吗？', a: '负责人拥有项目级纠错权，但应保留原因和正确凭证；锁账后按项目流程处理。' },
      ],
      related: ['team-communication', 'booking', 'purchase', 'expense'],
    },
    {
      id: 'admin-permissions',
      category: 'management',
      title: '管理员角色、分权与安全边界',
      summary: '区分超级管理员和受限管理员，理解父子权限、危险操作、任命流程和最小权限原则。',
      intro: '管理员不是统一的“全权账号”。系统采用轻量 RBAC：超级管理员全权，受限管理员只获得明确勾选的模块或单项权限。',
      tags: ['管理员', '超级管理员', '受限管理员', 'RBAC', '权限分配', '最小权限', '高危操作', '用户管理', '日志审计'],
      audiences: ['admin'],
      platforms: ['web'],
      readMinutes: 8,
      updated: '2026-11-30',
      featured: true,
      sections: [
        {
          id: 'levels',
          title: '管理员层级',
          blocks: [
            {
              type: 'table',
              headers: ['层级', '权限特点', '额外能力', '风险'],
              rows: [
                ['超级管理员', '全部后台模块与全部子权限', '任命/取消管理员、分配权限、预约与采购兜底审批、幽灵内容巡检', '最高，仅授予完全信任账号'],
                ['受限管理员', '只拥有勾选的父模块或子权限', '在授权范围内查看或操作', '权限越宽风险越高；需按职责拆分子权限'],
                ['普通用户', '无后台权限', '使用前台业务', '不能访问 /admin-console 或后台接口'],
              ],
            },
            { type: 'callout', tone: 'danger', title: '账号不可共享', text: '所有后台操作会进入操作日志。多人协作应分别授权，不能共用超级管理员账号。' },
          ],
        },
        {
          id: 'permission-groups',
          title: '权限分组与父子继承',
          blocks: [
            {
              type: 'table',
              headers: ['父模块', '子权限', '适用职责'],
              rows: [
                ['用户管理 user', 'user:view 查看用户；user:moderate 封禁/禁言；user:notify 发送提醒', '客服、社区治理、账号运营'],
                ['内容管理 content', 'content:post 帖子；content:comment 评论', '内容审核与论坛治理'],
                ['资源管理 resource', 'resource:view 查看/下载；resource:delete 删除', '资源审计与文件处置'],
                ['用户反馈 feedback', 'feedback:view 查看；feedback:delete 删除', '用户支持与问题归档'],
                ['日志审计 log', 'log:action 操作日志；log:visit 访问记录（含 IP）', '安全审计与异常追踪'],
              ],
            },
            {
              type: 'bullets',
              items: [
                { title: '父权限', text: '勾选组名代表整组全权，例如 user 会放行 user:view、user:moderate 和 user:notify。' },
                { title: '子权限', text: '只授予单项能力，适合只读审核、仅处理评论或只查看日志等岗位。' },
                { title: '独立模块', text: '竞赛审核、公告、荣誉墙、服务器状态和借用记录不拆子权限，授予即拥有该模块全部操作。' },
                { title: '前端与服务端双校验', text: '前端隐藏按钮只是体验层，后端仍会按权限拒绝越权请求。' },
              ],
            },
          ],
        },
        {
          id: 'grant',
          title: '任命与调整管理员',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '进入用户管理', text: '超级管理员打开后台用户管理，搜索目标账号并核对用户名、邮箱和公开主页。' },
                { title: '打开权限设置', text: '选择“超级管理员”或“受限管理员”。受限管理员至少勾选一个模块。' },
                { title: '按职责授权', text: '先只给完成工作所需的最小权限；需要管理整组时再勾选父模块。' },
                { title: '确认变更', text: '权限变更会提示目标账号与范围，确认后由服务端保存并立即生效。' },
                { title: '验收', text: '让目标账号重新进入后台，确认只看到授权标签；不需要的按钮不可见，接口越权请求返回 403。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '保护规则', text: '只有超级管理员能任命或调整管理员；不能操作自己，也不能移除最后一个超级管理员。' },
          ],
        },
        {
          id: 'high-risk',
          title: '高危权限与撤销',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '封禁', text: '彻底阻止登录和业务使用；仅用于严重违规，执行前核对账号与证据。' },
                { title: '禁言', text: '禁止发帖、评论、私信和团队发言，但仍可浏览；适合临时处置。' },
                { title: '删除内容/资源', text: '帖子和资源删除通常不可恢复，附件和关联数据可能一并清理。' },
                { title: '访问记录', text: '包含 IP 和访问路径，属于敏感数据，只用于安全审计。' },
                { title: '立即降权', text: '发现账号异常或职责变更时，先移除管理员身份和敏感子权限，再调查操作日志。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '优先使用子权限，不要为了省事给每个管理员整组权限。',
        '每次任命都应记录业务负责人、职责范围和复核时间。',
      ],
      faqs: [
        { q: '父权限和子权限同时勾选会冲突吗？', a: '不会。父权限已经覆盖整组；界面会显示半选/只读状态，保存后按父子双向继承判断。' },
        { q: '受限管理员能任命别人吗？', a: '不能，任命和权限分配只有超级管理员可以操作。' },
        { q: '权限改了为什么还看到旧入口？', a: '先刷新账号或重新进入后台。后端会在请求时重新校验，越权接口仍会拒绝。' },
      ],
      related: ['admin-console', 'admin-review-audit', 'leader-role-map', 'account-profile'],
    },
    {
      id: 'admin-review-audit',
      category: 'management',
      title: '管理员审核、处置与审计闭环',
      summary: '按“核对来源、执行处置、通知相关方、记录证据、复盘权限”的闭环处理竞赛、用户、内容、资源和反馈。',
      intro: '管理员操作会直接影响真实用户和公开内容。不要只看单个按钮，而要形成从审核到审计的完整闭环。',
      tags: ['管理员', '竞赛审核', '内容审核', '用户处置', '资源删除', '反馈处理', '操作日志', '访问记录', '公告', '荣誉墙', '借用记录'],
      audiences: ['admin'],
      platforms: ['web'],
      readMinutes: 9,
      updated: '2026-11-30',
      featured: true,
      sections: [
        {
          id: 'competition',
          title: '竞赛审核',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '打开待审核', text: '进入竞赛审核入口，确认是 AI 收录、用户提交还是人工录入。' },
                { title: '核对官方来源', text: '打开 source_url/official_url，确认发布主体、年份、报名时间、组队要求和赛项。' },
                { title: '检查字段', text: '核对名称、赛道、难度、月份、子赛项、技术栈和资源；互相矛盾时先修正。' },
                { title: '决定状态', text: '资料完整可核验才转为 active；无法确认时保持 pending、驳回或要求补充来源。' },
                { title: '复核用户视图', text: '以普通用户视角检查标题、摘要、时间与官网入口，确认没有把推测写成确定事实。' },
              ],
            },
            { type: 'callout', tone: 'danger', title: '不得无来源转正', text: 'AI 提炼结果不能作为唯一官方依据。缺少可访问来源的竞赛应保持待审核。' },
          ],
        },
        {
          id: 'users-content',
          title: '用户与内容处置',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '先看上下文', text: '打开用户详情、内容正文和关联评论，确认是否为恶意行为、误操作或账号异常。' },
                { title: '选择匹配措施', text: '轻微问题优先提醒或删除内容，持续违规再禁言，严重或安全风险才封禁。' },
                { title: '删除前确认影响', text: '帖子删除会清理评论、点赞、收藏和通知；资源删除会影响引用和下载。' },
                { title: '避免重复处罚', text: '查看操作日志和用户状态，避免多个管理员对同一事件重复封禁或删除。' },
                { title: '记录依据', text: '保留页面 ID、标题、时间、证据和处置原因，便于复核与申诉。' },
              ],
            },
          ],
        },
        {
          id: 'resources-feedback',
          title: '资源、反馈与日志',
          blocks: [
            {
              type: 'table',
              headers: ['模块', '查看权限', '高危权限', '使用建议'],
              rows: [
                ['资源管理', 'resource:view 可搜索、查看、越权下载', 'resource:delete 可删除任意用户资源', '先确认文件归属和内容，再决定删除'],
                ['用户反馈', 'feedback:view 查看正文、邮箱和用户', 'feedback:delete 删除反馈记录', '先分类、复现、回复或转交，再归档'],
                ['操作日志', 'log:action 查看全站操作', '不拆子权限', '按动作、用户、目标和时间定位'],
                ['访问记录', 'log:visit 查看路径、IP 与游客', '更敏感', '只用于安全和异常流量排查'],
              ],
            },
            { type: 'callout', tone: 'info', title: '日志是事后证据', text: '发现异常时先查询日志再修改配置或账号权限，避免处置动作覆盖关键线索。' },
          ],
        },
        {
          id: 'publish-close',
          title: '公告、荣誉、借用与收尾',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '公告', text: '确认标题、正文、置顶与弹窗范围；更新维护类公告可设置弹窗，普通通知优先横幅。' },
                { title: '荣誉墙', text: '核对奖项名称、级别、奖等、获奖者、日期和图片；下架不会删除图片，方便复核后重新上架。' },
                { title: '借用记录', text: '仅在 lab/借用记录权限下跨项目查看和导出，原始照片用于资产核对，不作公开传播。' },
                { title: '关闭闭环', text: '处置完成后更新反馈状态、通知相关用户、检查日志是否记录成功，并确认没有残留公开内容。' },
                { title: '复盘', text: '高频问题应转成公告、说明书补充或产品改进，而不是长期靠管理员手工处理。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '删除、封禁和权限变更前都先确认目标 ID，不要只凭昵称判断。',
        '审核竞赛时，平台结论与官方规则不一致时以官方为准。',
      ],
      faqs: [
        { q: '管理员能直接修改用户密码吗？', a: '不能。管理员只能查看账号状态、发送改密提醒或按权限处置账号。' },
        { q: '处理完反馈后一定要删除吗？', a: '不一定。删除会丢失记录；建议先保留用于统计与复盘，只删除无效、重复或包含敏感信息的内容。' },
        { q: '荣誉下架后图片还在吗？', a: '通常保留，管理员仍可预览；这样可修正内容后重新上架。' },
      ],
      related: ['admin-console', 'admin-permissions', 'competition-ai', 'troubleshooting'],
    },
    {
      id: 'resource-library',
      category: 'resource',
      title: '个人资源库、资源分享与帖子',
      summary: '上传个人文件、引用资源、发布经验帖、管理收藏和公开项目主页。',
      intro: '资源模块既保存个人文件，也承载公开分享。个人资源库适合草稿和私有文件，资源分享适合可被他人检索和引用的内容。',
      tags: ['个人资源库', '上传文件', '资源分享', '帖子', '收藏', '公开项目', 'GitHub'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 6,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-share.png',
      sections: [
        {
          id: 'library',
          title: '个人资源库',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '上传文件', text: '网页端“我的 → 我的资源”或小程序“个人资源库”选择文件上传。' },
                { title: '查看配额', text: '页面显示已用空间和单文件上限；大文件优先压缩或使用外部链接。' },
                { title: '开启分享', text: '生成站内分享链接，或在绑定飞书后上传到飞书云盘。' },
                { title: '引用到业务', text: '小组资料、帖子和部分编辑器可直接从个人资源库选择文件。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '撤销分享会失效', text: '撤销资源分享后，所有引用该资源的帖子、资料和链接都会失效，操作前先确认。' },
          ],
        },
        {
          id: 'post',
          category: 'resource',
          title: '发布资源分享',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '选择类型', text: '可发布文章、教程、资料、链接、图片或代码项目。' },
                { title: '写清标题和摘要', text: '标题说明内容，摘要说明适用人群、版本和前置条件。' },
                { title: '添加附件', text: '从本地上传或引用个人资源库文件；注意文件权限和大小。' },
                { title: '发布与编辑', text: '公开帖可被搜索和分享；绑定飞书后可在网页端把长文编辑到飞书再同步。' },
              ],
            },
          ],
        },
        {
          id: 'github',
          title: '代码项目与 GitHub 风主页',
          blocks: [
            {
              type: 'paragraph',
              text: '资源分享中的项目页采用 GitHub 风目录和文件视图。绑定 GitHub 后，可展示公开仓库信息和个人项目主页。',
            },
            {
              type: 'bullets',
              items: [
                { title: '项目目录', text: '按文件树浏览目录和文件，支持只读查看。' },
                { title: '文件预览', text: '文本和常见图片可直接查看；二进制文件下载后打开。' },
                { title: '公开主页', text: '通过用户名访问公开项目和分享内容。' },
                { title: '隐私', text: '不要把密钥、个人信息或未授权代码上传到公开项目。' },
              ],
            },
          ],
        },
        {
          id: 'favorites',
          title: '收藏与检索',
          blocks: [
            { type: 'paragraph', text: '帖子可收藏，收藏内容在“我的 → 我的收藏”集中查看。资源分享列表支持搜索和按标签浏览，公开帖可通过分享链接直接打开。' },
          ],
        },
      ],
      tips: [
        '发布前检查附件中是否包含账号、密钥、手机号等敏感信息。',
        '旧版本资源要在标题或摘要中写清适用版本，避免误导。',
      ],
      faqs: [
        { q: '个人资源库和小组资料有什么区别？', a: '个人资源库属于你本人，可被引用；小组资料属于小组，受小组权限控制。' },
        { q: '删帖后附件会一起删除吗？', a: '帖子删除后其引用会失效；个人资源库原始文件是否保留取决于资源本身是否删除。' },
      ],
      related: ['team-files', 'social-honor', 'account-profile'],
    },
    {
      id: 'social-honor',
      category: 'resource',
      title: '好友、私信、公开主页与荣誉墙',
      summary: '搜索用户、添加好友、私信沟通，查看公开主页和荣誉墙上的成果展示。',
      intro: '社交功能围绕真实项目协作展开。公开主页展示你愿意公开的计划、帖子和小组；私信用于一对一沟通。',
      tags: ['好友', '私信', '公开主页', '荣誉墙', '评论', '帖子'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 4,
      updated: '2026-11-30',
      featured: false,
      image: 'feature-honor.png',
      sections: [
        {
          id: 'friends',
          title: '好友与私信',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '搜索用户', text: '按用户名或昵称搜索，发送好友申请。' },
                { title: '处理申请', text: '在“我的 → 好友”接受或拒绝；申请状态会同步更新。' },
                { title: '发起私信', text: '在好友列表中打开对话，消息会保留历史记录。' },
                { title: '删除好友', text: '删除后不再出现在好友列表，但已有聊天记录通常保留。' },
              ],
            },
          ],
        },
        {
          id: 'profile-honor',
          title: '公开主页与荣誉墙',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '公开主页', text: '展示昵称、头像、公开计划、小组和帖子，不展示邮箱等敏感信息。' },
                { title: '主页评论', text: '登录用户可在公开主页留言；不当内容可由管理员处理。' },
                { title: '荣誉墙', text: '展示竞赛成果和团队荣誉，网页端与小程序均可浏览和分享。' },
                { title: '管理内容', text: '荣誉墙条目由管理员维护；发现错误可通过反馈联系。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '公开主页只展示你允许公开的内容；涉及未发布项目时先确认小组成员意见。',
        '荣誉墙分享到朋友圈时使用页面内置分享按钮，标题和封面会自动带上应用信息。',
      ],
      faqs: [
        { q: '好友能看到我的全部日程吗？', a: '不能。好友关系不会自动开放私有计划和小组内容。' },
        { q: '如何隐藏某些公开内容？', a: '在对应帖子或计划中将可见范围设为私密或仅组内；具体选项以页面当前权限为准。' },
      ],
      related: ['resource-library', 'account-profile', 'team-communication'],
    },
    {
      id: 'expense',
      category: 'ops',
      title: '报销整理：建项目、认领与票据归档',
      summary: '负责人创建报销项目，成员认领并填写费用，最后统一统计、导出和锁账。',
      intro: '报销整理把多人零散费用归集到一个项目中。先建项目并发邀请码，再让成员认领填写，负责人统一核对和导出。',
      tags: ['报销', '费用', '票据', '邀请码', '认领', '锁账', 'Excel', 'ZIP'],
      audiences: ['leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 8,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-expense.png',
      sections: [
        {
          id: 'start',
          title: '负责人创建项目',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '新建报销项目', text: '填写项目名称、比赛、负责人、截止时间和可见范围。' },
                { title: '发送邀请码', text: '成员可通过邀请码或链接认领项目；邀请码只发给实际参与成员。' },
                { title: '设置规则', text: '写清是否允许统一支付、票据命名规则和截止时间。' },
                { title: '跟踪提交', text: '在项目页查看成员填写情况、异常票据和总金额。' },
              ],
            },
          ],
        },
        {
          id: 'claim',
          title: '成员认领与填写',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '打开邀请链接', text: '输入邀请码后认领项目，避免重复录入同一成员。' },
                { title: '新增费用', text: '选择费用类型，填写金额、日期、事由、支付人和票据信息。' },
                { title: '上传票据', text: '拍照或上传图片；系统可识别部分票据并预填关键信息，仍须人工核对。' },
                { title: '保存并复查', text: '检查金额、车次、日期和抬头；确认后提交给负责人。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: 'AI 识别不是报销凭证', text: '图片识别可能误读金额或日期。原始票据和人工核对才是最终依据。' },
          ],
        },
        {
          id: 'manage',
          title: '负责人核对、统计与锁账',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '单人支付', text: '每笔费用归属实际支付人，成员只能维护自己名下的记录。' },
                { title: '统一支付', text: '由负责人统一垫付时，按项目规则归集，避免重复报销。' },
                { title: '附件整理', text: '按票据类型和人员导出附件包，便于财务归档。' },
                { title: '导出 Excel', text: '汇总金额、类别、票据号和人员信息。' },
                { title: '截止锁账', text: '锁账后成员不能随意修改；纠错需负责人按流程解锁或备注。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '当天上传票据并拍照备份，比月底集中整理更少出错。',
        '同车次票据可按规则聚合，但原始票据仍应完整保留。',
      ],
      faqs: [
        { q: '队员可以修改别人的费用吗？', a: '通常不可以。队员只维护本人名下记录，负责人拥有项目级核对与管理权限。' },
        { q: '锁账后发现填错怎么办？', a: '联系负责人处理。负责人可在核对后更正或按项目流程临时解锁。' },
      ],
      related: ['purchase', 'booking', 'team-roles'],
    },
    {
      id: 'purchase',
      category: 'ops',
      title: '物料采购：申请、审批、收货与发票',
      summary: '按项目提交采购申请，负责人和老师审批，跟踪采购状态并上传发票。',
      intro: '采购模块用于把器材需求变成可审批、可跟踪、可留档的申请。先建项目与档案，再提交物料清单。',
      tags: ['物料采购', '采购申请', 'BOM', '审批', '收货', '发票', '档案'],
      audiences: ['student', 'leader', 'member', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 7,
      updated: '2026-11-30',
      featured: false,
      image: 'feature-purchase.png',
      sections: [
        {
          id: 'create',
          title: '提交采购申请',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '选择项目', text: '确认采购归属的竞赛或小组项目。' },
                { title: '填写物料清单', text: '逐项填写名称、规格、数量、预算用途和期望时间。' },
                { title: '上传 BOM', text: '已有表格时可导入并预览，检查行号、数量和单价。' },
                { title: '提交审批', text: '确认总金额、申请人和紧急程度后提交。' },
              ],
            },
          ],
        },
        {
          id: 'approve',
          title: '审批与采购',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '负责人审批', text: '核对必要性、预算和项目归属。' },
                { title: '教师/管理员审批', text: '按采购档案和预算权限处理；驳回时查看原因再修改。' },
                { title: '采购执行', text: '更新订单状态、供应商和实际金额。' },
                { title: '收货核对', text: '到货后检查数量与规格，异常时记录并与供应商沟通。' },
                { title: '发票上传', text: '上传发票或凭证，便于后续报销与归档。' },
              ],
            },
          ],
        },
        {
          id: 'import',
          title: '表格导入注意事项',
          blocks: [
            {
              type: 'paragraph',
              text: '导入只做解析预览，确认后才写入。表头应尽量简洁，数量和价格使用数字；小计、合计行通常会自动跳过。',
            },
            { type: 'callout', tone: 'warn', title: '坏数据会提示行号', text: '如果某行数量为空或不是数字，系统会提示具体行。修复原表后再导入，不要带着错误直接提交。' },
          ],
        },
      ],
      tips: [
        '同一种物料先合并数量，再按规格拆分，避免重复采购。',
        '紧急采购也要补充申请和发票，否则后续无法核销。',
      ],
      faqs: [
        { q: '申请被驳回后怎么办？', a: '打开详情查看驳回原因，修改物料、数量、预算或项目信息后重新提交。' },
        { q: '发票什么时候上传？', a: '商家开票后尽快上传，并在收货状态中确认实际金额和物料。' },
      ],
      related: ['expense', 'booking', 'team-roles'],
    },
    {
      id: 'booking',
      category: 'ops',
      title: '资源预约与借用登记',
      summary: '查看实验室空间和物品库存，拖选时段预约，处理冲突、审批、借用和归还记录。',
      intro: '资源预约同时管理空间、物品和借用登记。预约前先看库存和可用时段，提交后按审批规则等待确认。',
      tags: ['资源预约', '空间', '物品', '库存', '甘特图', '冲突', '审批', '借用登记', '归还'],
      audiences: ['leader', 'member', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 8,
      updated: '2026-11-30',
      featured: true,
      image: 'feature-booking.png',
      sections: [
        {
          id: 'lobby',
          title: '进入预约项目',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '打开资源预约', text: '网页端顶部“资源预约”或底部“资源”；小程序“小组 → 设备与预约”。' },
                { title: '选择项目', text: '进入对应竞赛或实验室项目，查看资源类型、分组和统计。' },
                { title: '查看资源', text: '空间看容量和室内设备，物品看库存、规格和照片。' },
                { title: '确认权限', text: '普通成员可预约和查看自己的记录；审批与全局记录需要对应权限。' },
              ],
            },
          ],
        },
        {
          id: 'book',
          title: '创建预约',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '拖选时段', text: '网页端周视图按 30 分钟吸附，可跨天拖选；小程序使用日期、资源和时段表单。' },
                { title: '选择对象', text: '选择空间、物品或组队预约；物品注意数量和库存。' },
                { title: '填写用途', text: '写清活动、联系人、参与人数和特殊需求。' },
                { title: '处理冲突', text: '系统实时检查重叠、容量和库存。红色冲突时修改时间或数量。' },
                { title: '提交审批', text: '先到先得资源会直接确认；需审批资源进入待审批状态。' },
              ],
            },
            { type: 'callout', tone: 'warn', title: '不要占用未确定时段', text: '批量占位会影响其他团队。课程或考试未确定时先确认，再提交预约。' },
          ],
        },
        {
          id: 'approve',
          title: '审批与取消',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '负责人审批', text: '打开预约详情查看用途、冲突和成员，选择通过或驳回并填写理由。' },
                { title: '状态颜色', text: '待审批、已确认、已驳回和已取消在周视图中使用不同样式。' },
                { title: '取消预约', text: '不能参加时尽早取消，释放资源和库存。' },
                { title: '通知', text: '审批结果会进入消息中心；小程序可开启订阅消息。' },
              ],
            },
          ],
        },
        {
          id: 'borrow',
          title: '借用登记与归还',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '现场拍照', text: '进入项目的借用登记页，拍摄物品或填写名称、学号和用途。' },
                { title: '生成登记', text: '系统生成一条零时长借用记录，便于管理员查看。' },
                { title: '借用中', text: '在“我的预约”查看本人借用记录和状态。' },
                { title: '归还确认', text: '归还是否需要管理员确认以页面流程为准；完成后保留记录用于审计。' },
              ],
            },
            {
              type: 'table',
              headers: ['角色', '可见范围', '关键操作'],
              rows: [
                ['普通成员', '自己的预约和借用记录', '预约、取消、借用登记'],
                ['项目负责人', '本项目预约、审批和资源台账', '审批、资源管理、导入资源'],
                ['全局管理员', '跨项目借用记录', '查看原图、导出、审计'],
              ],
            },
          ],
        },
      ],
      tips: [
        '预约前先看周视图中的资源热度，避开已经接近满额的时段。',
        '借用设备前拍照留档，归还时按同一角度复核。',
      ],
      faqs: [
        { q: '为什么提交预约时提示时间早于当前？', a: '预约不能使用已经过去的时段。选择下一个可用时段，或切换到手动表单重新选日期。' },
        { q: '小程序没有周视图怎么办？', a: '小程序使用按日期的资源列表和表单选时段，功能口径与网页端一致；复杂拖选建议网页端操作。' },
        { q: '归还记录在哪里看？', a: '在“我的预约”查看本人记录；具备全局权限的管理员可在借用记录页跨项目查询。' },
      ],
      related: ['expense', 'purchase', 'team-communication'],
    },
    {
      id: 'study-tools',
      category: 'other',
      title: '学习工具、浮标与通知',
      summary: '使用番茄钟、倒数日、今日待办、学习统计、学习笔记、AI 对话和消息中心。',
      intro: '学习浮标是可拖动的快捷入口，适合在竞赛浏览、日程和小组页面随时使用。工具状态保存在本机，刷新或切页后保留。',
      tags: ['学习浮标', '番茄钟', '倒数日', '待办', '学习统计', '通知', 'AI 对话'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['web', 'mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: false,
      image: 'feature-tools.png',
      sections: [
        {
          id: 'dock',
          title: '浮标操作',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '拖动', text: '按住浮标拖动到屏幕任意位置；位置会记住，切页后保持。' },
                { title: '展开', text: '轻点打开快捷菜单；番茄钟运行时浮标显示剩余时间。' },
                { title: '工具库', text: '网页端从“工具”进入分类工具库；小程序直接展开四个快捷工具。' },
                { title: '关闭', text: '再次点击浮标或关闭面板；网页端可按 Esc 逐层关闭。' },
              ],
            },
          ],
        },
        {
          id: 'tools',
          title: '工具说明',
          blocks: [
            {
              type: 'table',
              headers: ['工具', '用途', '保存方式'],
              rows: [
                ['番茄钟', '25/45/60 分钟专注与休息，记录今日完成数', '本机状态，后台切回会按时间校准'],
                ['倒数日', '跟踪比赛、考试和提交日期', '本机保存'],
                ['今日待办', '记录当天小任务并勾选完成', '本机保存'],
                ['学习统计', '查看今日/本周专注分钟、连续天数和柱状图', '本机保存'],
                ['学习笔记', '快速打开当天笔记', '账号数据'],
                ['消息中心', '通知、公告和审批结果', '账号数据'],
              ],
            },
          ],
        },
        {
          id: 'notifications',
          category: 'account',
          title: '消息与公告',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '站内通知', text: '审批、加入小组、预约、打卡和任务等事件会进入消息中心。' },
                { title: '公告', text: '顶部公告展示最新重要信息；已读公告归档在消息中心。' },
                { title: '微信订阅消息', text: '小程序在“我的 → 消息通知”或业务页按提示开启；一次授权通常只发送一次。' },
                { title: '未读角标', text: '浮标和消息入口显示未读数，打开对应消息后清除。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '专注时给番茄钟写清具体任务名，回顾统计更有意义。',
        '微信订阅消息被拒绝后可在微信设置中重新允许，再回到业务页授权。',
      ],
      faqs: [
        { q: '换手机后学习工具数据还在吗？', a: '番茄钟、倒数日和待办保存在本机，换机不会自动同步；账号日程和小组数据会同步。' },
        { q: '为什么通知没有弹出？', a: '检查微信订阅授权、系统通知权限和消息中心是否有未读记录。审批类通知可能在站内已更新但未触发微信推送。' },
      ],
      related: ['account-notifications', 'study-plan', 'troubleshooting'],
    },
    {
      id: 'account-notifications',
      category: 'other',
      title: '通知、公告与微信订阅消息',
      summary: '管理站内消息、公告归档、审批提醒和小程序订阅授权，避免遗漏关键节点。',
      intro: '通知分为站内消息和微信订阅消息。站内消息是完整记录，微信订阅消息是提醒渠道，两者不能互相替代。',
      tags: ['消息中心', '公告', '订阅消息', '审批提醒', '未读', '微信授权'],
      audiences: ['student', 'leader', 'member', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 4,
      updated: '2026-11-30',
      featured: false,
      sections: [
        {
          id: 'inbox',
          title: '站内消息',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '消息中心', text: '汇总审批、组队、预约、打卡、点赞评论和系统通知。' },
                { title: '深链跳转', text: '点击消息可打开对应业务详情；目标被删除时会显示失效提示。' },
                { title: '公告', text: '公告与个人消息分开展示，已读后仍可回看。' },
                { title: '未读同步', text: '网页端和小程序共用账号，打开消息后未读状态同步。' },
              ],
            },
          ],
        },
        {
          id: 'subscribe',
          title: '开启微信订阅消息',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '进入小程序', text: '打开“我的 → 消息通知”。' },
                { title: '授权模板', text: '按提示允许预约、打卡和小组三类消息。' },
                { title: '在业务页补充授权', text: '部分业务提交后会再次请求对应模板，按需允许。' },
                { title: '检查状态', text: '授权额度用尽后需要再次点击授权；长期收不到请检查系统通知权限。' },
              ],
            },
            { type: 'callout', tone: 'info', title: '微信规则', text: '订阅消息必须由用户主动授权，一次授权通常对应一次下发。平台不会也不能绕过微信授权静默推送。' },
          ],
        },
      ],
      tips: [
        '重要审批不要只等推送，定期查看消息中心。',
        '关闭公告横幅后，公告仍会归档在消息中心，可随时回看。',
      ],
      faqs: [
        { q: '为什么网页端没有微信推送？', a: '微信订阅消息只在小程序内授权和接收。网页端保留站内通知和公告。' },
        { q: '公告关了在哪里找？', a: '进入消息中心的公告标签页，已读公告会保留在列表中。' },
      ],
      related: ['study-tools', 'team-communication', 'account-profile'],
    },
    {
      id: 'admin-console',
      category: 'management',
      title: '管理员后台与审核流程',
      summary: '按权限管理竞赛、用户、内容、资源、公告、荣誉、反馈、日志和实验室记录。',
      intro: '管理员后台采用分组权限。超级管理员可分配权限，受限管理员只看到自己负责的模块和操作。',
      tags: ['管理员', '审核', 'RBAC', '权限', '用户管理', '内容管理', '日志', '实验室'],
      audiences: ['admin'],
      platforms: ['web'],
      readMinutes: 7,
      updated: '2026-11-30',
      featured: false,
      sections: [
        {
          id: 'access',
          title: '进入与权限',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '后台入口', text: '网页端“管理后台”。仅管理员可见；小程序不提供完整管理后台。' },
                { title: '超级管理员', text: '拥有全部模块权限，可任命和调整其他管理员。' },
                { title: '受限管理员', text: '按父权限或子权限访问指定模块，看不到未授权数据。' },
                { title: '权限变更', text: '调整后重新登录或刷新账号信息，确保前端入口和服务端权限一致。' },
              ],
            },
          ],
        },
        {
          id: 'modules',
          title: '主要审核模块',
          blocks: [
            {
              type: 'table',
              headers: ['模块', '用途', '风险点'],
              rows: [
                ['竞赛审核', '审核 AI 收录和用户提交的竞赛资料', '来源链接、时间、赛制必须可核验'],
                ['用户管理', '查看、封禁、禁言和发送提醒', '操作需留审计记录，避免误伤'],
                ['内容管理', '管理帖子和评论', '区分公开、私密和幽灵内容权限'],
                ['资源管理', '查看资源、越权下载和删除', '敏感文件必须二次确认'],
                ['公告/荣誉', '发布公告、维护荣誉墙', '图片和文案需符合公开展示规范'],
                ['反馈/日志', '处理用户反馈、查看操作和访问记录', '访问日志含敏感信息，按最小权限使用'],
                ['实验室记录', '跨项目查看借用与审计', '原始图片和学号只用于资产管理'],
              ],
            },
          ],
        },
        {
          id: 'audit',
          title: '审核建议',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '核对身份与来源', text: '先打开官方链接，确认发布主体和年份。' },
                { title: '检查字段一致性', text: '竞赛名称、时间、难度、赛项和资源不能相互矛盾。' },
                { title: '预览用户侧效果', text: '审核前查看普通用户将看到的标题、摘要和来源。' },
                { title: '记录处理结果', text: '驳回或删除时写清原因，便于后续申诉和复盘。' },
              ],
            },
          ],
        },
      ],
      tips: [
        '管理员操作影响真实用户，涉及删除、封禁和权限变更时先复核对象。',
        '不要共享管理员账号。需要多人协作时分别授予最小权限。',
      ],
      faqs: [
        { q: '为什么看不到某个后台标签？', a: '你的管理员权限不包含该模块。联系超级管理员按职责分配。' },
        { q: '小程序能审核吗？', a: '仅提供轻量审核入口；完整管理后台和复杂文件操作请在网页端完成。' },
      ],
      related: ['competition-ai', 'account-profile', 'troubleshooting'],
    },
    {
      id: 'mini-program',
      category: 'start',
      title: '微信小程序使用与网页端差异',
      summary: '了解小程序的登录、分享、订阅消息、文件打开和哪些复杂操作需要回网页端完成。',
      intro: '小程序适合随时查看、快速提交和接收提醒；复杂计划编辑、管理后台、Office 预览和批量导入仍建议使用网页端。',
      tags: ['微信小程序', '登录', '分享', '订阅消息', '文件', '网页端差异'],
      audiences: ['student', 'leader', 'member'],
      platforms: ['mp'],
      readMinutes: 5,
      updated: '2026-11-30',
      featured: true,
      image: 'app-home-mobile.png',
      sections: [
        {
          id: 'login',
          title: '登录与账号绑定',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '进入小程序', text: '打开“我的”，点击微信一键登录。' },
                { title: '新用户注册', text: '按步骤填写邮箱、昵称、密码、真实姓名、学号和手机号。' },
                { title: '已有账号绑定', text: '选择“已有账号”，用邮箱密码或验证码完成绑定。' },
                { title: '返回使用', text: '绑定后网页端和小程序同步同一账号数据。' },
              ],
            },
          ],
        },
        {
          id: 'share',
          title: '分享与邀请',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '分享好友', text: '竞赛详情、小组、帖子、用户主页和资源分享列表支持分享卡片。' },
                { title: '分享朋友圈', text: '支持朋友圈的页面会显示入口；需要较新的微信基础库。' },
                { title: '小组邀请', text: '分享小组链接会携带邀请码，登录后自动弹出加入确认。' },
                { title: '隐私', text: '私密帖会隐藏朋友圈分享，分享前确认内容可见范围。' },
              ],
            },
          ],
        },
        {
          id: 'limits',
          title: '两端功能对照',
          blocks: [
            {
              type: 'table',
              headers: ['场景', '小程序', '网页端'],
              rows: [
                ['浏览竞赛与日程', '完整支持', '完整支持'],
                ['创建/编辑小组', '支持主要流程', '完整支持'],
                ['复杂 Office 预览', '可能调用微信打开', '网页内预览，推荐'],
                ['文档批量导入', '支持常规文件', '表单和大文件处理更完整'],
                ['管理后台', '轻量审核入口', '完整后台'],
                ['订阅消息', '支持微信通知', '仅站内通知'],
                ['学习浮标', '番茄钟、倒数日、笔记、消息', '工具库更完整'],
              ],
            },
          ],
        },
      ],
      tips: [
        '收到小程序更新提示后重新打开，旧版本客户端不会自动出现新页面。',
        '分享小组前确认邀请码仍然有效，组长刷新邀请码后旧链接会失效。',
      ],
      faqs: [
        { q: '微信里搜不到小程序怎么办？', a: '确认小程序公开名称和当前发布版本；如果刚改名，微信搜索索引可能需要一段时间更新。' },
        { q: '小程序打不开 Office 文件怎么办？', a: '使用“在微信中打开”或“用其他应用打开”；仍失败时复制链接到网页端预览。' },
      ],
      related: ['quick-start', 'account-notifications', 'troubleshooting'],
    },
    {
      id: 'troubleshooting',
      category: 'other',
      title: '常见问题与故障排查',
      summary: '按现象快速定位登录、加载、AI、同步、权限、文件、定位和通知问题。',
      intro: '遇到问题时先确认版本、网络和登录账号，再按模块检查。涉及数据错误时保留页面截图、时间和操作路径。',
      tags: ['故障', '登录失效', '加载失败', '401', '403', 'AI 超时', '定位', '通知', '文件预览'],
      audiences: ['student', 'leader', 'member', 'admin'],
      platforms: ['web', 'mp'],
      readMinutes: 7,
      updated: '2026-11-30',
      featured: true,
      sections: [
        {
          id: 'login',
          title: '登录与权限',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '401 / 登录失效', text: '退出后重新登录。若仍失败，确认网页与小程序登录的是同一账号。' },
                { title: '403 / 没有权限', text: '检查小组角色、管理员权限或实名状态；权限变更后刷新页面。' },
                { title: '实名后仍被拦截', text: '返回账号页确认真实姓名已保存，再重新进入业务页。' },
                { title: '看不到功能入口', text: '先确认角色/权限，再检查当前端是否支持该功能；部分后台仅网页端提供。' },
              ],
            },
          ],
        },
        {
          id: 'loading',
          title: '页面加载与数据不同步',
          blocks: [
            {
              type: 'steps',
              items: [
                { title: '刷新', text: '网页端刷新页面，小程序下拉刷新或重新进入页面。' },
                { title: '检查网络', text: '切换 Wi-Fi/移动网络，避免代理或校园网拦截长连接。' },
                { title: '确认账号', text: '退出其他账号，确认当前账号确实是数据所属人。' },
                { title: '清除旧缓存', text: '小程序重新打开或删除后重进；网页端可强制刷新静态资源。' },
                { title: '仍失败时反馈', text: '记录时间、页面、账号、操作步骤和错误提示，附截图提交。' },
              ],
            },
          ],
        },
        {
          id: 'ai-files',
          title: 'AI、文件与定位',
          blocks: [
            {
              type: 'table',
              headers: ['现象', '常见原因', '处理'],
              rows: [
                ['AI 回复超时', '模型队列或网络慢', '稍后重试，不要连续点击多次'],
                ['计划生成不完整', '输入条件不足或返回异常', '补充目标、周期和基础后重试'],
                ['文档无法解析', '扫描 PDF、纯图片或复杂表格', '使用可复制文本或简化表格'],
                ['文件预览空白', '格式/大小不支持或权限不足', '下载后打开，或改用网页端'],
                ['定位失败', '系统/微信定位权限关闭', '开启权限并在开阔处重试'],
                ['通知未收到', '订阅次数已用尽或通知关闭', '重新授权并查看站内消息'],
              ],
            },
          ],
        },
        {
          id: 'report',
          title: '提交高质量反馈',
          blocks: [
            {
              type: 'bullets',
              items: [
                { title: '写清位置', text: '模块名、页面标题、具体按钮或字段。' },
                { title: '复现步骤', text: '从进入页面到出现问题的完整操作顺序。' },
                { title: '预期与实际', text: '你原本认为会发生什么，实际发生了什么。' },
                { title: '补充证据', text: '截图、文件类型、错误提示和发生时间。' },
                { title: '不要发敏感信息', text: '反馈中不要包含密码、验证码、完整身份证号或未脱敏票据。' },
              ],
            },
            { type: 'callout', tone: 'tip', title: '反馈入口', text: '网页端可在“我的 → 意见反馈”或本说明书底部提交；小程序可在“我的 → 意见反馈”提交。' },
          ],
        },
      ],
      tips: [
        '先用同一账号在网页端复查，有助于判断是账号数据问题还是当前端显示问题。',
        '重大截止日前不要只依赖 AI 和提醒，预留人工检查时间。',
      ],
      faqs: [
        { q: '说明书内容与页面不一致怎么办？', a: '以当前页面实际行为为准，并通过本页“纠错与建议”提交说明，注明页面和差异。' },
        { q: '数据丢失能恢复吗？', a: '是否可恢复取决于数据表和备份。尽快提交账号、模块、时间和记录标题，不要继续反复删除或覆盖。' },
      ],
      related: ['account-profile', 'account-notifications', 'mini-program'],
    },
  ],
  quickPaths: [
    { audience: 'student', title: '我第一次参赛', description: '选择比赛、生成计划、加入小组。', articles: ['competition-timeline', 'schedule-ai', 'team-create'] },
    { audience: 'leader', title: '我来负责一个项目', description: '确认权限、建立协作、处理审批和风险。', articles: ['leader-role-map', 'leader-daily-workflow', 'leader-approvals', 'team-plan'] },
    { audience: 'member', title: '我加入小组后', description: '查看任务、写汇报、上传资料、完成考勤。', articles: ['team-roles', 'team-progress', 'team-files', 'team-communication'] },
    { audience: 'admin', title: '我负责后台管理', description: '确认分权、审核竞赛、处置内容并留下审计记录。', articles: ['admin-console', 'admin-permissions', 'admin-review-audit'] },
  ],
  releaseNotes: [
    { date: '2026-11-30', title: '负责人与管理员专章', items: ['新增负责人角色地图、日常带队和审批边界说明', '新增管理员分权、审核处置和审计闭环说明', '后台说明独立归入“负责人与管理”分类'] },
    { date: '2026-11-30', title: '说明书覆盖网页端与小程序全量模块', items: ['新增全文搜索、角色与平台筛选、收藏、最近阅读和阅读进度', '新增打印全书、导出 Markdown 与问题反馈', '补齐报销、采购、预约、考勤、通知和常见故障说明'] },
    { date: '2026-11-18', title: '小程序订阅消息与分享能力', items: ['新增预约、打卡、小组订阅消息说明', '补充分享好友、朋友圈和邀请码加入流程'] },
    { date: '2026-11-20', title: '学习工具库', items: ['新增网页端工具库与可拖动浮标说明', '同一说明覆盖小程序番茄钟、倒数日和待办'] },
  ],
};

export default manualContent;
