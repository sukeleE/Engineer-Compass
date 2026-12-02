// 报销模块展示名工具：与 packageTeam/utils/displayName.js 保持同口径
import auth from '../../utils/auth.js';

export function displayName(u) {
  if (!u) return '';
  const rn = String(u.real_name || '').trim();
  const nick = String(u.nickname ?? u.user_name ?? u.username ?? '').trim();
  if (!rn) return nick;
  if (!nick || rn === nick || nick.indexOf(rn) !== -1) return nick || rn;
  return rn + '（' + nick + '）';
}

export function teamDisplayName(obj, members, fallbackKey = 'nickname') {
  if (!obj) return '';
  const uid = obj.user_id ?? obj.assignee_id ?? obj.uploader_id ?? obj.uid ?? obj.id ?? null;
  if (uid != null && Array.isArray(members)) {
    const member = members.find((m) => Number(m.user_id ?? m.id) === Number(uid));
    if (member) return displayName(member);
  }
  const base = obj[fallbackKey] ?? obj.nickname ?? obj.user_name ?? obj.uploader ?? obj.assignee_name ?? obj.username ?? '';
  if (uid == null || !auth.user || Number(uid) !== Number(auth.user.id) || !auth.user.real_name) return base;
  return displayName({
    real_name: auth.user.real_name,
    nickname: obj.nickname ?? auth.user.nickname,
    username: obj.username ?? auth.user.username,
  });
}
