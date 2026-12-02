# 微信小程序订阅消息配置指南

小程序的消息推送走微信「订阅消息」：用户在点击动作里授权一次，后端就能在业务事件发生时下发一条微信服务通知（即使小程序已关闭）。
本项目覆盖 3 类通知，各对应一个公共模板：

| 模板 key | 用途 | 触发点 | 环境变量 |
| --- | --- | --- | --- |
| `booking` | 预约待审批 / 已确认 / 已通过 / 已驳回 / 已取消 | 资源预约提交与审批 | `WECHAT_TPL_BOOKING` |
| `checkin` | 打卡即将截止 / 已过期未提交 | 定时提醒（每 10 分钟扫描） | `WECHAT_TPL_CHECKIN` |
| `team` | 被拉入小组 / 请假审批结果 | 入组、请假提交与审批 | `WECHAT_TPL_TEAM` |

> 一次授权 = 一次下发。小程序上报授权后后端按模板累计额度，每次成功下发扣 1 条。

## 1. 公众平台选模板

1. 登录 [微信公众平台](https://mp.weixin.qq.com) → 选用小程序账号。
2. 左侧「功能」→「订阅消息」（若未开通先点开通）。
3. 进入「公共模板库」，分别选用：
   - 与「预约成功/预约结果」相关的模板 → 记下模板 ID
   - 与「日程提醒/打卡提醒」相关的模板 → 记下模板 ID
   - 与「团队/群通知/审批结果」相关的模板 → 记下模板 ID
4. 选用模板时勾选关键词，按下面三组选（模板库里名称可能略有差异，含义对应即可）：

| 模板 key | 建议勾选的关键词（按顺序） |
| --- | --- |
| `booking` | 项目名称 / 预约时间 / 预约状态 / 备注 |
| `checkin` | 任务名称 / 截止时间 / 温馨提示（说明） |
| `team` | 通知标题 / 通知内容 / 通知状态 |

5. 在「我的模板 → 详情 → 详细内容」里能看到每个关键词对应的**字段 ID**（如 `thing1`、`time2`、`phrase3`、`character_string4`），记下它们。

后端默认字段 ID 如下；如果实际模板的字段 ID 不同，用 `.env` 里的 `*_FIELDS` 覆盖，**不用改代码**：

| 模板 key | 环境变量 | 默认值（顺序固定） |
| --- | --- | --- |
| `booking` | `WECHAT_TPL_BOOKING_FIELDS` | `thing1,time2,phrase3,thing4`（项目、时间、状态、备注） |
| `checkin` | `WECHAT_TPL_CHECKIN_FIELDS` | `thing1,time2,thing3`（任务、截止时间、说明） |
| `team` | `WECHAT_TPL_TEAM_FIELDS` | `thing1,thing2,phrase3`（标题、详情、状态） |

> 字段内容长度限制：`thing` 20 字、`phrase` 5 字、`time` 24 字、`name` 10 字、`character_string` 32 字；
> 代码会按字段类型自动截断/格式化（见 `backend/lib/wechatPush.js` 的 `fmtField`）。

## 2. 配置后端

编辑 `backend/.env`：

```dotenv
WECHAT_APPID=wxbc15a611e158f1e3
WECHAT_SECRET=你的AppSecret
WECHAT_TPL_BOOKING=预约模板ID
WECHAT_TPL_CHECKIN=打卡模板ID
WECHAT_TPL_TEAM=团队模板ID
WECHAT_TPL_BOOKING_FIELDS=thing1,time2,phrase3,thing4
WECHAT_TPL_CHECKIN_FIELDS=thing1,time2,thing3
WECHAT_TPL_TEAM_FIELDS=thing1,thing2,phrase3
```

- `AppSecret` 在公众平台「开发管理 → 开发设置」获取；只放服务端。
- 模板 ID 不是机密，会通过 `GET /api/auth/wechat-subscribe-config` 下发给小程序用于弹订阅窗。
- 改完 `.env` 后重启后端（`pm2 restart <name>` 或本地重启 `npm start`）。

## 3. 小程序侧行为

- 启动时 `App.vue` 预取模板 ID 并缓存 6 小时（订阅弹窗必须在点击手势里同步调用，不能现场等网络）。
- 「我的 → 消息通知」：一键请求 3 个模板授权。
- 提交预约时自动请求 `booking`；提交请假时自动请求 `team`；打卡页「开启微信打卡提醒」请求 `checkin`。
- 用户授权后小程序上报 `POST /api/auth/wechat-subscribe-grant`，后端按模板累计可下发次数。
- 业务通知产生时（personal_notice 插入成功后）异步下发，失败只打日志，绝不影响主流程。

## 4. 验证步骤

1. 后端启动日志无 `wechat-push` 报错；`curl https://你的域名/api/auth/wechat-subscribe-config` 返回三个非空模板 ID。
2. 小程序真机（体验版/开发版）→「我的 → 消息通知」→ 允许 3 个模板。
3. 查库确认额度：

```sql
SELECT template_key, remaining FROM wechat_subscription WHERE user_id = <你的用户ID>;
```

4. 用另一账号创建一条预约提交给该用户审批（或触发打卡提醒），确认：
   - 微信收到服务通知，点击能打开对应小程序页面；
   - 对应模板 `remaining` 减 1；
   - 后端无报错。

## 5. 常见错误码

| errcode | 含义 | 处理 |
| --- | --- | --- |
| `43101` | 用户拒收 / 无有效订阅 | 重新在小程序里授权 |
| `40003` | openid 无效 | 确认账号已绑定微信登录 |
| `47003` | 模板参数不合法 | 对照「我的模板」字段名与长度限制修 `TPL.data()` |
| `40001/42001` | access_token 失效 | 代码已自动强制刷新重试一次 |
| `-1` | 微信系统繁忙 | 稍后重试 |

## 6. 上线注意

- `miniprogram_state`：生产 `NODE_ENV=production` 时下发 `formal`；开发环境 `developer`（需对应版本可打开）。
- 订阅消息不占小程序会话，无需额外服务器域名。
- 用户长期不打开小程序时额度会累积上限 10 条（代码内 `QUOTA_CAP`），避免重复授权无限叠加。
