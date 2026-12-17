// 后端 API 封装（开发环境经 Vite 代理到 :3000）
import { openGate } from './realNameGate.js';

const BASE = '/api';

async function req(path, opts = {}, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const token = localStorage.getItem('ec_token');
  try {
    const res = await fetch(BASE + path, {
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: ctrl.signal,
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // hint 一并带出（如 PDF 字体未嵌入时的可操作指引），需要处读 err.hint 弹窗展示
      const err = new Error(data.error || `请求失败（${res.status}）`);
      err.hint = data.hint || '';
      err.status = res.status;
      err.data = data; // 预约冲突明细等结构化字段（data.conflicts）
      // 三模块实名硬门禁：任何请求收到 need_real_name 都弹全局不可关弹窗（通知深链等兜底入口）
      if (res.status === 403 && data.code === 'need_real_name') openGate();
      throw err;
    }
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`请求超时（${timeoutMs / 1000}s），请重试`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function qs(params = {}) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, v);
  const str = s.toString();
  return str ? `?${str}` : '';
}

const AI_TIMEOUT = 90000; // AI 生成/提炼可能较慢
const VISION_TIMEOUT = 120000; // 票据图片识别：视觉模型推理较慢（服务端请求余量 90s）

// 报销整理请求头：登录态带 Authorization；已认领（传 code）追加 X-Claim-Token
// ⚠️ claim token 只进请求头、绝不进 URL/query（后端 access_log 记录 originalUrl）
const expenseAuth = (code = null) => {
  const h = {};
  const t = localStorage.getItem('ec_token');
  if (t) h.Authorization = `Bearer ${t}`;
  const ct = code ? localStorage.getItem(`expense_claim_${code}`) : null;
  if (ct) h['X-Claim-Token'] = ct;
  return h;
};
const expenseJsonHeaders = (code = null) => ({ 'Content-Type': 'application/json', ...expenseAuth(code) });

export const api = {
  // 竞赛
  competitions: (params) => req(`/competition${qs(params)}`),
  competition: (id) => req(`/competition/${id}`),
  search: (q) => req(`/competition/search?q=${encodeURIComponent(q)}`),
  pending: () => req('/competition/pending'),
  addCompetition: (card) => req('/competition', { method: 'POST', body: JSON.stringify(card) }),
  updateCompetition: (id, card) => req(`/competition/${id}`, { method: 'PUT', body: JSON.stringify(card) }),
  addCompetitionProcess: (id, card) => req(`/competition/${id}/process`, { method: 'POST', body: JSON.stringify(card) }),
  deleteCompetitionProcess: (pid) => req(`/competition/process/${pid}`, { method: 'DELETE' }),
  addTechNode: (id, card) => req(`/competition/${id}/tech-node`, { method: 'POST', body: JSON.stringify(card) }),
  updateTechNode: (nodeId, card) => req(`/competition/tech-node/${nodeId}`, { method: 'PUT', body: JSON.stringify(card) }),
  deleteTechNode: (nodeId) => req(`/competition/tech-node/${nodeId}`, { method: 'DELETE' }),
  addCompetitionResource: (id, card) => req(`/competition/${id}/resource`, { method: 'POST', body: JSON.stringify(card) }),
  updateCompetitionResource: (rid, card) => req(`/competition/resource/${rid}`, { method: 'PUT', body: JSON.stringify(card) }),
  deleteCompetitionResource: (rid) => req(`/competition/resource/${rid}`, { method: 'DELETE' }),
  verifyCompetition: (id) => req(`/competition/${id}/verify`, { method: 'POST' }),
  deleteCompetition: (id) => req(`/competition/${id}`, { method: 'DELETE' }),
  // AI
  chat: (question, compId) =>
    req('/ai/chat', { method: 'POST', body: JSON.stringify({ question, comp_id: compId || undefined }) }, AI_TIMEOUT),
  extract: (material) => req('/ai/extract', { method: 'POST', body: JSON.stringify({ material }) }, AI_TIMEOUT),
  // 日程
  scheduleAdd: (compId) => req('/schedule/add', { method: 'POST', body: JSON.stringify({ comp_id: compId }) }, AI_TIMEOUT),
  scheduleManual: (card) => req('/schedule/manual', { method: 'POST', body: JSON.stringify(card) }),
  scheduleList: (userId = 'local') => req(`/schedule/list?user_id=${encodeURIComponent(userId)}`),
  scheduleEdit: (id, planJson) =>
    req(`/schedule/${id}/edit`, { method: 'POST', body: JSON.stringify({ plan_json: planJson }) }),
  scheduleDelete: (id) => req(`/schedule/${id}`, { method: 'DELETE' }),
  scheduleOptimize: (id) => req(`/schedule/${id}/optimize`, { method: 'POST' }, AI_TIMEOUT),
  scheduleExportUrl: (id, format = 'md') => `/api/schedule/${id}/export?format=${format}`,
  // 月历聚合：当月完成事项（竞赛/学习/小组，按完成日期 done_at）+ 当月笔记
  calendarMonth: (month) => req(`/schedule/calendar?month=${month}`),
  // 学习日程（AI 学习规划，与竞赛无关）
  studyPlan: (input) => req('/study/plan', { method: 'POST', body: JSON.stringify(input) }, AI_TIMEOUT),
  studyManual: (card) => req('/study/manual', { method: 'POST', body: JSON.stringify(card) }),
  studyList: () => req('/study/list'),
  studyDetail: (id) => req(`/study/${id}`),
  studyUpdate: (id, planJson) => req(`/study/${id}`, { method: 'POST', body: JSON.stringify({ plan_json: planJson }) }),
  studyDelete: (id) => req(`/study/${id}`, { method: 'DELETE' }),
  // 对话式 AI 计划：统一「先对话、后成稿」（team-create/team-generate/team-edit/schedule/schedule-edit/study/study-edit）
  planChat: (cfg, messages) => req('/plan-chat', { method: 'POST', body: JSON.stringify({ ...cfg, messages }) }, AI_TIMEOUT),
  // 日程笔记（每日学习笔记 + 学习状态）
  notesMonth: (month) => req(`/notes?month=${month}`),
  noteByDate: (date) => req(`/notes/${date}`),
  noteSave: (card) => req('/notes', { method: 'POST', body: JSON.stringify(card) }),
  noteDelete: (id) => req(`/notes/${id}`, { method: 'DELETE' }),
  // 认证
  register: (card) => req('/auth/register', { method: 'POST', body: JSON.stringify(card) }),
  login: (card) => req('/auth/login', { method: 'POST', body: JSON.stringify(card) }),
  sendCode: (email, purpose = 'login') => req('/auth/send-code', { method: 'POST', body: JSON.stringify({ email, purpose }) }),
  emailLogin: (email, code) => req('/auth/email-login', { method: 'POST', body: JSON.stringify({ email, code }) }),
  me: () => req('/auth/me'),
  updateProfile: (card) => req('/auth/profile', { method: 'PUT', body: JSON.stringify(card) }),
  // 个性化主题：配色预设/自定义色/壁纸（与后端 routes/auth.js 主题路由对应）
  themePresets: () => req('/auth/theme/presets'),
  themeSave: (card) => req('/auth/theme', { method: 'PUT', body: JSON.stringify(card) }),
  wallpaperRemove: () => req('/auth/wallpaper', { method: 'DELETE' }),
  // 壁纸 multipart：不能手设 Content-Type（浏览器补 boundary），认领头显式带（同 adminHonorImageSet）
  wallpaperUpload: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req('/auth/wallpaper', { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 60000);
  },  bindEmail: (card) => req('/auth/email', { method: 'PUT', body: JSON.stringify(card) }),
  // 账号安全：改密（验证码 code 或旧密码二选一）/ 忘记密码（公开）/ 手机号绑定解绑
  changePassword: (card) => req('/auth/change-password', { method: 'POST', body: JSON.stringify(card) }),
  resetPassword: (card) => req('/auth/reset-password', { method: 'POST', body: JSON.stringify(card) }),
  setPhone: (phone) => req('/auth/phone', { method: 'PUT', body: JSON.stringify({ phone }) }),
  // 实名认证（设置/修改真实姓名，无审核；成功返回最新 user）
  setRealName: (real_name) => req('/auth/real-name', { method: 'PUT', body: JSON.stringify({ real_name }) }),
  setStudentNo: (student_no) => req('/auth/student-no', { method: 'PUT', body: JSON.stringify({ student_no }) }),
  feedback: (card) => req('/feedback', { method: 'POST', body: JSON.stringify(card) }),
  // 公开主页（只读）：基本资料 + 竞赛计划 + 学习日程 + 参加的小组
  userPublic: (id) => req(`/users/${id}/public`),
  // 用户主页评论（profile_comment 表，独立于小组/帖子评论）
  profileComments: (id) => req(`/users/${id}/comments`),
  profileCommentCreate: (id, content) => req(`/users/${id}/comments`, { method: 'POST', body: JSON.stringify({ content }) }),
  profileCommentDelete: (id, cid) => req(`/users/${id}/comments/${cid}`, { method: 'DELETE' }),
  // 项目小组
  teamCreate: (card) => req('/team', { method: 'POST', body: JSON.stringify(card) }),
  teamJoin: (inviteCode) => req('/team/join', { method: 'POST', body: JSON.stringify({ invite_code: inviteCode }) }),
  // 邀请链接落地预览（组名/人数/是否已在组）；code 会被后端归一为大写
  teamPeek: (inviteCode) => req(`/team/peek?code=${encodeURIComponent(inviteCode)}`),
  teamDetail: (id) => req(`/team/${id}`),
  teamUpdate: (id, card) => req(`/team/${id}`, { method: 'PUT', body: JSON.stringify(card) }),
  teamInvite: (id) => req(`/team/${id}/invite`),
  // 组长拉人：全站搜人（带 team_id 时后端排除已在组成员），直接加入
  teamUserSearch: (q, teamId) => req(`/team/users/search?q=${encodeURIComponent(q)}&team_id=${teamId}`),
  teamMemberAdd: (id, userIds) => req(`/team/${id}/member/add`, { method: 'POST', body: JSON.stringify({ user_ids: userIds }) }),
  teamRoleSave: (id, card) => req(`/team/${id}/role`, { method: 'POST', body: JSON.stringify(card) }),
  teamRoleDelete: (id, rid) => req(`/team/${id}/role/${rid}`, { method: 'DELETE' }),
  teamMemberRole: (id, card) => req(`/team/${id}/member`, { method: 'POST', body: JSON.stringify(card) }),
  teamSelfRole: (id, card) => req(`/team/${id}/member/self-role`, { method: 'POST', body: JSON.stringify(card) }),
  teamMemberRemove: (id, uid) => req(`/team/${id}/member/${uid}`, { method: 'DELETE' }),
  teamTransfer: (id, userId) => req(`/team/${id}/transfer`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
  teamDelete: (id) => req(`/team/${id}`, { method: 'DELETE' }),
  // 进度对齐
  teamTaskCreate: (id, card) => req(`/team/${id}/task`, { method: 'POST', body: JSON.stringify(card) }),
  teamTaskUpdate: (id, tid, card) => req(`/team/${id}/task/${tid}`, { method: 'PUT', body: JSON.stringify(card) }),
  teamTaskDelete: (id, tid) => req(`/team/${id}/task/${tid}`, { method: 'DELETE' }),
  teamPlans: (id) => req(`/team/${id}/plans`),
  // 小组 AI 备赛计划（部门拆分 / 任务分配 / 组长修改 / 全员跟进）
  teamPlanList: (id) => req(`/team/${id}/plan`),
  teamPlanGenerate: (id, compId) => req(`/team/${id}/plan/generate`, { method: 'POST', body: JSON.stringify({ comp_id: compId }) }, AI_TIMEOUT),
  teamPlanSave: (id, card) => req(`/team/${id}/plan`, { method: 'POST', body: JSON.stringify(card) }),
  teamPlanDelete: (id, pid) => req(`/team/${id}/plan/${pid}`, { method: 'DELETE' }),
  // body: { done } 勾选 / { stars } 评星 / { links } 暂存链接（只传一项，后端按 undefined 守卫区分）
  teamPlanTaskToggle: (id, pid, phaseIdx, taskIdx, body) =>
    req(`/team/${id}/plan/${pid}/task`, { method: 'POST', body: JSON.stringify({ phase_idx: phaseIdx, task_idx: taskIdx, ...body }) }),
  teamPlanTaskSplit: (id, pid, phaseIdx, taskIdx, subtasks) =>
    req(`/team/${id}/plan/${pid}/task/split`, { method: 'POST', body: JSON.stringify({ phase_idx: phaseIdx, task_idx: taskIdx, subtasks }) }),
  // 多次任务：body { mode, target } 设定 / { complete: true } 完成一次 / { undo: index } 撤销记录
  teamPlanTaskComplete: (id, pid, phaseIdx, taskIdx, body) =>
    req(`/team/${id}/plan/${pid}/task/complete`, { method: 'POST', body: JSON.stringify({ phase_idx: phaseIdx, task_idx: taskIdx, ...body }) }),
  // 我的小组任务（个人日程页聚合：所有小组中「我的部门 + 通用」任务，服务端已过滤并带原始下标）
  teamMyTasks: () => req('/team/my-tasks'),
  // 任务 AI 拆解：subtasks（拆分子任务）+ keywords → resources（平台搜索链接，无幻觉）
  taskAssist: (taskText) => req('/ai/task-assist', { method: 'POST', body: JSON.stringify({ task_text: taskText }) }, AI_TIMEOUT),
  // AI 智能分组：按成员信息+部门+竞赛建议分组（仅建议，应用复用 teamMemberRole）
  teamAiGrouping: (id) => req(`/team/${id}/ai-grouping`, { method: 'POST' }),
  teamLog: (id, card) => req(`/team/${id}/log`, { method: 'POST', body: JSON.stringify(card) }),
  teamLogs: (id, p) => req(`/team/${id}/logs${qs(p)}`),
  teamLogUpdate: (id, lid, card) => req(`/team/${id}/log/${lid}`, { method: 'PUT', body: JSON.stringify(card) }),
  teamLogDelete: (id, lid) => req(`/team/${id}/log/${lid}`, { method: 'DELETE' }),
  // 周期打卡 / 定时汇报
  teamCheckinSchedules: (id, p) => req(`/team/${id}/checkin/schedules${qs(p)}`),
  teamCheckinScheduleCreate: (id, b) => req(`/team/${id}/checkin/schedules`, { method: 'POST', body: JSON.stringify(b) }),
  teamCheckinScheduleUpdate: (id, sid, b) => req(`/team/${id}/checkin/schedules/${sid}`, { method: 'PUT', body: JSON.stringify(b) }),
  teamCheckinScheduleDelete: (id, sid) => req(`/team/${id}/checkin/schedules/${sid}`, { method: 'DELETE' }),
  teamCheckinMine: (id) => req(`/team/${id}/checkin/my`),
  teamCheckinSubmit: (id, b) => req(`/team/${id}/checkin/submit`, { method: 'POST', body: JSON.stringify(b) }),
  teamCheckinBoard: (id, sid, roleId) =>
    req(`/team/${id}/checkin/schedules/${sid}/board${roleId || roleId === 0 ? `?role_id=${roleId}` : ''}`),
  // 看板成员详情：按 log id 批量取完整汇报（正文/附件/评论）
  teamCheckinLogsByIds: async (id, ids) => {
    const rows = await req(`/team/${id}/checkin/logs/by-ids?ids=${(ids || []).join(',')}`);
    if (Array.isArray(rows)) return rows;
    if (Array.isArray(rows?.logs)) return rows.logs;
    if (Array.isArray(rows?.items)) return rows.items;
    return [];
  },
  // 看板导出 ZIP：按当前角色筛选同口径打包，token 只进请求头
  teamCheckinExportZip: async (id, sid, roleId) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/team/${id}/checkin/schedules/${sid}/export.zip${roleId || roleId === 0 ? `?role_id=${roleId}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `导出失败（${res.status}）`);
    }
    let name = `打卡汇报_${new Date().toISOString().slice(0, 10)}.zip`;
    const cd = res.headers.get('content-disposition') || '';
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    if (star) { try { name = decodeURIComponent(star[1]); } catch { /* 用默认名 */ } }
    return { blob: await res.blob(), name };
  },
  teamCheckinReview: (id, lid, b) => req(`/team/${id}/checkin/logs/${lid}/review`, { method: 'POST', body: JSON.stringify(b) }),
  teamCheckinLeaderboard: (id, range, sid) =>
    req(`/team/${id}/checkin/leaderboard?range=${range || 'month'}${sid ? `&schedule_id=${sid}` : ''}`),
  teamCheckinFeatured: (id, sid, meta) =>
    req(`/team/${id}/checkin/featured${qs({ schedule_id: sid || undefined, meta: meta ? 1 : undefined })}`),
  // 小组考勤：规则/打卡/签到码/请假/看板统计
  attendanceSettings: (id) => req(`/team/${id}/attendance/settings`),
  attendanceSaveSettings: (id, b) => req(`/team/${id}/attendance/settings`, { method: 'PUT', body: JSON.stringify(b) }),
  attendanceMy: (id, month) => req(`/team/${id}/attendance/my${month ? `?month=${month}` : ''}`),
  attendanceCheckin: (id, b) => req(`/team/${id}/attendance/checkin`, { method: 'POST', body: JSON.stringify(b) }),
  attendanceProxy: (id, b) => req(`/team/${id}/attendance/checkin/proxy`, { method: 'POST', body: JSON.stringify(b) }),
  attendanceCodes: (id) => req(`/team/${id}/attendance/codes`),
  attendanceCodeCreate: (id, b) => req(`/team/${id}/attendance/codes`, { method: 'POST', body: JSON.stringify(b) }),
  attendanceCodeDisable: (id, cid) => req(`/team/${id}/attendance/codes/${cid}`, { method: 'DELETE' }),
  attendanceCodeRedeem: (id, code) => req(`/team/${id}/attendance/codes/${encodeURIComponent(code)}/redeem`, { method: 'POST' }),
  attendanceLeaves: (id, status) => req(`/team/${id}/attendance/leaves${status ? `?status=${status}` : ''}`),
  attendanceLeaveCreate: (id, b) => req(`/team/${id}/attendance/leaves`, { method: 'POST', body: JSON.stringify(b) }),
  attendanceLeaveStatus: (id, lid, b) => req(`/team/${id}/attendance/leaves/${lid}/status`, { method: 'PUT', body: JSON.stringify(b) }),
  attendanceLeaveDelete: (id, lid) => req(`/team/${id}/attendance/leaves/${lid}`, { method: 'DELETE' }),
  attendanceMakeupCheckin: (id, mid) => req(`/team/${id}/attendance/makeup/${mid}/checkin`, { method: 'POST' }),
  attendanceMakeupCheckout: (id, mid) => req(`/team/${id}/attendance/makeup/${mid}/checkout`, { method: 'POST' }),
  attendanceBoard: (id, date) => req(`/team/${id}/attendance/board${date ? `?date=${date}` : ''}`),
  attendanceStats: (id, month) => req(`/team/${id}/attendance/stats?month=${month || ''}`),
  // 讨论
  teamMessages: (id) => req(`/team/${id}/messages`),
  teamMessage: (id, card) => req(`/team/${id}/message`, { method: 'POST', body: JSON.stringify(card) }),
  teamMessageUpdate: (id, mid, card) => req(`/team/${id}/message/${mid}`, { method: 'PUT', body: JSON.stringify(card) }),
  teamMessageDelete: (id, mid) => req(`/team/${id}/message/${mid}`, { method: 'DELETE' }),
  teamLogComment: (id, lid, content) => req(`/team/${id}/comment/log/${lid}`, { method: 'POST', body: JSON.stringify({ content }) }),
  teamMessageComment: (id, mid, content) => req(`/team/${id}/comment/message/${mid}`, { method: 'POST', body: JSON.stringify({ content }) }),

  // 小组多群聊
  chatGroups: (id) => req(`/team/${id}/chat-groups`),
  chatGroupCreate: (id, card) => req(`/team/${id}/chat-groups`, { method: 'POST', body: JSON.stringify(card) }),
  chatGroupDetail: (gid) => req(`/team/chat-group/${gid}`),
  chatGroupJoin: (gid) => req(`/team/chat-group/${gid}/join`, { method: 'POST' }),
  chatGroupLeave: (gid) => req(`/team/chat-group/${gid}/leave`, { method: 'POST' }),
  chatGroupMessages: (gid, before) => req(`/team/chat-group/${gid}/messages${before ? `?before=${before}` : ''}`),
  chatGroupSend: (gid, card) => req(`/team/chat-group/${gid}/message`, { method: 'POST', body: JSON.stringify(card) }),
  chatGroupMessageDelete: (gid, mid) => req(`/team/chat-group/${gid}/message/${mid}`, { method: 'DELETE' }),
  chatGroupMembersAdd: (gid, userIds) => req(`/team/chat-group/${gid}/members`, { method: 'POST', body: JSON.stringify({ user_ids: userIds }) }),
  chatGroupMemberRemove: (gid, uid) => req(`/team/chat-group/${gid}/members/${uid}`, { method: 'DELETE' }),
  chatInviteCreate: (gid, userId) => req(`/team/chat-group/${gid}/invites`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
  chatInvites: () => req('/team/chat-invites'),
  chatInviteAccept: (gid, iid) => req(`/team/chat-group/${gid}/invites/${iid}/accept`, { method: 'POST' }),
  chatInviteReject: (gid, iid) => req(`/team/chat-group/${gid}/invites/${iid}/reject`, { method: 'POST' }),
  chatInviteCancel: (gid, iid) => req(`/team/chat-group/${gid}/invites/${iid}/cancel`, { method: 'POST' }),
  teamCommentDelete: (id, cid) => req(`/team/${id}/comment/${cid}`, { method: 'DELETE' }),
  // 资料
  teamFiles: (id) => req(`/team/${id}/files`),
  teamFileUpload: (id, card) => req(`/team/${id}/file`, { method: 'POST', body: JSON.stringify(card) }),
  teamFileDownload: (fid) => `/api/team/file/${fid}/download`,
  // Office 预览必须用 fetch 带 Authorization 取 blob，不能把 token 拼到 URL（access_log 会记录 query）
  teamFileBlob: async (fid) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/team/file/${fid}/download`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `读取失败（${res.status}）`);
    }
    return res.blob();
  },
  teamFileDelete: (id, fid) => req(`/team/${id}/file/${fid}`, { method: 'DELETE' }),
  // 设备预约
  teamDeviceAdd: (id, card) => req(`/team/${id}/device`, { method: 'POST', body: JSON.stringify(card) }),
  teamDeviceDelete: (id, did) => req(`/team/${id}/device/${did}`, { method: 'DELETE' }),
  teamBookings: (id) => req(`/team/${id}/bookings`),
  teamBooking: (id, card) => req(`/team/${id}/booking`, { method: 'POST', body: JSON.stringify(card) }),
  teamBookingApprove: (id, bid, status) => req(`/team/${id}/booking/${bid}`, { method: 'PUT', body: JSON.stringify({ status }) }),
  // 资源分享（贴吧式板块）
  sharePosts: (params) => req(`/share/posts${qs(params)}`),
  sharePost: (id) => req(`/share/posts/${id}`),
  // GitHub 风路由：用户项目页 / 单项目（payload 与 sharePost 完全一致）
  shareUser: (username) => req(`/share/u/${encodeURIComponent(username)}`),
  shareProject: (username, slug) => req(`/share/p/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`),
  shareVisibility: (id, isPublic) =>
    req(`/share/posts/${id}/visibility`, { method: 'POST', body: JSON.stringify({ is_public: isPublic ? 1 : 0 }) }),
  shareCreate: (card) => req('/share/posts', { method: 'POST', body: JSON.stringify(card) }),
  shareUpdate: (id, card) => req(`/share/posts/${id}`, { method: 'PUT', body: JSON.stringify(card) }),
  shareDelete: (id) => req(`/share/posts/${id}`, { method: 'DELETE' }),
  shareLike: (id) => req(`/share/posts/${id}/like`, { method: 'POST' }),
  shareFav: (id) => req(`/share/posts/${id}/fav`, { method: 'POST' }),
  shareComment: (id, content) => req(`/share/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ content }) }),
  shareCommentDelete: (cid) => req(`/share/comments/${cid}`, { method: 'DELETE' }),
  shareTags: () => req('/share/tags'),
  // 项目文件夹上传：一次 ≤10 个文件（由调用方分批）；paths 是与 files 等长的相对路径数组
  // ⚠️ 同 resourceUpload：req() 的 opts spread 会覆盖 headers，必须显式带 token；不设 Content-Type 由浏览器补 boundary
  shareUploads: (files, paths) => {
    const fd = new FormData();
    for (const f of files) fd.append('files', f);
    fd.append('paths', JSON.stringify(paths));
    const token = localStorage.getItem('ec_token');
    return req('/share/uploads', { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 300000);
  },
  // 移除尚未绑帖的暂存文件（发帖弹窗里删掉刚传的文件）
  shareFileDrop: (fid) => req(`/share/files/${fid}`, { method: 'DELETE' }),
  // 文本预览（服务端 512KB 截断；渲染侧用 <pre>{{ text }}</pre>，插值天然转义，绝不用 v-html）
  shareFileText: (fid) => req(`/share/files/${fid}/text`),
  // 整包下载地址：浏览器直连（无需请求头），公开帖匿名可用
  shareZipUrl: (id) => `${BASE}/share/posts/${id}/zip`,
  // 私密项目整包下载：直连带不上 Authorization，走 fetch+blob（token 只进请求头，绝不进 URL）
  shareZipBlob: async (id) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/share/posts/${id}/zip`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `下载失败（${res.status}）`);
    }
    return res.blob();
  },
  // 文件字节流：<img>/<video>/下载都不能带请求头，这里主动取 blob 再由前端造 objectURL。
  // **不走 ?token=** —— session token 进 URL 会被后端 access_log 原样记进 originalUrl（管理员可见）。
  // dl=true 走 ?dl=1（下载）；raw=true 走 /raw（Gitee 条目——它的字节不在本站磁盘上，
  // 要由后端去 gitee.com 代理回来；普通上传文件走前者）
  shareFileBlob: async (fid, { dl = false, raw = false } = {}) => {
    const token = localStorage.getItem('ec_token');
    const url = raw ? `${BASE}/share/files/${fid}/raw` : `${BASE}/share/files/${fid}${dl ? '?dl=1' : ''}`;
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `读取失败（${res.status}）`);
    }
    return res.blob();
  },
  // Gitee：预览树（不落库，只用来在弹窗里现显示「已拉取 N 个文件」）与重新同步
  shareGiteeTree: (repo, ref) => req('/share/gitee/tree', { method: 'POST', body: JSON.stringify({ repo, ref }) }),
  shareGiteeSync: (id, repo, ref) => req(`/share/posts/${id}/gitee-sync`, { method: 'POST', body: JSON.stringify({ repo, ref }) }),
  // 好友与私聊
  friendList: () => req('/friends'),
  friendRequests: () => req('/friends/requests'),
  friendSearch: (q) => req(`/friends/search?q=${encodeURIComponent(q)}`),
  friendRequest: (toId) => req('/friends/request', { method: 'POST', body: JSON.stringify({ to_id: toId }) }),
  friendAccept: (id) => req(`/friends/request/${id}/accept`, { method: 'POST' }),
  friendReject: (id) => req(`/friends/request/${id}/reject`, { method: 'POST' }),
  friendRemove: (fid) => req(`/friends/${fid}`, { method: 'DELETE' }),
  dmList: (uid) => req(`/friends/dm/${uid}`),
  dmSend: (uid, content) => req(`/friends/dm/${uid}`, { method: 'POST', body: JSON.stringify({ content }) }),
  dmRead: (uid) => req(`/friends/dm/${uid}/read`, { method: 'POST' }),
  // 幽灵模式（秘密通道「水手冰淇淋」）：激活/退出/怪奇小队名单
  ghostEnter: () => req('/ghost/enter', { method: 'POST' }),
  ghostExit: () => req('/ghost/exit', { method: 'POST' }),
  ghostUsers: () => req('/ghost/users'),
  // 个人资源库（≤128MB multipart；下载走 ?token= 直连）
  resourceList: (params) => req(`/resource${qs(params)}`),
  // ⚠️ req() 的 opts spread 会整体覆盖 headers（连 Authorization 一起丢），必须显式带 token；不设 Content-Type 由浏览器补 boundary
  resourceUpload: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req('/resource/upload', { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 300000);
  },
  resourceDownload: (id) => `/api/resource/${id}/download`,
  resourceFileBlob: async (id) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/resource/${id}/download`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `读取失败（${res.status}）`);
    }
    return res.blob();
  },
  resourceDelete: (id) => req(`/resource/${id}`, { method: 'DELETE' }),
  // 资源分享（引用功能）：POST 幂等生成/查询公开下载链接，DELETE 撤销（token 清空后所有引用失效）
  resourceShare: (id) => req(`/resource/${id}/share`, { method: 'POST' }),
  resourceUnshare: (id) => req(`/resource/${id}/share`, { method: 'DELETE' }),
  // 小组资料：从「我的资源」引用（不复制文件，生成分享 token 后建引用行）
  teamFileRef: (teamId, rid) => req(`/team/${teamId}/file/ref`, { method: 'POST', body: JSON.stringify({ resource_id: rid }) }),
  teamFileFeishuRef: (teamId, card) => req(`/team/${teamId}/file/feishu-ref`, { method: 'POST', body: JSON.stringify(card) }),
  teamFileFeishuImport: (teamId, card) => req(`/team/${teamId}/file/feishu-import`, { method: 'POST', body: JSON.stringify(card) }, 120000),
  teamFileText: (fid) => req(`/team/file/${fid}/text`),
  // 计划导入：上传 .docx/.pdf/.xlsx/.md → AI 转成固定格式计划（不落库，前端确认后走 scheduleManual/studyManual）
  planImport: (file, mode) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mode', mode);
    const token = localStorage.getItem('ec_token');
    return req('/import/plan', { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 300000);
  },
  // 计划导入（文本入口）：飞书文档等已取到文本的场景，同样 AI 转固定格式计划
  planImportText: (body) => req('/import/plan-text', { method: 'POST', body: JSON.stringify(body) }, 300000),
  // 消息中心（评论/点赞/收藏通知）
  notifications: () => req('/notifications'),
  notificationsUnread: () => req('/notifications/unread-count'),
  notificationsRead: (types) => req('/notifications/read', { method: 'POST', body: JSON.stringify({ types }) }),
  realtimeTicket: () => req('/realtime/ticket'),
  // 认证：登出（删除服务端会话 + 审计）
  logout: () => req('/auth/logout', { method: 'POST' }),
  // 后台管理（仅管理员，路由守卫 + 后端 adminRequired 双重校验）
  adminUsers: (params) => req(`/admin/users${qs(params)}`),
  adminSetStatus: (id, status) => req(`/admin/users/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
  adminLogs: (params) => req(`/admin/logs${qs(params)}`),
  adminAnnouncements: () => req('/admin/announcements'),
  adminAnnouncementCreate: (card) => req('/admin/announcements', { method: 'POST', body: JSON.stringify(card) }),
  adminAnnouncementUpdate: (id, card) => req(`/admin/announcements/${id}`, { method: 'PUT', body: JSON.stringify(card) }),
  adminAnnouncementDelete: (id) => req(`/admin/announcements/${id}`, { method: 'DELETE' }),
  // 内容管理：帖子 / 评论
  adminPosts: (params) => req(`/admin/posts${qs(params)}`),
  adminPostDelete: (id) => req(`/admin/posts/${id}`, { method: 'DELETE' }),
  adminComments: (params) => req(`/admin/comments${qs(params)}`),
  adminCommentDelete: (id) => req(`/admin/comments/${id}`, { method: 'DELETE' }),
  // 给所有仍用初始密码的用户补发个人公告（已有未读提醒的不重复发）
  adminPasswordRemind: () => req('/admin/notices/password-remind', { method: 'POST' }),
  // 给所有未实名用户补发实名提醒公告（已有同类型未读公告的不重复发）
  adminRealnameRemind: () => req('/admin/notices/realname-remind', { method: 'POST' }),
  // 用户详情 + 角色管理
  adminUserDetail: (id) => req(`/admin/users/${id}/detail`),
  // 管理员分权：is_admin=1 + perms=[] 为超级管理员；perms 非空为受限管理员；is_admin=0 取消管理员
  adminSetRole: (id, is_admin, perms = []) => req(`/admin/users/${id}/role`, {
    method: 'PUT', body: JSON.stringify({ is_admin: is_admin ? 1 : 0, perms }),
  }),
  // 后台：资源管理（全部用户上传）
  adminResources: (params) => req(`/admin/resources${qs(params)}`),
  adminResourceDelete: (id) => req(`/admin/resources/${id}`, { method: 'DELETE' }),
  // 荣誉墙（前台公开只读：**不带 token**，出图走浏览器缓存；服务端已把 image_url 拼好并带 ?v= 缓存键）
  honorList: () => req('/honor'),
  // 班级字典 [{name,count}]（按上架荣誉数降序；级别/奖等是固定枚举，见 utils/honorMeta.js）
  honorTags: () => req('/honor/tags?kind=class'),
  // 后台：荣誉墙管理。元数据走 JSON、图片走独立的 multipart 端点 —— 不混在一个请求里（见后端 routes/honor.js 注释）
  adminHonors: () => req('/admin/honors'),
  adminHonorCreate: (b) => req('/admin/honors', { method: 'POST', body: JSON.stringify(b) }),
  adminHonorUpdate: (id, b) => req(`/admin/honors/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  adminHonorDelete: (id) => req(`/admin/honors/${id}`, { method: 'DELETE' }),
  // FormData：req() 的 ...opts 展开在 headers 之后会**整体覆盖** headers，必须显式重带 Authorization；
  // 且不能手设 Content-Type（会丢 multipart boundary）。同 resourceUpload(api.js:217)
  adminHonorImageSet: (id, file) => {
    const fd = new FormData();
    fd.append('image', file);
    const token = localStorage.getItem('ec_token');
    return req(`/admin/honors/${id}/image`, { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 120000);
  },
  adminHonorImageClear: (id) => req(`/admin/honors/${id}/image`, { method: 'DELETE' }),
  adminHonorBulk: (files) => {
    const fd = new FormData();
    for (const f of files) fd.append('images', f);
    const token = localStorage.getItem('ec_token');
    return req('/admin/honors/bulk', { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 300000);
  },
  // 后台：访问记录（含游客）
  adminVisits: (params) => req(`/admin/visits${qs(params)}`),
  // 后台：用户反馈（feedback 表留档，提交时另发邮件给管理员）
  adminFeedback: (params) => req(`/admin/feedback${qs(params)}`),
  adminFeedbackDelete: (id) => req(`/admin/feedback/${id}`, { method: 'DELETE' }),
  serverStatus: () => req('/admin/server-status'),
  // 公告（公开）：全局顶部横幅
  announcementLatest: () => req('/announcements/latest'),
  // 飞书（每用户绑定，P0）：状态 / 授权链接（登录专属）/ 解绑
  feishuStatus: () => req('/feishu/oauth/status'),
  feishuAuth: () => req('/feishu/oauth/auth'),
  feishuUnbind: () => req('/feishu/oauth/unbind', { method: 'POST' }),
  // GitHub OAuth：公开开关（登录页据此显示入口）/ 一键登录 / 绑定状态 / 绑定 / 解绑
  githubConfigured: () => req('/github/oauth/configured'),
  githubLogin: () => req('/github/oauth/login'),
  githubStatus: () => req('/github/oauth/status'),
  githubAuth: () => req('/github/oauth/auth'),
  githubUnbind: () => req('/github/oauth/unbind', { method: 'POST' }),
  // 个人公告/系统通知（初始密码提醒等；铃铛未读总数已含）
  noticesPersonal: () => req('/notifications/personal'),
  noticeRead: (id) => req(`/notifications/personal/${id}/read`, { method: 'POST' }),
  noticesReadAll: () => req('/notifications/personal/read-all', { method: 'POST' }),
  // 飞书编辑页（P1）：业务记录 ↔ 飞书文档（daily_note / progress_log / share_post）
  // bizId 为空时后端自动创建业务记录（extra 传 note_date / team_id / title）
  feishuBizOpen: (bizType, bizId, extra) => req('/feishu/biz/open', { method: 'POST', body: JSON.stringify({ biz_type: bizType, biz_id: bizId ?? null, ...(extra || {}) }) }),
  feishuBizSync: (bizType, bizId) => req('/feishu/biz/sync', { method: 'POST', body: JSON.stringify({ biz_type: bizType, biz_id: bizId }) }),
  // 从飞书文档导入内容到业务记录（不创建映射；bizId 为空时后端自动创建记录，extra 传 note_date/team_id/title）
  feishuBizImport: (bizType, bizId, documentId, extra) => req('/feishu/biz/import', { method: 'POST', body: JSON.stringify({ biz_type: bizType, biz_id: bizId ?? null, document_id: documentId, ...(extra || {}) }) }),
  feishuBizStatus: (bizType, bizId) => req(`/feishu/biz/status?biz_type=${bizType}&biz_id=${bizId}`),
  // 飞书云盘（P2）：文件列表（folder_token 可进子文件夹，返回可引用链接）
  feishuDocList: (params) => req(`/feishu/doc/list${qs(params)}`),
  feishuDocCreate: (body) => req('/feishu/doc/create', { method: 'POST', body: JSON.stringify(body) }),
  // 文档读取：blocks 分页 + 转换可能较慢，120s 超时（与 AI 接口一致，默认 30s 会误杀大文档）
  feishuDocContent: (documentId, format = 'markdown') => req(`/feishu/doc/content?document_id=${documentId}&format=${format}`, {}, 120000),
  feishuFileDownloadBlob: async (fileToken) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/feishu/file/download?file_token=${encodeURIComponent(fileToken)}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `飞书文件下载失败（${res.status}）`);
    }
    return { blob: await res.blob() };
  },
  // ==================== 报销整理（/expense）====================
  // 成员免登录：邀请码 code 即钥匙，打开 /expense/:code 只读；认领后写操作带 X-Claim-Token
  // claim token 存 localStorage（expense_claim_{code}），按项目独立 —— 一个浏览器/账户在一项目只占一个名字：
  // 已认领（request 带旧 token）再认领 = 原子换名（旧名自动释放）；release = 放弃认领后可认领任意空名；
  // 想认领他人已占的名字 → 409，需负责人重置（expenseMemberReset）
  expenseClaimTok: (code) => localStorage.getItem(`expense_claim_${code}`),
  expenseSaveClaim: (code, token) => localStorage.setItem(`expense_claim_${code}`, token),
  expenseClearClaim: (code) => localStorage.removeItem(`expense_claim_${code}`),
  // 只读快照也带认领头：认领后 load 才能得到 me=member（否则永远回落 guest，成员态 UI 不可达）
  expenseOpen: (code) => req(`/expense/o/${encodeURIComponent(code)}`, { headers: expenseAuth(code) }),
  expenseClaim: (code, name) => req(`/expense/o/${encodeURIComponent(code)}/claim`, { method: 'POST', headers: expenseJsonHeaders(code), body: JSON.stringify({ name }) }),
  // 放弃认领：释放当前名字 + 清掉该浏览器在本项目的认领 token（回到只读访客）
  expenseRelease: (code) => req(`/expense/o/${encodeURIComponent(code)}/release`, { method: 'POST', headers: expenseJsonHeaders(code) }),
  expenseRowCreate: (code, team_id, category, data, owner_name) => req(`/expense/o/${encodeURIComponent(code)}/row`, { method: 'POST', headers: expenseJsonHeaders(code), body: JSON.stringify({ team_id, category, data, owner_name }) }),
  // 全项目统一支付行（项目级区块，不属任何队伍）：project_pay 标记走服务端专属分支（2026-09-04：负责人可记
  // 任意名单成员/本人；已认领成员只能记自己名下、他人名 403；范围=弹窗所选：整个项目/勾选子集(跨队)/留空均收，
  // 本队语义'全部成员' 400 拒绝 —— 服务端为唯一仲裁，前端无下拉即不会发出他人名）
  // 2026-09-06 收紧：队伍行与项目级行同一口径 —— 成员新建一律自己名下（owner_name 服务端强制=本人、他人名 403），
  //   不再有本队代录；普通 expenseRowCreate 的 owner_name 对成员恒传自己的认领名
  expenseRowProjCreate: (code, category, data, owner_name) => req(`/expense/o/${encodeURIComponent(code)}/row`, { method: 'POST', headers: expenseJsonHeaders(code), body: JSON.stringify({ project_pay: true, category, data, owner_name }) }),
  expenseRowUpdate: (code, rid, body) => req(`/expense/o/${encodeURIComponent(code)}/row/${rid}`, { method: 'PUT', headers: expenseJsonHeaders(code), body: JSON.stringify(body) }),
  expenseRowDelete: (code, rid) => req(`/expense/o/${encodeURIComponent(code)}/row/${rid}`, { method: 'DELETE', headers: expenseJsonHeaders(code) }),
  // 附件上传：FormData 不设 Content-Type（浏览器补 boundary），手动带认领头（同 resourceUpload 注释）
  expenseAttUpload: (code, rid, slot, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return req(`/expense/o/${encodeURIComponent(code)}/row/${rid}/file?slot=${encodeURIComponent(slot)}`, { method: 'POST', body: fd, headers: expenseAuth(code) }, 300000);
  },
  expenseAttDelete: (code, rid, fid) => req(`/expense/o/${encodeURIComponent(code)}/row/${rid}/file/${fid}`, { method: 'DELETE', headers: expenseJsonHeaders(code) }),
  // 票据图片识别（2026-09-10）：只读识别 → 结构化 JSON，前端回填表单待人工核对后照常保存（不落库）
  // 弹窗「传图识别预填」= multipart(category+file)，FormData 不设 Content-Type（同附件注释）；认领头手动带
  expenseVisionUpload: (code, category, file) => {
    const fd = new FormData();
    fd.append('category', category);
    fd.append('file', file);
    return req(`/expense/o/${encodeURIComponent(code)}/vision/upload`, { method: 'POST', body: fd, headers: expenseAuth(code) }, VISION_TIMEOUT);
  },
  // 行卡片图片附件「一键识别」：服务端按行原类别读盘识别（权限同改行 —— 成员仅自己名下）
  expenseVisionAtt: (code, rid, fid) => req(`/expense/o/${encodeURIComponent(code)}/row/${rid}/file/${fid}/recognize`, { method: 'POST', headers: expenseJsonHeaders(code) }, VISION_TIMEOUT),
  // 下载/导出：GET 开放（code 即钥匙），返回裸 URL 供 <a href>/window.open 直连
  expenseFileUrl: (code, fid, dl = false) => `/api/expense/o/${encodeURIComponent(code)}/file/${fid}/download${dl ? '?dl=1' : ''}`,
  expenseZipUrl: (code, teamId) => `/api/expense/o/${encodeURIComponent(code)}/export/zip?team_id=${teamId}`,
  expenseXlsxUrl: (code) => `/api/expense/o/${encodeURIComponent(code)}/export/xlsx`,
  // 负责人管理（登录态；队伍/成员用各自 id 路由）
  expenseCreate: (name, event, teams = [], template = null) => req('/expense', {
    method: 'POST', body: JSON.stringify({ name, event, teams, template }),
  }),
  expenseRosterPreview: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mode', 'deep');
    return req('/expense/roster/preview', { method: 'POST', body: fd, headers: expenseAuth() }, 120000);
  },
  expenseList: () => req('/expense'),
  expenseUserSearch: (q, projectId) => req(`/expense/users/search${qs({ q, project_id: projectId || undefined })}`),
  expenseManagers: (id) => req(`/expense/${id}/managers`),
  expenseManagerAdd: (id, userId) => req(`/expense/${id}/managers`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
  expenseManagerRemove: (id, userId) => req(`/expense/${id}/managers/${userId}`, { method: 'DELETE' }),
  expensePatch: (id, body) => req(`/expense/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  expenseDelete: (id) => req(`/expense/${id}`, { method: 'DELETE' }),
  expenseTeamCreate: (id, name) => req(`/expense/${id}/team`, { method: 'POST', body: JSON.stringify({ name }) }),
  expenseSelfTeamCreate: (code, name) => req(`/expense/o/${encodeURIComponent(code)}/team`, { method: 'POST', body: JSON.stringify({ name }) }),
  expenseTeamRename: (tid, name) => req(`/expense/team/${tid}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  expenseTeamDelete: (tid) => req(`/expense/team/${tid}`, { method: 'DELETE' }),
  expenseMemberCreate: (id, tid, name) => req(`/expense/${id}/team/${tid}/member`, { method: 'POST', body: JSON.stringify({ name }) }),
  expenseMemberPatch: (mid, body) => req(`/expense/member/${mid}`, { method: 'PATCH', body: JSON.stringify(body) }),
  expenseMemberDelete: (mid) => req(`/expense/member/${mid}`, { method: 'DELETE' }),
  expenseMemberReset: (mid) => req(`/expense/member/${mid}/reset-claim`, { method: 'POST' }),
  // ==================== 物料采购（/purchase，登录制）====================
  // 身份三层：学生本人 / 按档案指定的负责人·老师（purchase_event_approver）/ 管理员
  purchaseEvents: () => req('/purchase/events'),
  purchaseEventCreate: (b) => req('/purchase/events', { method: 'POST', body: JSON.stringify(b) }),
  purchaseEventUpdate: (id, b) => req(`/purchase/events/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  purchaseEventDelete: (id) => req(`/purchase/events/${id}`, { method: 'DELETE' }),
  purchaseApprovers: (id) => req(`/purchase/events/${id}/approvers`),
  purchaseApproverAdd: (id, userId, role) => req(`/purchase/events/${id}/approvers`, { method: 'POST', body: JSON.stringify({ user_id: userId, role }) }),
  purchaseApproverRemove: (id, userId) => req(`/purchase/events/${id}/approvers/${userId}`, { method: 'DELETE' }),
  purchaseUserSearch: (q, eventId) => req(`/purchase/users/search${qs({ q, event_id: eventId || undefined })}`),
  purchaseRequests: (params) => req(`/purchase/requests${qs(params)}`),
  purchaseRequestCreate: (b) => req('/purchase/requests', { method: 'POST', body: JSON.stringify(b) }),
  purchaseRequestDetail: (id) => req(`/purchase/requests/${id}`),
  purchaseRequestUpdate: (id, b) => req(`/purchase/requests/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  purchaseRequestDelete: (id) => req(`/purchase/requests/${id}`, { method: 'DELETE' }),
  purchaseApprove: (id, comment = '') => req(`/purchase/requests/${id}/approve`, { method: 'POST', body: JSON.stringify({ comment }) }),
  purchaseReject: (id, reason) => req(`/purchase/requests/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  // 附件：FormData 不设 Content-Type（浏览器补 boundary），显式带 Authorization（同 resourceUpload）
  purchaseShotUpload: (rid, iid, file) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req(`/purchase/requests/${rid}/items/${iid}/shot`, { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 120000);
  },
  purchaseInvoiceUpload: (rid, file) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req(`/purchase/requests/${rid}/invoices`, { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 120000);
  },
  purchaseFileDelete: (fid) => req(`/purchase/files/${fid}`, { method: 'DELETE' }),
  // BOM 表识别（Excel/CSV/PDF/图片 → 预填明细，不落库）；视觉模型慢，120s
  purchaseRecognizeBom: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req('/purchase/recognize-bom', { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, VISION_TIMEOUT);
  },
  purchaseStats: (params) => req(`/purchase/stats${qs(params)}`),

  // ==================== 资源预约（/booking，登录制）====================
  // 项目档案：任何登录用户可建档（建档者即负责人）；负责人管资源/组队/审批
  bookingProjects: (scope) => req(`/booking/projects${qs({ scope })}`),
  bookingProjectCreate: (b) => req('/booking/projects', { method: 'POST', body: JSON.stringify(b) }),
  bookingProject: (id) => req(`/booking/projects/${id}`),
  bookingProjectUpdate: (id, b) => req(`/booking/projects/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  bookingProjectDelete: (id) => req(`/booking/projects/${id}`, { method: 'DELETE' }),
bookingManagerAdd: (id, userId) => req(`/booking/projects/${id}/managers`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
bookingManagerRemove: (id, userId) => req(`/booking/projects/${id}/managers/${userId}`, { method: 'DELETE' }),
  bookingUserSearch: (q) => req(`/booking/users/search${qs({ q })}`),
  // 资源台账（kind=space：独占+容量；kind=item：库存数量池）
  bookingResources: (id, params) => req(`/booking/projects/${id}/resources${qs(params)}`),
  bookingResourceCreate: (id, b) => req(`/booking/projects/${id}/resources`, { method: 'POST', body: JSON.stringify(b) }),
  bookingResourceBulk: (id, items) => req(`/booking/projects/${id}/resources/bulk`, { method: 'POST', body: JSON.stringify({ items }) }),
  // 表格导入：上传只解析不落库（预览核对后仍走 bookingResourceBulk 事务入库）
  bookingResourceParseImport: (id, kind, file) => {
    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req(`/booking/projects/${id}/resources/parse-import`,
      { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 60000);
  },
  // 统一表格导入：标准格式不走 AI，非标准格式才自动调用 AI，只解析不落库；百兆表格给 300s
  bookingResourceAutoParseImport: (id, file) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req(`/booking/projects/${id}/resources/auto-parse`,
      { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 300000);
  },
  // 资源分组重命名（多 Sheet 导入后的组名维护），批量改同项目下该分组全部资源
  bookingResourceGroupRename: (id, from, to) => req(`/booking/projects/${id}/resource-groups/rename`,
    { method: 'POST', body: JSON.stringify({ from, to }) }),
  bookingResourceGroupUsage: (id, b) => req(`/booking/projects/${id}/resource-groups/usage`,
    { method: 'PUT', body: JSON.stringify(b) }),
  bookingResourcePublicQr: (rid, b) => req(`/booking/resources/${rid}/public-qr`,
    { method: 'POST', body: JSON.stringify(b) }),
  // AI 混合表格导入：支持同一工作簿/同一 Sheet 中混合物品和空间，只解析不落库
  bookingResourceAiParseImport: (id, mode, file) => {
    const fd = new FormData();
    fd.append('mode', mode);
    fd.append('file', file);
    const token = localStorage.getItem('ec_token');
    return req(`/booking/projects/${id}/resources/ai-parse-import`,
      { method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} }, 120000);
  },
  // 导入模板下载（xlsx blob；token 走头不进 URL）
  bookingResourceTemplateBlob: async (id, kind) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/booking/projects/${id}/resources/import-template?kind=${kind}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `模板下载失败（${res.status}）`);
    }
    let name = kind === 'mixed' ? '资源导入模板_混合.xlsx' : `资源导入模板_${kind === 'space' ? '空间' : '物品'}.xlsx`;
    const cd = res.headers.get('content-disposition') || '';
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    if (star) { try { name = decodeURIComponent(star[1]); } catch { /* 用默认名 */ } }
    return { blob: await res.blob(), name };
  },
  bookingResourceUpdate: (rid, b) => req(`/booking/resources/${rid}`, { method: 'PUT', body: JSON.stringify(b) }),
  bookingResourceConsume: (rid, qty) => req(`/booking/resources/${rid}/consume`, { method: 'POST', body: JSON.stringify({ qty }) }),
  bookingResourceDelete: (rid) => req(`/booking/resources/${rid}`, { method: 'DELETE' }),
  bookingResourceArchive: (rid) => req(`/booking/resources/${rid}/archive`, { method: 'POST' }),
  bookingResourceRestore: (rid) => req(`/booking/resources/${rid}/restore`, { method: 'POST' }),
  // 固定组队（预约模块内自建，独立于项目小组）
  bookingTeams: (id) => req(`/booking/projects/${id}/teams`),
  bookingTeamCreate: (id, b) => req(`/booking/projects/${id}/teams`, { method: 'POST', body: JSON.stringify(b) }),
  bookingTeamUpdate: (tid, b) => req(`/booking/teams/${tid}`, { method: 'PUT', body: JSON.stringify(b) }),
  bookingTeamDelete: (tid) => req(`/booking/teams/${tid}`, { method: 'DELETE' }),
  // 预约
  bookingCreate: (id, b) => req(`/booking/projects/${id}/bookings`, { method: 'POST', body: JSON.stringify(b) }),
  bookingTemporaryBorrow: (id, b) => req(`/booking/projects/${id}/temporary-borrow`, { method: 'POST', body: JSON.stringify(b) }),
  bookingConflicts: (id, b) => req(`/booking/projects/${id}/conflicts`, { method: 'POST', body: JSON.stringify(b) }),
  bookingList: (id, params) => req(`/booking/projects/${id}/bookings${qs(params)}`),
  bookingTimeline: (id, params) => req(`/booking/projects/${id}/timeline${qs(params)}`),
  bookingResourceTimeline: (rid, params) => req(`/booking/resources/${rid}/timeline${qs(params)}`),
  bookingMine: (params = {}) => req(`/booking/bookings/mine${qs(params)}`),
  bookingDetail: (bid) => req(`/booking/bookings/${bid}`),
  bookingApprove: (bid, comment = '') => req(`/booking/bookings/${bid}/approve`, { method: 'POST', body: JSON.stringify({ comment }) }),
  bookingReject: (bid, reason) => req(`/booking/bookings/${bid}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  bookingComplete: (bid, card) => req(`/booking/bookings/${bid}/complete`, { method: 'POST', body: JSON.stringify(card) }),
  bookingCancel: (bid, comment = '') => req(`/booking/bookings/${bid}/cancel`, { method: 'POST', body: JSON.stringify({ comment }) }),
  // 借用登记：任意项目通用，设备/教室都没有台账，只记「照片 + 名称（物品名/教室编号）+ 姓名 + 学号」，时间由服务端记录
  bookingBorrowRegister: (projectId, b) => req(`/booking/projects/${projectId}/borrow-registrations`, { method: 'POST', body: JSON.stringify(b) }),
  // 借用记录管理员：跨项目全局借用记录（需「借用记录」权限）；筛选参数 project_id / kind / status / from / to / q
  bookingBorrowRecords: (params) => req(`/booking/borrow-records${qs(params)}`),
  publicResourceUse: (token) => req(`/public/booking/resource-use/${encodeURIComponent(token)}`),
  publicResourceUseStart: (token, b) => req(`/public/booking/resource-use/${encodeURIComponent(token)}/start`,
    { method: 'POST', body: JSON.stringify(b) }),
  publicResourceUseLookup: (token, b) => req(`/public/booking/resource-use/${encodeURIComponent(token)}/lookup`,
    { method: 'POST', body: JSON.stringify(b) }),
  publicResourceUseComplete: (token, b) => req(`/public/booking/resource-use/${encodeURIComponent(token)}/complete`,
    { method: 'POST', body: JSON.stringify(b) }),
  // 导出 Excel：走 blob（token 只进请求头），文件名取响应头 filename*（UTF-8）
  bookingBorrowExport: async (params) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/booking/borrow-records/export${qs(params)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `导出失败（${res.status}）`);
    }
    let name = `借用记录-${new Date().toISOString().slice(0, 10)}.xlsx`;
    const cd = res.headers.get('content-disposition') || '';
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    if (star) { try { name = decodeURIComponent(star[1]); } catch { /* 用默认名 */ } }
    return { blob: await res.blob(), name };
  },
  // 文件预览必须走 blob（token 绝不进 URL）：图片交 ImageViewer，PDF 用 objectURL 新开页
  purchaseFileBlob: async (fid) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/purchase/files/${fid}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `读取失败（${res.status}）`);
    }
    return res.blob();
  },
  // 导出 Excel：同样走 blob；文件名取响应头 filename*（UTF-8）
  purchaseExportBlob: async (params) => {
    const token = localStorage.getItem('ec_token');
    const res = await fetch(`${BASE}/purchase/export.xlsx${qs(params)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `导出失败（${res.status}）`);
    }
    let name = `物料采购_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const cd = res.headers.get('content-disposition') || '';
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    if (star) { try { name = decodeURIComponent(star[1]); } catch { /* 用默认名 */ } }
    return { blob: await res.blob(), name };
  },
};
