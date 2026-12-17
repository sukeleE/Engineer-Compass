// 后端接口定义（全模块），命名与 H5 版 frontend/src/api.js 对齐
// 挂载前缀：/api；wx.request 60s 硬上限，AI/识别类统一 60s
import { request, qs } from './request.js';
import { uploadFile } from './upload.js';
import { AI_UI_ENABLED, aiUnavailableError } from './features.js';

const AI = 60000;
const aiRequest = (path, options) => {
  if (!AI_UI_ENABLED) return Promise.reject(aiUnavailableError());
  return request(path, options);
};
const expenseAuth = (code) => {
  const token = code ? uni.getStorageSync('expense_claim_' + code) : '';
  return token ? { 'X-Claim-Token': token } : {};
};

export const api = {
  // ============ 竞赛 ============
  competitions: (p) => request('/competition' + qs(p)),
  competition: (id) => request('/competition/' + id),
  search: (q) => request('/competition/search' + qs({ q })),
  pendingCompetitions: () => request('/competition/pending'),
  addCompetition: (card) => request('/competition', { method: 'POST', data: card }),
  verifyCompetition: (id) => request('/competition/' + id + '/verify', { method: 'POST' }),
  deleteCompetition: (id) => request('/competition/' + id, { method: 'DELETE' }),

  // ============ AI ============
  aiChat: (question, compId, compName) => aiRequest('/ai/chat', { method: 'POST', data: { question, comp_id: compId || undefined, comp_name: compName || undefined }, timeout: AI }),
  aiExtract: (material) => aiRequest('/ai/extract', { method: 'POST', data: { material }, timeout: AI }),
  taskAssist: (card) => aiRequest('/ai/task-assist', { method: 'POST', data: card, timeout: AI }),

  // ============ 备赛日程 ============
  scheduleList: () => request('/schedule/list'),
  scheduleAdd: (compId) => aiRequest('/schedule/add', { method: 'POST', data: { comp_id: compId }, timeout: AI }),
  scheduleManual: (card) => request('/schedule/manual', { method: 'POST', data: card }),
  scheduleEdit: (id, planJson) => request('/schedule/' + id + '/edit', { method: 'POST', data: { plan_json: planJson } }),
  scheduleDelete: (id) => request('/schedule/' + id, { method: 'DELETE' }),
  scheduleOptimize: (id) => aiRequest('/schedule/' + id + '/optimize', { method: 'POST', timeout: AI }),
  scheduleCalendar: (month) => request('/schedule/calendar' + qs({ month })),

  // ============ 学习日程 ============
  studyPlan: (input) => aiRequest('/study/plan', { method: 'POST', data: input, timeout: AI }),
  studyManual: (card) => request('/study/manual', { method: 'POST', data: card }),
  studyList: () => request('/study/list'),
  studyDetail: (id) => request('/study/' + id),
  studyUpdate: (id, planJson) => request('/study/' + id, { method: 'POST', data: { plan_json: planJson } }),
  studyDelete: (id) => request('/study/' + id, { method: 'DELETE' }),

  // ============ 对话式 AI 计划 ============
  planChat: (cfg, messages) => aiRequest('/plan-chat', { method: 'POST', data: Object.assign({}, cfg, { messages }), timeout: AI }),

  // ============ 笔记 ============
  notesMonth: (month) => request('/notes' + qs({ month })),
  noteByDate: (date) => request('/notes/' + date),
  noteSave: (card) => request('/notes', { method: 'POST', data: card }),
  noteDelete: (id) => request('/notes/' + id, { method: 'DELETE' }),

  // ============ 账号 ============
  me: () => request('/auth/me'),
  login: (card) => request('/auth/login', { method: 'POST', data: card }),
  register: (card) => request('/auth/register', { method: 'POST', data: card }),
  sendCode: (email, purpose) => request('/auth/send-code', { method: 'POST', data: { email, purpose: purpose || 'login' } }),
  emailLogin: (email, code) => request('/auth/email-login', { method: 'POST', data: { email, code } }),
  updateProfile: (card) => request('/auth/profile', { method: 'PUT', data: card }),
  bindEmail: (card) => request('/auth/email', { method: 'PUT', data: card }),
  changePassword: (card) => request('/auth/change-password', { method: 'POST', data: card }),
  resetPassword: (card) => request('/auth/reset-password', { method: 'POST', data: card }),
  setPhone: (phone) => request('/auth/phone', { method: 'PUT', data: { phone } }),
  setRealName: (realName) => request('/auth/real-name', { method: 'PUT', data: { real_name: realName } }),
  setStudentNo: (studentNo) => request('/auth/student-no', { method: 'PUT', data: { student_no: studentNo } }),
  logout: () => request('/auth/logout', { method: 'POST', showError: false }),
  wechatStatus: () => request('/auth/wechat-status', { showError: false, timeout: 8000 }),
  wechatLogin: (code) => request('/auth/wechat-login', { method: 'POST', data: { code }, showError: false }),
  wechatBind: (card) => request('/auth/wechat-bind', { method: 'POST', data: card }),
  wechatSubscribeConfig: () => request('/auth/wechat-subscribe-config', { showError: false }),
  wechatSubscribeGrant: (card) => request('/auth/wechat-subscribe-grant', { method: 'POST', data: card, showError: false }),
  wechatSubscribeStatus: () => request('/auth/wechat-subscribe-status', { showError: false }),
  ghostEnter: (phrase) => request('/ghost/enter', { method: 'POST', data: { phrase } }),
  ghostExit: () => request('/ghost/exit', { method: 'POST' }),

  // ============ 项目小组 ============
  teamCreate: (card) => request('/team', { method: 'POST', data: card }),
  teamJoin: (inviteCode) => request('/team/join', { method: 'POST', data: { invite_code: inviteCode } }),
  teamPeek: (code) => request('/team/peek' + qs({ code })),
  teamMyTasks: () => request('/team/my-tasks'),
  teamUserSearch: (q, teamId) => request('/team/users/search' + qs({ q, team_id: teamId })),
  teamDetail: (id) => request('/team/' + id),
  teamWorkbench: (id) => request('/team/' + id + '/workbench'),
  teamDepartments: (id) => request('/team/' + id + '/departments'),
  teamDepartmentSave: (id, card) => request('/team/' + id + '/department' + (card?.id ? '/' + card.id : ''), {
    method: card?.id ? 'PUT' : 'POST',
    data: card,
  }),
  teamDepartmentDelete: (id, did) => request('/team/' + id + '/department/' + did, { method: 'DELETE' }),
  teamMemberDepartment: (id, card) => request('/team/' + id + '/member/department', { method: 'POST', data: card }),
  teamMembers: (id, p) => request('/team/' + id + '/members' + qs(p)),
  teamUpdate: (id, card) => request('/team/' + id, { method: 'PUT', data: card }),
  teamInvite: (id) => request('/team/' + id + '/invite'),
  teamDelete: (id) => request('/team/' + id, { method: 'DELETE' }),
  teamTransfer: (id, userId) => request('/team/' + id + '/transfer', { method: 'POST', data: { user_id: userId } }),
  teamRoleSave: (id, card) => request('/team/' + id + '/role', { method: 'POST', data: card }),
  teamRoleDelete: (id, rid) => request('/team/' + id + '/role/' + rid, { method: 'DELETE' }),
  teamMemberRole: (id, card) => request('/team/' + id + '/member', { method: 'POST', data: card }),
  teamSelfRole: (id, card) => request('/team/' + id + '/member/self-role', { method: 'POST', data: card }),
  teamMemberAdd: (id, userIds) => request('/team/' + id + '/member/add', { method: 'POST', data: { user_ids: userIds } }),
  teamMemberRemove: (id, uid) => request('/team/' + id + '/member/' + uid, { method: 'DELETE' }),
  // 小组计划
  teamPlan: (id) => request('/team/' + id + '/plan'),
  teamPlanGenerate: (id, card) => aiRequest('/team/' + id + '/plan/generate', { method: 'POST', data: card, timeout: AI }),
  teamPlanSave: (id, card) => request('/team/' + id + '/plan', { method: 'POST', data: card }),
  teamPlanTask: (id, pid, card) => request('/team/' + id + '/plan/' + pid + '/task', { method: 'POST', data: card }),
  teamPlanTaskSplit: (id, pid, card) => request('/team/' + id + '/plan/' + pid + '/task/split', { method: 'POST', data: card }),
  teamPlanTaskComplete: (id, pid, card) => request('/team/' + id + '/plan/' + pid + '/task/complete', { method: 'POST', data: card }),
  teamPlanDelete: (id, pid) => request('/team/' + id + '/plan/' + pid, { method: 'DELETE' }),
  teamAiGrouping: (id, card) => aiRequest('/team/' + id + '/ai-grouping', { method: 'POST', data: card, timeout: AI }),
  // 协作：任务/日志/评论/消息/文件/设备
  collabTaskCreate: (id, card) => request('/team/' + id + '/task', { method: 'POST', data: card }),
  collabTaskUpdate: (id, tid, card) => request('/team/' + id + '/task/' + tid, { method: 'PUT', data: card }),
  collabTaskDelete: (id, tid) => request('/team/' + id + '/task/' + tid, { method: 'DELETE' }),
  collabLogCreate: (id, card) => request('/team/' + id + '/log', { method: 'POST', data: card }),
  collabLogs: (id, p) => request('/team/' + id + '/logs' + qs(p)),
  collabLogUpdate: (id, lid, card) => request('/team/' + id + '/log/' + lid, { method: 'PUT', data: card }),
  collabLogDelete: (id, lid) => request('/team/' + id + '/log/' + lid, { method: 'DELETE' }),
  collabComment: (id, type, tid, card) => request('/team/' + id + '/comment/' + type + '/' + tid, { method: 'POST', data: card }),
  collabCommentDelete: (id, cid) => request('/team/' + id + '/comment/' + cid, { method: 'DELETE' }),
  collabMessages: (id, p) => request('/team/' + id + '/messages' + qs(p)),
  collabMessageSend: (id, card) => request('/team/' + id + '/message', { method: 'POST', data: card }),
  collabMessageUpdate: (id, mid, card) => request('/team/' + id + '/message/' + mid, { method: 'PUT', data: card }),
  collabMessageDelete: (id, mid) => request('/team/' + id + '/message/' + mid, { method: 'DELETE' }),
  // 小组多群聊
  chatGroups: (id) => request('/team/' + id + '/chat-groups'),
  chatGroupCreate: (id, card) => request('/team/' + id + '/chat-groups', { method: 'POST', data: card }),
  chatGroupDetail: (gid) => request('/team/chat-group/' + gid),
  chatGroupJoin: (gid) => request('/team/chat-group/' + gid + '/join', { method: 'POST' }),
  chatGroupLeave: (gid) => request('/team/chat-group/' + gid + '/leave', { method: 'POST' }),
  chatGroupMessages: (gid, before) => request('/team/chat-group/' + gid + '/messages' + qs(before ? { before: before } : {})),
  chatGroupSend: (gid, card) => request('/team/chat-group/' + gid + '/message', { method: 'POST', data: card }),
  chatGroupMessageDelete: (gid, mid) => request('/team/chat-group/' + gid + '/message/' + mid, { method: 'DELETE' }),
  chatGroupMembersAdd: (gid, ids) => request('/team/chat-group/' + gid + '/members', { method: 'POST', data: { user_ids: ids } }),
  chatGroupMemberRemove: (gid, uid) => request('/team/chat-group/' + gid + '/members/' + uid, { method: 'DELETE' }),
  chatInviteCreate: (gid, uid) => request('/team/chat-group/' + gid + '/invites', { method: 'POST', data: { user_id: uid } }),
  chatInvites: () => request('/team/chat-invites'),
  chatInviteAccept: (gid, iid) => request('/team/chat-group/' + gid + '/invites/' + iid + '/accept', { method: 'POST' }),
  chatInviteReject: (gid, iid) => request('/team/chat-group/' + gid + '/invites/' + iid + '/reject', { method: 'POST' }),
  collabFiles: (id, p) => request('/team/' + id + '/files' + qs(p)),
  collabFileCreate: (id, card) => request('/team/' + id + '/file', { method: 'POST', data: card }),
  collabFileText: (fid) => request('/team/file/' + fid + '/text'),
  collabFileDelete: (id, fid) => request('/team/' + id + '/file/' + fid, { method: 'DELETE' }),
  collabDeviceCreate: (id, card) => request('/team/' + id + '/device', { method: 'POST', data: card }),
  collabDeviceDelete: (id, did) => request('/team/' + id + '/device/' + did, { method: 'DELETE' }),
  collabBookings: (id, p) => request('/team/' + id + '/bookings' + qs(p)),
  collabBookingCreate: (id, card) => request('/team/' + id + '/booking', { method: 'POST', data: card }),
  collabBookingUpdate: (id, bid, card) => request('/team/' + id + '/booking/' + bid, { method: 'PUT', data: card }),

  // ============ 打卡 checkin ============
  checkinSchedules: (id, p) => request('/team/' + id + '/checkin/schedules' + qs(p)),
  checkinScheduleCreate: (id, card) => request('/team/' + id + '/checkin/schedules', { method: 'POST', data: card }),
  checkinScheduleUpdate: (id, sid, card) => request('/team/' + id + '/checkin/schedules/' + sid, { method: 'PUT', data: card }),
  checkinScheduleDelete: (id, sid) => request('/team/' + id + '/checkin/schedules/' + sid, { method: 'DELETE' }),
  checkinSubmit: (id, card) => request('/team/' + id + '/checkin/submit', { method: 'POST', data: card }),
  checkinMy: (id) => request('/team/' + id + '/checkin/my'),
  checkinMyHistory: (id, p) => request('/team/' + id + '/checkin/history' + qs(p)),
  checkinBoard: (id, sid, p) => request('/team/' + id + '/checkin/schedules/' + sid + '/board' + qs(p)),
  checkinLogsByIds: async (id, ids) => {
    const rows = await request('/team/' + id + '/checkin/logs/by-ids' + qs({ ids: ids.join(',') }));
    if (Array.isArray(rows)) return rows;
    if (Array.isArray(rows?.logs)) return rows.logs;
    if (Array.isArray(rows?.items)) return rows.items;
    return [];
  },
  checkinReview: (id, lid, card) => request('/team/' + id + '/checkin/logs/' + lid + '/review', { method: 'POST', data: card }),
  checkinLeaderboard: (id, p) => request('/team/' + id + '/checkin/leaderboard' + qs(p)),
  checkinFeatured: (id, p) => request('/team/' + id + '/checkin/featured' + qs(p)),

  // ============ 考勤 attendance ============
  attendanceSettings: (id) => request('/team/' + id + '/attendance/settings'),
  attendanceSettingsSave: (id, card) => request('/team/' + id + '/attendance/settings', { method: 'PUT', data: card }),
  attendanceMy: (id) => request('/team/' + id + '/attendance/my'),
  attendanceCheckin: (id, card) => request('/team/' + id + '/attendance/checkin', { method: 'POST', data: card }),
  attendanceProxy: (id, card) => request('/team/' + id + '/attendance/checkin/proxy', { method: 'POST', data: card }),
  attendanceCodes: (id) => request('/team/' + id + '/attendance/codes'),
  attendanceCodeCreate: (id, card) => request('/team/' + id + '/attendance/codes', { method: 'POST', data: card }),
  attendanceCodeDelete: (id, cid) => request('/team/' + id + '/attendance/codes/' + cid, { method: 'DELETE' }),
  attendanceRedeem: (id, code) => request('/team/' + id + '/attendance/codes/' + code + '/redeem', { method: 'POST' }),
  attendanceLeaves: (id) => request('/team/' + id + '/attendance/leaves'),
  attendanceLeaveCreate: (id, card) => request('/team/' + id + '/attendance/leaves', { method: 'POST', data: card }),
  attendanceLeaveStatus: (id, lid, card) => request('/team/' + id + '/attendance/leaves/' + lid + '/status', { method: 'PUT', data: card }),
  attendanceLeaveDelete: (id, lid) => request('/team/' + id + '/attendance/leaves/' + lid, { method: 'DELETE' }),
  attendanceBoard: (id, p) => request('/team/' + id + '/attendance/board' + qs(p)),
  attendanceStats: (id, p) => request('/team/' + id + '/attendance/stats' + qs(p)),
  attendanceMakeupCheckin: (id, mid) => request('/team/' + id + '/attendance/makeup/' + mid + '/checkin', { method: 'POST' }),
  attendanceMakeupCheckout: (id, mid) => request('/team/' + id + '/attendance/makeup/' + mid + '/checkout', { method: 'POST' }),

  // ============ 通知 / 好友 / 私信 ============
  realtimeTicket: () => request('/realtime/ticket', { showError: false, timeout: 10000 }),
  notifications: (p) => request('/notifications' + qs(p)),
  unreadCount: () => request('/notifications/unread-count'),
  personalNotices: () => request('/notifications/personal'),
  personalRead: (id) => request('/notifications/personal/' + id + '/read', { method: 'POST' }),
  personalReadAll: () => request('/notifications/personal/read-all', { method: 'POST' }),
  notificationsRead: (card) => request('/notifications/read', { method: 'POST', data: card }),
  friends: () => request('/friends'),
  friendRequests: () => request('/friends/requests'),
  friendSearch: (q) => request('/friends/search' + qs({ q })),
  friendRequest: (uid) => request('/friends/request', { method: 'POST', data: { to_id: uid } }),
  friendAccept: (id) => request('/friends/request/' + id + '/accept', { method: 'POST' }),
  friendReject: (id) => request('/friends/request/' + id + '/reject', { method: 'POST' }),
  friendRemove: (fid) => request('/friends/' + fid, { method: 'DELETE' }),
  dmHistory: (uid) => request('/friends/dm/' + uid),
  dmSend: (uid, content) => request('/friends/dm/' + uid, { method: 'POST', data: { content } }),
  dmRead: (uid) => request('/friends/dm/' + uid + '/read', { method: 'POST' }),
  feedback: (card) => request('/feedback', { method: 'POST', data: card }),
  userPublic: (id) => request('/users/' + id + '/public'),
  profileComments: (id) => request('/users/' + id + '/comments'),
  profileCommentAdd: (id, content) => request('/users/' + id + '/comments', { method: 'POST', data: { content } }),
  profileCommentDelete: (id, cid) => request('/users/' + id + '/comments/' + cid, { method: 'DELETE' }),

  // ============ 资源分享 ============
  sharePosts: (p) => request('/share/posts' + qs(p)),
  sharePost: (id) => request('/share/posts/' + id),
  shareUser: (username) => request('/share/u/' + encodeURIComponent(username)),
  shareBySlug: (username, slug) => request('/share/p/' + encodeURIComponent(username) + '/' + encodeURIComponent(slug)),
  shareTags: () => request('/share/tags'),
  shareCreate: (card) => request('/share/posts', { method: 'POST', data: card, timeout: AI }),
  shareUpdate: (id, card) => request('/share/posts/' + id, { method: 'PUT', data: card }),
  shareVisibility: (id, card) => request('/share/posts/' + id + '/visibility', { method: 'POST', data: card }),
  shareDelete: (id) => request('/share/posts/' + id, { method: 'DELETE' }),
  shareLike: (id) => request('/share/posts/' + id + '/like', { method: 'POST' }),
  shareFav: (id) => request('/share/posts/' + id + '/fav', { method: 'POST' }),
  shareComments: (id) => request('/share/posts/' + id),
  shareCommentAdd: (id, card) => request('/share/posts/' + id + '/comments', { method: 'POST', data: card }),
  shareCommentDelete: (id, cid) => request('/share/comments/' + cid, { method: 'DELETE' }),
  shareFileText: (fid) => request('/share/files/' + fid + '/text'),
  shareFileDelete: (fid) => request('/share/files/' + fid, { method: 'DELETE' }),
  shareGiteeTree: (card) => request('/share/gitee/tree', { method: 'POST', data: card }),
  shareGiteeSync: (id, card) => request('/share/posts/' + id + '/gitee-sync', { method: 'POST', data: card }),

  // 个人资源库
  resourceList: (p) => request('/resource' + qs(p)),
  resourceDelete: (id) => request('/resource/' + id, { method: 'DELETE' }),
  resourceShare: (id, card) => request('/resource/' + id + '/share', { method: 'POST', data: card }),
  resourceUnshare: (id) => request('/resource/' + id + '/share', { method: 'DELETE' }),

  // ============ 荣誉墙（公开只读 + 管理端） ============
  honors: (p) => request('/honor' + qs(p)),
  honorTags: () => request('/honor/tags'),
  honorArchive: (p) => request('/honor/archive' + qs(p)),
  honorArchiveCreate: (card) => request('/honor/archive', { method: 'POST', data: card }),
  honorArchiveUpdate: (id, card) => request('/honor/archive/' + id, { method: 'PUT', data: card }),
  honorArchiveDelete: (id) => request('/honor/archive/' + id, { method: 'DELETE' }),
  honorArchiveUpload: (id, filePath, kind) => uploadFile('/honor/archive/' + id + '/file', filePath, {
    name: 'file', formData: { kind: kind || 'certificate' },
  }),
  honorArchiveFileDelete: (id, fid) => request('/honor/archive/' + id + '/file/' + fid, { method: 'DELETE' }),
  honorArchiveExportXlsxUrl: (ids) => '/api/honor/archive/export.xlsx?ids=' + encodeURIComponent((ids || []).join(',')),
  honorArchiveExportZipUrl: (ids) => '/api/honor/archive/export.zip?ids=' + encodeURIComponent((ids || []).join(',')),

  // ============ 报销 ============
  expenseList: (p) => request('/expense' + qs(p)),
  expenseCreate: (card) => request('/expense', { method: 'POST', data: card }),
  expenseRosterPreview: (filePath) => uploadFile('/expense/roster/preview', filePath, {
    name: 'file', formData: { mode: 'deep' }, timeout: 60000,
  }),
  expenseDetail: (id) => request('/expense/' + id),
  expenseUserSearch: (q, projectId) => request('/expense/users/search' + qs({ q, project_id: projectId || undefined })),
  expenseManagers: (id) => request('/expense/' + id + '/managers'),
  expenseManagerAdd: (id, userId) => request('/expense/' + id + '/managers', { method: 'POST', data: { user_id: userId } }),
  expenseManagerRemove: (id, userId) => request('/expense/' + id + '/managers/' + userId, { method: 'DELETE' }),
  expenseOpen: (code) => request('/expense/o/' + encodeURIComponent(code), { header: expenseAuth(code) }),
  expensePatch: (id, card) => request('/expense/' + id, { method: 'PATCH', data: card }),
  expenseClaim: (code, name) => request('/expense/o/' + encodeURIComponent(code) + '/claim', {
    method: 'POST', data: { name }, header: expenseAuth(code),
  }),
  expenseRelease: (code) => request('/expense/o/' + encodeURIComponent(code) + '/release', {
    method: 'POST', header: expenseAuth(code),
  }),
  expenseClaimTok: (code) => uni.getStorageSync('expense_claim_' + code) || '',
  expenseSaveClaim: (code, token) => uni.setStorageSync('expense_claim_' + code, token),
  expenseClearClaim: (code) => uni.removeStorageSync('expense_claim_' + code),
  expenseRowCreate: (code, teamId, category, data, ownerName) => request('/expense/o/' + encodeURIComponent(code) + '/row', {
    method: 'POST', data: { team_id: teamId, category, data, owner_name: ownerName }, header: expenseAuth(code),
  }),
  expenseRowProjCreate: (code, category, data, ownerName) => request('/expense/o/' + encodeURIComponent(code) + '/row', {
    method: 'POST', data: { project_pay: true, category, data, owner_name: ownerName }, header: expenseAuth(code),
  }),
  expenseRowUpdate: (code, rid, card) => request('/expense/o/' + encodeURIComponent(code) + '/row/' + rid, {
    method: 'PUT', data: card, header: expenseAuth(code),
  }),
  expenseRowDelete: (code, rid) => request('/expense/o/' + encodeURIComponent(code) + '/row/' + rid, {
    method: 'DELETE', header: expenseAuth(code),
  }),
  expenseAttUpload: (code, rid, slot, filePath) => uploadFile(
    '/expense/o/' + encodeURIComponent(code) + '/row/' + rid + '/file?slot=' + encodeURIComponent(slot),
    filePath,
    { name: 'file', header: expenseAuth(code), timeout: 300000 },
  ),
  expenseAttDelete: (code, rid, fid) => request('/expense/o/' + encodeURIComponent(code) + '/row/' + rid + '/file/' + fid, {
    method: 'DELETE', header: expenseAuth(code),
  }),
  expenseVisionUpload: (code, category, filePath) => AI_UI_ENABLED
    ? uploadFile(
      '/expense/o/' + encodeURIComponent(code) + '/vision/upload',
      filePath,
      { name: 'file', formData: { category }, header: expenseAuth(code), timeout: 60000 },
    )
    : Promise.reject(aiUnavailableError()),
  expenseVisionAtt: (code, rid, fid) => AI_UI_ENABLED
    ? request(
      '/expense/o/' + encodeURIComponent(code) + '/row/' + rid + '/file/' + fid + '/recognize',
      { method: 'POST', header: expenseAuth(code), timeout: 60000 },
    )
    : Promise.reject(aiUnavailableError()),
  expenseFileUrl: (code, fid, dl) => '/api/expense/o/' + encodeURIComponent(code) + '/file/' + fid + '/download' + (dl ? '?dl=1' : ''),
  expenseZipUrl: (code, teamId) => '/api/expense/o/' + encodeURIComponent(code) + '/export/zip?team_id=' + teamId,
  expenseXlsxUrl: (code) => '/api/expense/o/' + encodeURIComponent(code) + '/export/xlsx',
  expenseDelete: (id) => request('/expense/' + id, { method: 'DELETE' }),
  expenseTeamAdd: (id, card) => request('/expense/' + id + '/team', { method: 'POST', data: card }),
  expenseSelfTeamAdd: (code, card) => request('/expense/o/' + encodeURIComponent(code) + '/team', { method: 'POST', data: card }),
  expenseTeamRename: (tid, card) => request('/expense/team/' + tid, { method: 'PATCH', data: card }),
  expenseTeamRemove: (tid) => request('/expense/team/' + tid, { method: 'DELETE' }),
  expenseMemberAdd: (id, tid, card) => request('/expense/' + id + '/team/' + tid + '/member', { method: 'POST', data: card }),
  expenseMemberPatch: (mid, card) => request('/expense/member/' + mid, { method: 'PATCH', data: card }),
  expenseMemberRemove: (mid) => request('/expense/member/' + mid, { method: 'DELETE' }),
  expenseMemberReset: (mid) => request('/expense/member/' + mid + '/reset-claim', { method: 'POST' }),

  // ============ 物料采购 ============
  purchaseEvents: () => request('/purchase/events'),
  purchaseEventCreate: (card) => request('/purchase/events', { method: 'POST', data: card }),
  purchaseEventUpdate: (id, card) => request('/purchase/events/' + id, { method: 'PUT', data: card }),
  purchaseEventDelete: (id) => request('/purchase/events/' + id, { method: 'DELETE' }),
  purchaseApprovers: (id) => request('/purchase/events/' + id + '/approvers'),
  purchaseApproverAdd: (id, card) => request('/purchase/events/' + id + '/approvers', { method: 'POST', data: card }),
  purchaseApproverRemove: (id, uid) => request('/purchase/events/' + id + '/approvers/' + uid, { method: 'DELETE' }),
  purchaseUserSearch: (q, eventId) => request('/purchase/users/search' + qs({ q, event_id: eventId || undefined })),
  purchaseRequests: (p) => request('/purchase/requests' + qs(p)),
  purchaseRequest: (id) => request('/purchase/requests/' + id),
  purchaseCreate: (card) => request('/purchase/requests', { method: 'POST', data: card }),
  purchaseUpdate: (id, card) => request('/purchase/requests/' + id, { method: 'PUT', data: card }),
  purchaseDelete: (id) => request('/purchase/requests/' + id, { method: 'DELETE' }),
  purchaseApprove: (id, card) => request('/purchase/requests/' + id + '/approve', { method: 'POST', data: card }),
  purchaseReject: (id, card) => request('/purchase/requests/' + id + '/reject', { method: 'POST', data: card }),
  // 购买截图：multipart 上传（后端 multer，字段名 file），filePath 为 chooseMedia 临时路径
  purchaseShot: (id, iid, filePath) => uploadFile('/purchase/requests/' + id + '/items/' + iid + '/shot', filePath, { name: 'file' }),
  purchaseInvoice: (id, filePath) => uploadFile('/purchase/requests/' + id + '/invoices', filePath, { name: 'file' }),
  purchaseFileDelete: (fid) => request('/purchase/files/' + fid, { method: 'DELETE' }),
  purchaseStats: (p) => request('/purchase/stats' + qs(p)),
  purchaseRecognizeBom: (filePath) => AI_UI_ENABLED
    ? uploadFile('/purchase/recognize-bom', filePath, { name: 'file' })
    : Promise.reject(aiUnavailableError()),

  // ============ 资源预约 ============
  bookingProjects: () => request('/booking/projects'),
  bookingProjectCreate: (card) => request('/booking/projects', { method: 'POST', data: card }),
  bookingProject: (id) => request('/booking/projects/' + id),
  bookingProjectUpdate: (id, card) => request('/booking/projects/' + id, { method: 'PUT', data: card }),
  bookingManagerAdd: (id, userId) => request('/booking/projects/' + id + '/managers', { method: 'POST', data: { user_id: userId } }),
  bookingManagerRemove: (id, userId) => request('/booking/projects/' + id + '/managers/' + userId, { method: 'DELETE' }),
  bookingResources: (pid, p) => request('/booking/projects/' + pid + '/resources' + qs(p)),
  bookingResourceCreate: (pid, card) => request('/booking/projects/' + pid + '/resources', { method: 'POST', data: card }),
  bookingResourceUpdate: (rid, card) => request('/booking/resources/' + rid, { method: 'PUT', data: card }),
  bookingResourceConsume: (rid, qty) => request('/booking/resources/' + rid + '/consume', { method: 'POST', data: { qty } }),
  bookingResourceDelete: (rid) => request('/booking/resources/' + rid, { method: 'DELETE' }),
  bookingResourceArchive: (rid) => request('/booking/resources/' + rid + '/archive', { method: 'POST' }),
  bookingResourceRestore: (rid) => request('/booking/resources/' + rid + '/restore', { method: 'POST' }),
  bookingConflicts: (pid, card, opts) => request('/booking/projects/' + pid + '/conflicts', Object.assign({ method: 'POST', data: card }, opts || {})),
  bookingCreate: (pid, card) => request('/booking/projects/' + pid + '/bookings', { method: 'POST', data: card }),
  bookingTemporaryBorrow: (pid, card) => request('/booking/projects/' + pid + '/temporary-borrow', { method: 'POST', data: card }),
  bookingList: (pid, p) => request('/booking/projects/' + pid + '/bookings' + qs(p)),
  bookingTimeline: (pid, p) => request('/booking/projects/' + pid + '/timeline' + qs(p)),
  bookingResourceTimeline: (rid, p) => request('/booking/resources/' + rid + '/timeline' + qs(p)),
  bookingMine: (p) => request('/booking/bookings/mine' + qs(p)),
  bookingOne: (id) => request('/booking/bookings/' + id),
  bookingApprove: (id) => request('/booking/bookings/' + id + '/approve', { method: 'POST' }),
  bookingReject: (id, card) => request('/booking/bookings/' + id + '/reject', { method: 'POST', data: card }),
  bookingComplete: (id, card) => request('/booking/bookings/' + id + '/complete', { method: 'POST', data: card }),
  bookingCancel: (id) => request('/booking/bookings/' + id + '/cancel', { method: 'POST' }),
  bookingUserSearch: (q) => request('/booking/users/search' + qs({ q })),
  bookingBorrowRegister: (pid, card) => request('/booking/projects/' + pid + '/borrow-registrations', { method: 'POST', data: card }),
  bookingTeams: (pid) => request('/booking/projects/' + pid + '/teams'),
  bookingTeamCreate: (pid, card) => request('/booking/projects/' + pid + '/teams', { method: 'POST', data: card }),
  bookingTeamUpdate: (tid, card) => request('/booking/teams/' + tid, { method: 'PUT', data: card }),
  bookingTeamDelete: (tid) => request('/booking/teams/' + tid, { method: 'DELETE' }),
  bookingResourceBulk: (pid, items) => request('/booking/projects/' + pid + '/resources/bulk', { method: 'POST', data: { items: items } }),
  bookingResourceGroupRename: (pid, from, to) => request('/booking/projects/' + pid + '/resource-groups/rename', { method: 'POST', data: { from: from, to: to } }),
  bookingResourceGroupUsage: (pid, card) => request('/booking/projects/' + pid + '/resource-groups/usage', { method: 'PUT', data: card }),
  bookingResourcePublicQr: (rid, card) => request('/booking/resources/' + rid + '/public-qr', { method: 'POST', data: card }),
  publicResourceUse: (token) => request('/public/booking/resource-use/' + encodeURIComponent(token)),
  publicResourceUseStart: (token, card) => request('/public/booking/resource-use/' + encodeURIComponent(token) + '/start', { method: 'POST', data: card }),
  publicResourceUseLookup: (token, card) => request('/public/booking/resource-use/' + encodeURIComponent(token) + '/lookup', { method: 'POST', data: card }),
  publicResourceUseComplete: (token, card) => request('/public/booking/resource-use/' + encodeURIComponent(token) + '/complete', { method: 'POST', data: card }),
  bookingResourceAutoParse: (pid, filePath) => AI_UI_ENABLED
    ? uploadFile('/booking/projects/' + pid + '/resources/auto-parse', filePath, { name: 'file' })
    : Promise.reject(aiUnavailableError()),
  bookingBorrowRecords: (p) => request('/booking/borrow-records' + qs(p)),

  // ============ 管理端（轻量审核） ============
  adminUsers: (p) => request('/admin/users' + qs(p)),
  adminUserStatus: (id, status) => request('/admin/users/' + id + '/status', { method: 'PUT', data: { status } }),
  adminAnnouncements: () => request('/admin/announcements'),
  adminAnnouncementCreate: (card) => request('/admin/announcements', { method: 'POST', data: card }),
  adminAnnouncementUpdate: (id, card) => request('/admin/announcements/' + id, { method: 'PUT', data: card }),
  adminAnnouncementDelete: (id) => request('/admin/announcements/' + id, { method: 'DELETE' }),
  adminFeedback: (p) => request('/admin/feedback' + qs(p)),
  adminFeedbackDelete: (id) => request('/admin/feedback/' + id, { method: 'DELETE' }),
  latestAnnouncement: () => request('/announcements/latest', { showError: false }),
  announcementList: () => request('/announcements', { showError: false }),
};
