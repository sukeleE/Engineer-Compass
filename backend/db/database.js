// SQLite 连接模块（Node 内置 node:sqlite，无需安装原生依赖）
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scryptSync, randomBytes } from 'node:crypto';
import { uniquePostSlug } from '../lib/slug.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || join(__dirname, '..', 'data', 'compass.db');

mkdirSync(dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));

// 轻量迁移：老库补新增列（新库 schema.sql 已含，ALTER 会失败，忽略即可）
const cols = db.prepare('PRAGMA table_info(competition)').all();
if (!cols.some((c) => c.name === 'official_url')) {
  db.exec('ALTER TABLE competition ADD COLUMN official_url TEXT');
}
const migCol = (table, col, ddl) => {
  const c = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!c.some((x) => x.name === col)) db.exec(ddl);
};
migCol('competition', 'registration_start_date', 'ALTER TABLE competition ADD COLUMN registration_start_date TEXT');
migCol('competition', 'registration_deadline', 'ALTER TABLE competition ADD COLUMN registration_deadline TEXT');
migCol('competition', 'competition_start_date', 'ALTER TABLE competition ADD COLUMN competition_start_date TEXT');
migCol('competition', 'competition_end_date', 'ALTER TABLE competition ADD COLUMN competition_end_date TEXT');
migCol('competition', 'date_status', "ALTER TABLE competition ADD COLUMN date_status TEXT DEFAULT 'unknown'");
migCol('competition', 'date_source_url', 'ALTER TABLE competition ADD COLUMN date_source_url TEXT');
migCol('competition', 'date_updated_at', 'ALTER TABLE competition ADD COLUMN date_updated_at DATETIME');
migCol('tech_stack', 'keywords', "ALTER TABLE tech_stack ADD COLUMN keywords TEXT DEFAULT ''");
migCol('tech_stack', 'sort_order', 'ALTER TABLE tech_stack ADD COLUMN sort_order INTEGER DEFAULT 0');
migCol('media_resource', 'resource_type', "ALTER TABLE media_resource ADD COLUMN resource_type TEXT DEFAULT 'article'");
migCol('media_resource', 'provider', "ALTER TABLE media_resource ADD COLUMN provider TEXT DEFAULT ''");
migCol('media_resource', 'created_by', 'ALTER TABLE media_resource ADD COLUMN created_by INTEGER');
migCol('media_resource', 'verified_at', 'ALTER TABLE media_resource ADD COLUMN verified_at DATETIME');
db.exec('CREATE INDEX IF NOT EXISTS idx_stack_parent ON tech_stack(parent_id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_media_node ON media_resource(tech_node_id, source_type)');
migCol('progress_log', 'attachments', "ALTER TABLE progress_log ADD COLUMN attachments TEXT DEFAULT '[]'");
// 周期打卡：progress_log 挂接任务/周期 + 自评 + 组长评分（新库 schema.sql 已含）
migCol('progress_log', 'schedule_id', 'ALTER TABLE progress_log ADD COLUMN schedule_id INTEGER');
migCol('progress_log', 'period_key', "ALTER TABLE progress_log ADD COLUMN period_key TEXT");
migCol('progress_log', 'self_progress', 'ALTER TABLE progress_log ADD COLUMN self_progress INTEGER');
migCol('progress_log', 'self_rating', 'ALTER TABLE progress_log ADD COLUMN self_rating INTEGER');
migCol('progress_log', 'score', 'ALTER TABLE progress_log ADD COLUMN score INTEGER');
migCol('progress_log', 'review', "ALTER TABLE progress_log ADD COLUMN review TEXT DEFAULT ''");
migCol('progress_log', 'reviewer_id', 'ALTER TABLE progress_log ADD COLUMN reviewer_id INTEGER');
migCol('progress_log', 'featured', 'ALTER TABLE progress_log ADD COLUMN featured INTEGER NOT NULL DEFAULT 0');
migCol('progress_log', 'is_late', 'ALTER TABLE progress_log ADD COLUMN is_late INTEGER NOT NULL DEFAULT 0');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_progress_log_checkin ON progress_log(schedule_id, user_id, period_key) WHERE schedule_id IS NOT NULL');
migCol('attendance_policy', 'allow_makeup', 'ALTER TABLE attendance_policy ADD COLUMN allow_makeup INTEGER NOT NULL DEFAULT 0');
migCol('attendance_policy', 'makeup_minutes', 'ALTER TABLE attendance_policy ADD COLUMN makeup_minutes INTEGER NOT NULL DEFAULT 60');
migCol('team_message', 'attachments', "ALTER TABLE team_message ADD COLUMN attachments TEXT DEFAULT '[]'");
migCol('team_message', 'chat_group_id', 'ALTER TABLE team_message ADD COLUMN chat_group_id INTEGER'); // 群聊归属（多群聊功能）
db.exec("CREATE INDEX IF NOT EXISTS idx_message_group ON team_message(chat_group_id, id);"); // 旧库补列后再建索引
db.exec(`CREATE TABLE IF NOT EXISTS team_department (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES team(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  leader_user_id INTEGER REFERENCES user(id) ON DELETE SET NULL,
  color TEXT NOT NULL DEFAULT '#285fc7',
  sort_order INTEGER NOT NULL DEFAULT 0,
  create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(team_id, name)
)`);
migCol('team_member', 'department_id', 'ALTER TABLE team_member ADD COLUMN department_id INTEGER REFERENCES team_department(id) ON DELETE SET NULL');
migCol('team_task', 'department_id', 'ALTER TABLE team_task ADD COLUMN department_id INTEGER REFERENCES team_department(id) ON DELETE SET NULL');
db.exec('CREATE INDEX IF NOT EXISTS idx_team_department_team ON team_department(team_id, sort_order, id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_team_member_department ON team_member(department_id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_team_task_department ON team_task(department_id)');

// 轻量回填：把常见“xx组”角色映射成部门，但保留原角色和权限不变。
const DEPT_COLORS = ['#285fc7', '#16836b', '#d57a16', '#c84b45', '#5b6f91', '#7c5bb3'];
for (const team of db.prepare('SELECT id FROM team').all()) {
  const deptRoles = db.prepare(
    "SELECT id, name FROM team_role WHERE team_id = ? AND name <> '组员' AND (name LIKE '%组' OR name IN ('项目管理','机械','电控','视觉','算法','运营','硬件','软件')) ORDER BY level DESC, id"
  ).all(team.id);
  deptRoles.forEach((role, index) => {
    db.prepare(
      'INSERT OR IGNORE INTO team_department (team_id, name, color, sort_order) VALUES (?,?,?,?)'
    ).run(team.id, role.name, DEPT_COLORS[index % DEPT_COLORS.length], index);
    const dept = db.prepare('SELECT id FROM team_department WHERE team_id = ? AND name = ?').get(team.id, role.name);
    if (dept) {
      db.prepare(
        `UPDATE team_member SET department_id = ?
         WHERE team_id = ? AND department_id IS NULL
           AND user_id IN (SELECT user_id FROM team_member_role WHERE team_id = ? AND role_id = ?)`
      ).run(dept.id, team.id, team.id, role.id);
    }
  });
}
migCol('user_study', 'user_id', 'ALTER TABLE user_study ADD COLUMN user_id INTEGER');
migCol('user', 'email', 'ALTER TABLE user ADD COLUMN email TEXT'); // SQLite 不支持 ADD COLUMN UNIQUE，唯一性用索引保证
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_user_email ON user(email)');
migCol('user', 'avatar', 'ALTER TABLE user ADD COLUMN avatar TEXT'); // 头像 dataURL（feedback 表靠 schema.sql IF NOT EXISTS，无需迁移）
migCol('user', 'status', 'ALTER TABLE user ADD COLUMN status INTEGER DEFAULT 0'); // 0=正常 1=封禁 2=禁言（后台管理）
migCol('user', 'is_ghost', 'ALTER TABLE user ADD COLUMN is_ghost INTEGER DEFAULT 0'); // 幽灵模式（秘密通道，仅幽灵可见内容）
migCol('user', 'admin_perms', "ALTER TABLE user ADD COLUMN admin_perms TEXT DEFAULT ''"); // 管理员模块权限 JSON（空=超管全权，非空=受限管理员）
migCol('share_post', 'is_ghost', 'ALTER TABLE share_post ADD COLUMN is_ghost INTEGER DEFAULT 0'); // 1=幽灵帖（仅幽灵用户可见）
migCol('expense_member', 'is_owner', 'ALTER TABLE expense_member ADD COLUMN is_owner INTEGER DEFAULT 0'); // 1=负责人本人的队员身份（登录占用、不可被队员认领）
migCol('expense_project', 'allow_member_teams', 'ALTER TABLE expense_project ADD COLUMN allow_member_teams INTEGER NOT NULL DEFAULT 0');
migCol('expense_project', 'template_json', "ALTER TABLE expense_project ADD COLUMN template_json TEXT NOT NULL DEFAULT ''");
migCol('expense_team', 'leader_user_id', 'ALTER TABLE expense_team ADD COLUMN leader_user_id INTEGER');
migCol('expense_team', 'leader_name', "ALTER TABLE expense_team ADD COLUMN leader_name TEXT NOT NULL DEFAULT ''");
db.exec(`CREATE TABLE IF NOT EXISTS expense_project_manager (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES expense_project(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  add_by INTEGER NOT NULL,
  create_time TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE(project_id, user_id)
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_expense_manager_p ON expense_project_manager(project_id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_expense_manager_u ON expense_project_manager(user_id)');
db.exec(`UPDATE expense_team
  SET leader_user_id = (SELECT p.owner FROM expense_project p WHERE p.id = expense_team.project_id),
      leader_name = COALESCE((SELECT COALESCE(NULLIF(u.real_name,''), NULLIF(u.nickname,''), u.username, '')
                              FROM expense_project p JOIN user u ON u.id = CAST(p.owner AS INTEGER)
                              WHERE p.id = expense_team.project_id), '')
  WHERE leader_user_id IS NULL`);
migCol('user_resource', 'share_token', 'ALTER TABLE user_resource ADD COLUMN share_token TEXT'); // 公开分享 token（引用功能：可撤销下载链接）
migCol('user_resource', 'feishu_token', 'ALTER TABLE user_resource ADD COLUMN feishu_token TEXT'); // 飞书分享：云盘 file_token（撤销分享时删除飞书文件）
migCol('team_file', 'resource_ref', 'ALTER TABLE team_file ADD COLUMN resource_ref INTEGER'); // 引用型文件：指向 user_resource.id（data 为空）
migCol('team_file', 'external_url', "ALTER TABLE team_file ADD COLUMN external_url TEXT NOT NULL DEFAULT ''"); // 外部链接引用：飞书文档/云盘文件等
migCol('share_post', 'gitee_repo', "ALTER TABLE share_post ADD COLUMN gitee_repo TEXT DEFAULT ''"); // Gitee 仓库 owner/repo（空=非仓库帖）
migCol('share_post', 'gitee_ref', "ALTER TABLE share_post ADD COLUMN gitee_ref TEXT DEFAULT ''");   // Gitee 分支/标签/sha
migCol('user', 'password_set', 'ALTER TABLE user ADD COLUMN password_set INTEGER NOT NULL DEFAULT 1'); // 0=初始密码待修改
migCol('user', 'phone', "ALTER TABLE user ADD COLUMN phone TEXT DEFAULT ''");                          // 手机号（部分唯一索引）
migCol('user', 'phone_verified', 'ALTER TABLE user ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0'); // 预留：SMS 验证
migCol('share_post', 'slug', "ALTER TABLE share_post ADD COLUMN slug TEXT DEFAULT ''");                // GitHub 风路径名
migCol('share_post', 'is_public', 'ALTER TABLE share_post ADD COLUMN is_public INTEGER NOT NULL DEFAULT 1'); // 1=开源
migCol('user', 'real_name', "ALTER TABLE user ADD COLUMN real_name TEXT NOT NULL DEFAULT ''");         // 真实姓名（三模块实名门禁）
migCol('honor', 'prize_rank', "ALTER TABLE honor ADD COLUMN prize_rank TEXT DEFAULT ''");              // 荣誉墙：奖等（特等/一/二/三等奖…）
migCol('honor', 'comp_id', 'ALTER TABLE honor ADD COLUMN comp_id INTEGER');                            // 荣誉墙：赛项→competition.id（无外键，同 team_plan）
migCol('honor', 'event_name', "ALTER TABLE honor ADD COLUMN event_name TEXT DEFAULT ''");              // 荣誉墙：赛项名快照（库选/手填统一展示）
const honorHadShowOnWall = db.prepare('PRAGMA table_info(honor)').all().some((c) => c.name === 'show_on_wall');
migCol('honor', 'competition_year', "ALTER TABLE honor ADD COLUMN competition_year TEXT DEFAULT ''");
migCol('honor', 'award_category', "ALTER TABLE honor ADD COLUMN award_category TEXT DEFAULT '个人'");
migCol('honor', 'project_name', "ALTER TABLE honor ADD COLUMN project_name TEXT DEFAULT ''");
migCol('honor', 'issuing_org', "ALTER TABLE honor ADD COLUMN issuing_org TEXT DEFAULT ''");
migCol('honor', 'certificate_no', "ALTER TABLE honor ADD COLUMN certificate_no TEXT DEFAULT ''");
migCol('honor', 'team_id', 'ALTER TABLE honor ADD COLUMN team_id INTEGER');
migCol('honor', 'team_name', "ALTER TABLE honor ADD COLUMN team_name TEXT DEFAULT ''");
migCol('honor', 'show_on_wall', 'ALTER TABLE honor ADD COLUMN show_on_wall INTEGER DEFAULT 1');
migCol('honor', 'verification_status', "ALTER TABLE honor ADD COLUMN verification_status TEXT DEFAULT 'verified'");
migCol('honor', 'created_by', 'ALTER TABLE honor ADD COLUMN created_by INTEGER');
if (!honorHadShowOnWall) {
  db.exec('UPDATE honor SET show_on_wall = is_active');
}
db.exec(`UPDATE honor
  SET created_by = COALESCE(created_by, admin_id),
      competition_year = CASE
        WHEN COALESCE(competition_year, '') = '' AND award_date GLOB '[0-9][0-9][0-9][0-9]*'
          THEN substr(award_date, 1, 4)
        ELSE COALESCE(competition_year, '')
      END,
      verification_status = COALESCE(NULLIF(verification_status, ''), 'verified')`);
db.exec(`CREATE TABLE IF NOT EXISTS honor_member (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  honor_id INTEGER NOT NULL REFERENCES honor(id) ON DELETE CASCADE,
  user_id INTEGER,
  name TEXT NOT NULL,
  member_role TEXT DEFAULT '成员',
  sort_order INTEGER DEFAULT 0,
  create_time DATETIME DEFAULT CURRENT_TIMESTAMP
)`);
db.exec(`CREATE TABLE IF NOT EXISTS honor_file (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  honor_id INTEGER NOT NULL REFERENCES honor(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'certificate',
  orig_name TEXT NOT NULL DEFAULT '',
  store_name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  create_time DATETIME DEFAULT CURRENT_TIMESTAMP
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_honor_member_h ON honor_member(honor_id, sort_order, id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_honor_member_name ON honor_member(name)');
db.exec('CREATE INDEX IF NOT EXISTS idx_honor_file_h ON honor_file(honor_id, sort_order, id)');
db.exec(`INSERT INTO honor_member (honor_id, name, member_role, sort_order)
  SELECT h.id, trim(h.winner), '获奖者', 0
  FROM honor h
  WHERE trim(COALESCE(h.winner, '')) <> ''
    AND NOT EXISTS (SELECT 1 FROM honor_member m WHERE m.honor_id = h.id)`);
migCol('user', 'student_no', "ALTER TABLE user ADD COLUMN student_no TEXT NOT NULL DEFAULT ''");       // 学号（实验室借用登记）
migCol('booking_resource', 'image', "ALTER TABLE booking_resource ADD COLUMN image TEXT DEFAULT ''");   // 物品图片 dataURL
migCol('booking_resource', 'damaged_qty', 'ALTER TABLE booking_resource ADD COLUMN damaged_qty INTEGER NOT NULL DEFAULT 0'); // 物品损坏数
migCol('booking', 'booker_student_no', "ALTER TABLE booking ADD COLUMN booker_student_no TEXT NOT NULL DEFAULT ''"); // 学号快照
migCol('booking', 'item_name', "ALTER TABLE booking ADD COLUMN item_name TEXT DEFAULT ''");   // 借用登记：所借物品名称 / 教室编号
migCol('booking', 'item_image', "ALTER TABLE booking ADD COLUMN item_image TEXT DEFAULT ''"); // 借用登记：照片 dataURL
migCol('booking', 'item_thumb', "ALTER TABLE booking ADD COLUMN item_thumb TEXT DEFAULT ''"); // 借用登记：照片缩略图（列表用）
migCol('booking', 'item_kind', "ALTER TABLE booking ADD COLUMN item_kind TEXT DEFAULT ''");   // 借用登记类型：device / room
migCol('booking', 'return_image', "ALTER TABLE booking ADD COLUMN return_image TEXT DEFAULT ''");
migCol('booking', 'return_thumb', "ALTER TABLE booking ADD COLUMN return_thumb TEXT DEFAULT ''");
migCol('booking', 'return_time', 'ALTER TABLE booking ADD COLUMN return_time TEXT');
migCol('booking', 'return_by_id', 'ALTER TABLE booking ADD COLUMN return_by_id INTEGER');
migCol('booking', 'return_by_name', "ALTER TABLE booking ADD COLUMN return_by_name TEXT DEFAULT ''");
migCol('booking', 'use_mode', "ALTER TABLE booking ADD COLUMN use_mode TEXT NOT NULL DEFAULT 'scheduled'");
migCol('booking', 'guest_session_token', 'ALTER TABLE booking ADD COLUMN guest_session_token TEXT');
migCol('booking', 'guest_phone', "ALTER TABLE booking ADD COLUMN guest_phone TEXT DEFAULT ''");
migCol('booking', 'guest_org', "ALTER TABLE booking ADD COLUMN guest_org TEXT DEFAULT ''");
migCol('booking', 'guest_ip', "ALTER TABLE booking ADD COLUMN guest_ip TEXT DEFAULT ''");
migCol('booking', 'guest_user_agent', "ALTER TABLE booking ADD COLUMN guest_user_agent TEXT DEFAULT ''");
migCol('booking', 'guest_expire_time', 'ALTER TABLE booking ADD COLUMN guest_expire_time TEXT');
migCol('booking_resource', 'is_carrier', "ALTER TABLE booking_resource ADD COLUMN is_carrier INTEGER NOT NULL DEFAULT 0"); // 借用登记占位资源
migCol('booking_resource', 'usage_kind', "ALTER TABLE booking_resource ADD COLUMN usage_kind TEXT NOT NULL DEFAULT 'tool'");
migCol('booking_resource', 'allow_temporary', 'ALTER TABLE booking_resource ADD COLUMN allow_temporary INTEGER NOT NULL DEFAULT 1');
migCol('booking_resource', 'consumed_qty', 'ALTER TABLE booking_resource ADD COLUMN consumed_qty INTEGER NOT NULL DEFAULT 0');
migCol('booking_resource', 'public_qr_token', 'ALTER TABLE booking_resource ADD COLUMN public_qr_token TEXT');
migCol('booking_resource', 'public_use_enabled', 'ALTER TABLE booking_resource ADD COLUMN public_use_enabled INTEGER NOT NULL DEFAULT 0');
migCol('booking_resource', 'public_form_fields', "ALTER TABLE booking_resource ADD COLUMN public_form_fields TEXT NOT NULL DEFAULT '[]'");
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_bk_resource_public_token ON booking_resource(public_qr_token) WHERE public_qr_token IS NOT NULL');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_bk_booking_guest_token ON booking(guest_session_token) WHERE guest_session_token IS NOT NULL');
db.exec("UPDATE booking_resource SET is_carrier = 1 WHERE name = '借用登记' AND is_carrier = 0"); // 老库按名占位资源一次性回填
migCol('booking_resource', 'group_name', "ALTER TABLE booking_resource ADD COLUMN group_name TEXT NOT NULL DEFAULT ''"); // 表格导入分组（工作表名），空=未分组
// 项目协同负责人关联表（新库 schema.sql 已含，老库此处补建；IF NOT EXISTS 幂等）
db.exec(`CREATE TABLE IF NOT EXISTS booking_project_manager (
  project_id INTEGER NOT NULL REFERENCES booking_project(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  add_time   TEXT DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (project_id, user_id)
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_bk_pm_user ON booking_project_manager(user_id)');

// 一次性表重建：唯一约束由 (project_id, name) 放宽为 (project_id, group_name, name)，
// 支持不同工作表（房间）下的同名设备。SQLite 无法直接改表约束：显式带 id 搬运，
// 保证 booking 外键引用不断，重建后用 foreign_key_check 复检。新库 schema.sql 已是新约束，守卫直接跳过。
{
  const brDdl = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'booking_resource'").get()?.sql || '';
  if (/UNIQUE\s*\(\s*project_id\s*,\s*name\s*\)/i.test(brDdl)) {
    db.exec('PRAGMA foreign_keys = OFF;'); // 连接级 PRAGMA 不能在事务内切换，必须先关再开事务
    try {
      db.exec('BEGIN;');
      db.exec(`CREATE TABLE booking_resource_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id   INTEGER NOT NULL REFERENCES booking_project(id) ON DELETE RESTRICT,
        kind         TEXT NOT NULL,
        is_space     INTEGER NOT NULL DEFAULT 0,
        name         TEXT NOT NULL,
        spec         TEXT DEFAULT '',
        location     TEXT DEFAULT '',
        group_name   TEXT NOT NULL DEFAULT '',
        capacity     INTEGER,
        quantity     INTEGER NOT NULL DEFAULT 1,
        unit         TEXT DEFAULT '',
        params       TEXT NOT NULL DEFAULT '{}',
        image        TEXT DEFAULT '',
        damaged_qty  INTEGER NOT NULL DEFAULT 0,
        usage_kind   TEXT NOT NULL DEFAULT 'tool',
        allow_temporary INTEGER NOT NULL DEFAULT 1,
        consumed_qty INTEGER NOT NULL DEFAULT 0,
        public_qr_token TEXT,
        public_use_enabled INTEGER NOT NULL DEFAULT 0,
        public_form_fields TEXT NOT NULL DEFAULT '[]',
        approve_mode TEXT NOT NULL DEFAULT 'approval',
        status       TEXT NOT NULL DEFAULT 'active',
        is_carrier   INTEGER NOT NULL DEFAULT 0,
        created_by   INTEGER REFERENCES user(id) ON DELETE SET NULL,
        create_time  TEXT DEFAULT (datetime('now','localtime')),
        update_time  TEXT DEFAULT (datetime('now','localtime')),
        UNIQUE (project_id, group_name, name)
      );`);
      db.exec(`INSERT INTO booking_resource_new
        (id, project_id, kind, is_space, name, spec, location, group_name, capacity, quantity, unit, params, image, damaged_qty, usage_kind, allow_temporary, consumed_qty, public_qr_token, public_use_enabled, public_form_fields, approve_mode, status, is_carrier, created_by, create_time, update_time)
        SELECT id, project_id, kind, is_space, name, spec, location, group_name, capacity, quantity, unit, params, image, damaged_qty, usage_kind, allow_temporary, consumed_qty, public_qr_token, public_use_enabled, public_form_fields, approve_mode, status, is_carrier, created_by, create_time, update_time
        FROM booking_resource;`);
      db.exec('DROP TABLE booking_resource;');
      db.exec('ALTER TABLE booking_resource_new RENAME TO booking_resource;');
      db.exec('CREATE INDEX IF NOT EXISTS idx_bk_resource_pstatus ON booking_resource(project_id, status);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_bk_resource_pkind ON booking_resource(project_id, kind);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_bk_resource_pgroup ON booking_resource(project_id, group_name);');
      db.exec('COMMIT;');
    } catch (e) {
      try { db.exec('ROLLBACK;'); } catch { /* 事务已结束 */ }
      throw e;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
    const fkIssues = db.prepare('PRAGMA foreign_key_check').all();
    if (fkIssues.length) throw new Error('booking_resource 分组迁移外键复检失败：' + JSON.stringify(fkIssues));
  }
}
db.exec('CREATE INDEX IF NOT EXISTS idx_bk_resource_pgroup ON booking_resource(project_id, group_name);'); // 分组索引（老库补列后建，新库 schema 已含列）
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_bk_resource_public_token ON booking_resource(public_qr_token) WHERE public_qr_token IS NOT NULL');
migCol('announcement', 'popup', 'ALTER TABLE announcement ADD COLUMN popup INTEGER NOT NULL DEFAULT 0'); // 公告弹窗强提醒（更新/维护通告）

// ---- user_version 闸门：只对「升级前的老库」执行一次的存量数据回填 ----
// 新库（schema 直接建成新结构、零行）同样过一遍但 0 行受影响，随即落版本号。
const INITIAL_PASSWORD = process.env.INITIAL_PASSWORD || 'gkjsdh123';
let userVer = Number(db.prepare('PRAGMA user_version').get().user_version || 0);
if (userVer < 1) {
  // ① 全部存量用户：无法从 scrypt 哈希区分「随机密码/真实密码」（已与用户确认口径），
  //    统一重置为初始密码并标记待修改；逐人独立 salt（与 middleware.hashPassword 同格式 salt$hash）。
  const users = db.prepare('SELECT id FROM user').all();
  const updPw = db.prepare('UPDATE user SET password_hash = ?, password_set = 0 WHERE id = ?');
  const insNotice = db.prepare(
    `INSERT INTO personal_notice (user_id, type, title, content, link)
     VALUES (?, 'password_init', ?, ?, ?)`
  );
  for (const u of users) {
    const salt = randomBytes(16).toString('hex');
    updPw.run(`${salt}$${scryptSync(INITIAL_PASSWORD, salt, 64).toString('hex')}`, u.id);
    insNotice.run(
      u.id,
      '【重要】请尽快修改初始密码',
      `系统已为您的账号设置统一初始密码 ${INITIAL_PASSWORD}，为保障账号安全，请通过「邮箱验证码」修改为本人的密码。`,
      '/account-security'
    );
  }
  // ② 存量帖子 slug 回填（同用户内由标题去重；新发帖由路由保证非空）
  for (const p of db.prepare('SELECT id, user_id, title FROM share_post ORDER BY user_id, id').all()) {
    if (p.slug) continue;
    db.prepare('UPDATE share_post SET slug = ? WHERE id = ?')
      .run(uniquePostSlug(db, p.user_id, p.title, p.id), p.id);
  }
  db.exec('PRAGMA user_version = 1;');
  userVer = 1;
  if (users.length) console.log(`🔐 存量账号初始密码回填完成：${users.length} 位用户已置为初始密码并收到个人公告`);
}

if (userVer < 2) {
  // 资源预约：资源五分类（道具/器材/器械/实验室/教室）简化为两类 item/space。
  // 老库可能早于预约模块，先探测表存在；is_space 已独立保存，直接按老 kind 映射。
  const hasBookingResource = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'booking_resource'")
    .get();
  if (hasBookingResource) {
    const r1 = db.prepare("UPDATE booking_resource SET kind = 'space' WHERE kind IN ('lab', 'classroom')").run();
    const r2 = db.prepare("UPDATE booking_resource SET kind = 'item' WHERE kind IN ('prop', 'equipment', 'instrument')").run();
    if (r1.changes + r2.changes) {
      console.log(`🏢 资源分类迁移完成：${r1.changes} 条空间资源、${r2.changes} 条物品资源已归入新两类`);
    }
  }
  db.exec('PRAGMA user_version = 2;');
  userVer = 2;
}

if (userVer < 3) {
  // 强制实名：给所有未实名（real_name=''）用户补发一条 personal_notice（铃铛自动计入）。
  // user_version 闸门保证整段只执行一次；NOT EXISTS 仅作防御性幂等。
  const missing = db.prepare("SELECT id FROM user WHERE COALESCE(real_name, '') = ''").all();
  const insRealNameNotice = db.prepare(
    `INSERT INTO personal_notice (user_id, type, title, content, link)
       SELECT ?, 'realname_required', ?, ?, ?
       WHERE NOT EXISTS (
         SELECT 1 FROM personal_notice WHERE user_id = ? AND type = 'realname_required' AND is_read = 0
       )`
  );
  for (const u of missing) {
    insRealNameNotice.run(
      u.id,
      '【重要】请完成实名认证',
      '资源预约、经费报销、物料采购需填写真实姓名后才能使用，请在账号安全页完成实名认证。',
      '/account-security',
      u.id
    );
  }
  db.exec('PRAGMA user_version = 3;');
  userVer = 3;
  if (missing.length) console.log(`🪪 实名提醒公告补发完成：${missing.length} 位未实名用户已收到个人公告`);
}

// 兜底：任何漏网的空 slug（正常不会有——发帖即生成；迁移后从备份恢复等边缘情况自愈）
for (const p of db.prepare("SELECT id, user_id, title FROM share_post WHERE slug = '' ORDER BY id").all()) {
  db.prepare('UPDATE share_post SET slug = ? WHERE id = ?')
    .run(uniquePostSlug(db, p.user_id, p.title, p.id), p.id);
}

// 唯一索引必须在 slug 回填之后建：老库所有行初始 slug='' 会直接撞唯一约束
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_user_phone ON user(phone) WHERE phone != ''");
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_share_post_owner_slug ON share_post(user_id, slug)');

// 飞书绑定表 v2：站级单绑定(id=1) → 每用户绑定(user_id 主键，一飞书账号可绑多个网页账号)
// 老库旧表作废重建（旧数据仅一个测试绑定，需重新授权一次）；新库 schema.sql 已建新表，此处跳过
const bindCols = db.prepare('PRAGMA table_info(feishu_bind)').all();
if (bindCols.length && !bindCols.some((c) => c.name === 'user_id')) {
  db.exec('DROP TABLE feishu_bind');
  db.exec(`CREATE TABLE feishu_bind (
    user_id INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
    open_id TEXT NOT NULL,
    user_name TEXT DEFAULT '',
    avatar_url TEXT DEFAULT '',
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    access_exp INTEGER NOT NULL,
    refresh_exp INTEGER NOT NULL DEFAULT 0,
    create_time TEXT DEFAULT (datetime('now','localtime')),
    update_time TEXT DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_feishu_bind_open ON feishu_bind(open_id);`);
}

// 成员多角色桥表：新库 schema.sql 已建；老库手动建表 + 从 team_member.role_id 搬迁存量角色
const hasTMR = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='team_member_role'").get();
if (!hasTMR) {
  db.exec(`CREATE TABLE IF NOT EXISTS team_member_role (
    team_id INTEGER NOT NULL REFERENCES team(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,
    role_id INTEGER NOT NULL REFERENCES team_role(id) ON DELETE CASCADE,
    PRIMARY KEY(team_id, user_id, role_id))`);
}
db.prepare(
  'INSERT OR IGNORE INTO team_member_role (team_id, user_id, role_id) SELECT team_id, user_id, role_id FROM team_member WHERE role_id IS NOT NULL'
).run();

// 报销行表 v2：team_id 放开可空（NULL = 全项目统一支付行，不属任何队伍）。SQLite 不能原地去 NOT NULL
// → 关 FK 后建 v2 拷数据 → drop 旧表 → rename；索引随 DROP 消失，这里重建（新库 schema.sql 已含新定义，跳过）
const erCols = db.prepare('PRAGMA table_info(expense_row)').all();
if (erCols.length && erCols.some((c) => c.name === 'team_id' && c.notnull === 1)) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec(`BEGIN;
    CREATE TABLE expense_row_v2 (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id  INTEGER NOT NULL REFERENCES expense_project(id) ON DELETE CASCADE,
      team_id     INTEGER REFERENCES expense_team(id) ON DELETE CASCADE,
      category    TEXT NOT NULL, owner_name TEXT NOT NULL, data TEXT NOT NULL,
      create_time TEXT DEFAULT (datetime('now','localtime')),
      update_time TEXT DEFAULT (datetime('now','localtime'))
    );
    INSERT INTO expense_row_v2 (id, project_id, team_id, category, owner_name, data, create_time, update_time)
      SELECT id, project_id, team_id, category, owner_name, data, create_time, update_time FROM expense_row;
    DROP TABLE expense_row;
    ALTER TABLE expense_row_v2 RENAME TO expense_row;
    COMMIT;`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_expense_row_p ON expense_row(project_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_expense_row_team ON expense_row(team_id);');
  db.exec('PRAGMA foreign_keys = ON;');
}

// 报销附件表 v3：去掉 UNIQUE(row_id, slot) —— 统一支付行（team_id 空=全项目统一支付区/⑥零散票据，或
// 统一支付范围非空）每槽可存多份附件（同槽多份独立管理、只增不替，配额兜底）；"单人行每槽一份、重传=替换"
// 改为路由层约束。SQLite 不能原地去约束 → 关 FK 重建（同 v2 手法）；新库 schema.sql 已无该约束（无 autoindex）则跳过
const attAuto = db.prepare("PRAGMA index_list('expense_attach')").all();
if (attAuto.some((x) => x.origin === 'u')) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec(`BEGIN;
    CREATE TABLE expense_attach_v3 (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id  INTEGER NOT NULL REFERENCES expense_project(id) ON DELETE CASCADE,
      row_id      INTEGER NOT NULL REFERENCES expense_row(id) ON DELETE CASCADE,
      slot        TEXT NOT NULL,
      orig_name   TEXT NOT NULL, store_name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
      create_time TEXT DEFAULT (datetime('now','localtime'))
    );
    INSERT INTO expense_attach_v3 (id, project_id, row_id, slot, orig_name, store_name, mime, size, create_time)
      SELECT id, project_id, row_id, slot, orig_name, store_name, mime, size, create_time FROM expense_attach;
    DROP TABLE expense_attach;
    ALTER TABLE expense_attach_v3 RENAME TO expense_attach;
    COMMIT;`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_expense_attach_p ON expense_attach(project_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_expense_attach_r ON expense_attach(row_id);');
  db.exec('PRAGMA foreign_keys = ON;');
}

// ---- 微信小程序：user 表加 openid 列（新库 schema.sql 已含；部分唯一索引允许多个 NULL）----
migCol('user', 'wechat_openid', 'ALTER TABLE user ADD COLUMN wechat_openid TEXT');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_user_wechat_openid ON user(wechat_openid) WHERE wechat_openid IS NOT NULL;');

// ---- 个性化主题：user.theme 存 JSON（预设/自定义主色/壁纸文件名/壁纸浓度）----
migCol('user', 'theme', "ALTER TABLE user ADD COLUMN theme TEXT DEFAULT ''");

// ---- 小组多群聊：为存量小组补默认公开群「小组讨论」，全员入群，历史消息回填（幂等；新组由建组事务直接建）----
for (const t0 of db.prepare('SELECT id, owner_id FROM team').all()) {
  if (db.prepare('SELECT id FROM team_chat_group WHERE team_id = ? LIMIT 1').get(t0.id)) continue;
  db.exec('BEGIN');
  try {
    const rr = db.prepare("INSERT INTO team_chat_group (team_id, name, owner_id, visibility) VALUES (?, '小组讨论', ?, 'public')")
      .run(t0.id, t0.owner_id);
    const gid = Number(rr.lastInsertRowid);
    db.prepare('INSERT OR IGNORE INTO team_chat_group_member (group_id, user_id) SELECT ?, user_id FROM team_member WHERE team_id = ?')
      .run(gid, t0.id);
    db.prepare('UPDATE team_message SET chat_group_id = ? WHERE team_id = ? AND chat_group_id IS NULL').run(gid, t0.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ---- 用户主页评论：新表（schema.sql 表61 已同步；旧库启动时幂等补建，索引随表一起 IF NOT EXISTS）----
db.exec(`CREATE TABLE IF NOT EXISTS profile_comment (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id  INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  content     TEXT NOT NULL,
  create_time DATETIME DEFAULT CURRENT_TIMESTAMP
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_profile_comment ON profile_comment(profile_id);');

export default db;export { DB_PATH };
