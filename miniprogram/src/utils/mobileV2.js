const PROFILE_KEY = 'ec_mobile_v2_profile_v1';

export const INTEREST_OPTIONS = [
  { key: '电子', label: '电子' },
  { key: '机器人', label: '机器人' },
  { key: '软件', label: '软件' },
  { key: '机械', label: '机械' },
  { key: '数模', label: '数模' },
  { key: '设计', label: '设计' },
];

export const GRADE_OPTIONS = ['大一', '大二', '大三', '大四', '研究生'];

const TYPE_INTERESTS = {
  电子机器人: ['电子', '机器人'],
  集成电路: ['电子', '软件'],
  机械: ['机械'],
  数学基础: ['数模'],
  设计艺术: ['设计'],
  经管商科: ['软件'],
  医学技能: ['数模'],
};

const TYPE_BASE_SCORE = {
  电子机器人: 72,
  集成电路: 70,
  机械: 65,
  数学基础: 64,
  设计艺术: 58,
  医学技能: 52,
  经管商科: 44,
};

export function defaultProfile() {
  return {
    major: '',
    grade: '',
    interests: [],
    weeklyHours: 6,
    skillLevel: 'zero',
  };
}

export function loadProfile() {
  try {
    const saved = uni.getStorageSync(PROFILE_KEY);
    if (!saved || typeof saved !== 'object') return defaultProfile();
    return {
      ...defaultProfile(),
      ...saved,
      interests: Array.isArray(saved.interests) ? saved.interests : [],
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(patch) {
  const next = {
    ...loadProfile(),
    ...(patch || {}),
  };
  uni.setStorageSync(PROFILE_KEY, next);
  return next;
}

export function isProfileReady(profile) {
  return Boolean(profile?.major && profile?.grade);
}

function normalizeText(value) {
  return String(value || '').trim().toLowerCase();
}

function competitionText(comp) {
  return normalizeText(
    [
      comp?.name,
      comp?.short_name,
      comp?.type,
      comp?.intro,
      comp?.suitable_major,
      comp?.team,
    ].join(' ')
  );
}

function interestLabelsForCompetition(comp) {
  const type = comp?.type || '';
  if (TYPE_INTERESTS[type]) return TYPE_INTERESTS[type];
  return INTEREST_OPTIONS.map((item) => item.key).filter((key) => {
    return competitionText(comp).includes(key.toLowerCase());
  });
}

export function dateOnly(value) {
  if (!value) return null;
  const text = String(value).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(`${text}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toDateInput(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

export function addDays(date, days) {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

export function formatDateRange(start, end) {
  const format = (date) =>
    `${date.getMonth() + 1}月${date.getDate()}日`;
  return `${format(start)} - ${format(end)}`;
}

export function daysUntil(value, now = new Date()) {
  const target = dateOnly(value);
  if (!target) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

export function fitCompetition(comp, profile = defaultProfile()) {
  let score = TYPE_BASE_SCORE[comp?.type] || 46;
  const reasons = [];
  const text = competitionText(comp);
  const major = normalizeText(profile.major);
  const suitableMajor = normalizeText(comp?.suitable_major);
  const matchedInterests = interestLabelsForCompetition(comp).filter((interest) =>
    (profile.interests || []).includes(interest)
  );

  if (major && suitableMajor) {
    if (suitableMajor.includes(major) || major.includes(suitableMajor)) {
      score += 18;
      reasons.push(`${profile.major}方向匹配`);
    } else if (text.includes(major)) {
      score += 9;
      reasons.push('专业相关');
    }
  }

  if (matchedInterests.length) {
    score += Math.min(16, 8 + matchedInterests.length * 2);
    reasons.push(`${matchedInterests.slice(0, 2).join('/')}方向相关`);
  } else if ((profile.interests || []).length) {
    score -= 4;
  }

  const deadlineDays = daysUntil(comp?.registration_deadline);
  if (deadlineDays !== null) {
    if (deadlineDays >= 30) {
      score += 5;
      reasons.push('准备时间较充足');
    } else if (deadlineDays >= 0) {
      score += 2;
      reasons.push(`距报名截止 ${deadlineDays} 天`);
    } else {
      score -= 18;
    }
  } else if (comp?.date_status === 'month_only') {
    score += 1;
  }

  const difficulty = Number(comp?.difficulty) || 0;
  if (difficulty > 0 && difficulty <= 3) {
    score += 4;
    reasons.push('难度相对适中');
  } else if (difficulty >= 5 && profile.grade === '大一') {
    score -= 6;
  }

  if (comp?.source_type === 'official') score += 2;
  if (!reasons.length) {
    reasons.push(comp?.type ? `${comp.type}赛道` : '覆盖多个工科方向');
  }

  return {
    score: Math.max(42, Math.min(96, Math.round(score))),
    reasons: [...new Set(reasons)].slice(0, 3),
    matchedInterests,
    deadlineDays,
  };
}

export function estimatePlanWeeks(comp, profile = defaultProfile(), startDate = new Date()) {
  const start = dateOnly(toDateInput(startDate)) || new Date();
  const target =
    dateOnly(comp?.competition_start_date) ||
    dateOnly(comp?.registration_deadline);
  let weeks = target
    ? Math.ceil((target.getTime() - start.getTime()) / (7 * 86400000))
    : 8;

  if (profile.skillLevel === 'zero') weeks += 2;
  if (profile.skillLevel === 'project') weeks -= 1;
  return Math.max(4, Math.min(16, weeks));
}

function uniqueTasks(tasks, limit) {
  return [...new Set(tasks.map((task) => String(task || '').trim()).filter(Boolean))]
    .slice(0, limit)
    .map((text) => ({ text, done: false }));
}

function fallbackPhases(comp) {
  if (Array.isArray(comp?.process) && comp.process.length) return comp.process;
  return [
    {
      phase_name: '规则与基础准备',
      phase_desc: '了解赛制、评分标准和参赛要求',
      check_standard: '能独立说明比赛流程与评分重点',
      tech_stack: [],
    },
    {
      phase_name: '核心技能训练',
      phase_desc: '围绕竞赛主要技术方向完成基础练习',
      check_standard: '完成一个可运行或可展示的基础成果',
      tech_stack: [],
    },
    {
      phase_name: '实战与模拟',
      phase_desc: '按比赛要求完成一次限时模拟',
      check_standard: '完成一次完整模拟并整理问题清单',
      tech_stack: [],
    },
  ];
}

function splitWeeks(totalWeeks, phaseCount) {
  const base = Math.floor(totalWeeks / phaseCount);
  const remainder = totalWeeks % phaseCount;
  return Array.from({ length: phaseCount }, (_, index) =>
    Math.max(1, base + (index < remainder ? 1 : 0))
  );
}

export function buildRulePlan(comp, options = {}) {
  if (!comp?.id) throw new Error('缺少竞赛信息');
  const profile = {
    ...defaultProfile(),
    ...(options.profile || {}),
    weeklyHours: Number(options.weeklyHours || options.profile?.weeklyHours || 6),
    skillLevel: options.skillLevel || options.profile?.skillLevel || 'zero',
  };
  const start = dateOnly(options.startDate || toDateInput(new Date())) || new Date();
  const totalWeeks = estimatePlanWeeks(comp, profile, start);
  const sourcePhases = fallbackPhases(comp).slice(0, 6);
  const weekChunks = splitWeeks(totalWeeks, sourcePhases.length);
  const taskLimit = profile.skillLevel === 'project' ? 4 : 5;
  let cursor = 0;

  const phases = sourcePhases.map((source, index) => {
    const phaseStart = addDays(start, cursor * 7);
    cursor += weekChunks[index];
    const phaseEnd = addDays(start, Math.max(1, cursor * 7 - 1));
    const techNodes = (source.tech_stack || [])
      .filter((node) => node.level === 1 || node.parent_id === 0)
      .slice(0, 2);
    const tasks = [
      `熟悉「${source.phase_name}」赛制与评分标准`,
      ...techNodes.map(
        (node) => `学习「${node.node_name}」并完成一次基础练习`
      ),
      source.phase_desc ? `整理「${source.phase_name}」核心知识点` : '',
      `完成「${source.phase_name}」阶段自测`,
      source.check_standard
        ? `完成阶段验收：${source.check_standard}`
        : '记录本阶段问题并完成复盘',
    ];

    return {
      phase: source.phase_name,
      date: formatDateRange(phaseStart, phaseEnd),
      tasks: uniqueTasks(tasks, taskLimit),
      check_standard: source.check_standard || '完成本阶段任务并进行一次自测复盘',
      week_hours: profile.weeklyHours,
    };
  });

  return {
    title: `${comp.short_name || comp.name}备赛计划`,
    comp_id: Number(comp.id),
    phases,
    meta: {
      totalWeeks,
      weeklyHours: profile.weeklyHours,
      skillLevel: profile.skillLevel,
      generatedBy: 'rule-v1',
    },
  };
}

export function flattenPlanTasks(plan) {
  const rows = [];
  (plan?.phases || []).forEach((phase, phaseIndex) => {
    (phase.tasks || []).forEach((task, taskIndex) => {
      rows.push({
        ...task,
        phaseIndex,
        taskIndex,
        phaseName: phase.phase,
        phaseDate: phase.date,
        checkStandard: phase.check_standard,
      });
    });
  });
  return rows;
}

export function activePlanPhase(plan) {
  const phases = plan?.phases || [];
  return phases.find((phase) => (phase.tasks || []).some((task) => !task.done)) || phases[0] || null;
}

export function planStats(plan) {
  const tasks = flattenPlanTasks(plan);
  const done = tasks.filter((task) => task.done).length;
  return {
    total: tasks.length,
    done,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
  };
}
