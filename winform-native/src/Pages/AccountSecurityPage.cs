using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AccountSecurityPage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly Func<string, Task> _navigate;
        private readonly FlowLayoutPanel _list;
        private readonly Label _status;
        private readonly Label _realNameValue;
        private readonly Label _passwordValue;
        private readonly Label _emailValue;
        private readonly Label _phoneValue;
        private readonly Label _githubValue;
        private readonly Label _feishuValue;
        private readonly ModernButton _githubAction;
        private readonly ModernButton _feishuAction;
        private readonly List<ModernButton> _authActions;
        private bool _githubConfigured;
        private bool _githubBound;
        private bool _feishuConfigured;
        private bool _feishuBound;

        public AccountSecurityPage(AppState state, Func<string, Task> navigate)
        {
            _state = state;
            _navigate = navigate;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 52, BackColor = Theme.Background };
            ModernButton back = new ModernButton
            {
                Text = "返回个人中心",
                Size = new Size(112, 34),
                Location = new Point(0, 8),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            back.Tag = back.BackColor;
            back.Click += async (s, e) => await _navigate("profile");
            header.Controls.Add(back);

            _list = new FlowLayoutPanel
            {
                Dock = DockStyle.Fill,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                AutoScroll = true,
                Padding = new Padding(0, 0, 4, 16),
                BackColor = Theme.Background
            };

            _realNameValue = ValueLabel();
            _passwordValue = ValueLabel();
            _emailValue = ValueLabel();
            _phoneValue = ValueLabel();
            _githubValue = ValueLabel();
            _feishuValue = ValueLabel();
            _authActions = new List<ModernButton>();

            ModernButton realNameAction = ActionButton("修改实名", false);
            _authActions.Add(realNameAction);
            realNameAction.Click += async (s, e) => await EditRealNameAsync();
            _list.Controls.Add(SecurityCard(
                "实名认证",
                "实名用于资源预约、采购申报等实名门禁。",
                _realNameValue,
                new Control[] { realNameAction }));

            ModernButton passwordAction = ActionButton("修改密码", false);
            _authActions.Add(passwordAction);
            passwordAction.Click += (s, e) => ChangePassword();
            _list.Controls.Add(SecurityCard(
                "登录密码",
                "修改后网站、小程序和桌面端立即使用新密码。",
                _passwordValue,
                new Control[] { passwordAction }));

            ModernButton emailAction = ActionButton("绑定 / 更换", false);
            _authActions.Add(emailAction);
            emailAction.Click += async (s, e) => await BindEmailAsync();
            _list.Controls.Add(SecurityCard(
                "邮箱",
                "邮箱用于验证码登录、接收通知和找回密码。",
                _emailValue,
                new Control[] { emailAction }));

            ModernButton phoneAction = ActionButton("绑定 / 更换", false);
            _authActions.Add(phoneAction);
            phoneAction.Click += async (s, e) => await BindPhoneAsync();
            _list.Controls.Add(SecurityCard(
                "手机号",
                "当前仅校验大陆手机号格式，保存后暂标记为未验证。",
                _phoneValue,
                new Control[] { phoneAction }));

            ModernButton githubRefresh = ActionButton("刷新", true);
            githubRefresh.Click += async (s, e) => await LoadGithubStatusAsync();
            _githubAction = ActionButton("绑定", false);
            _authActions.Add(_githubAction);
            _githubAction.Click += async (s, e) => await ToggleGithubAsync();
            _list.Controls.Add(SecurityCard(
                "GitHub 账号",
                "绑定后可使用 GitHub 一键登录，也可在账号安全页统一解绑。",
                _githubValue,
                new Control[] { githubRefresh, _githubAction }));

            ModernButton feishuRefresh = ActionButton("刷新", true);
            feishuRefresh.Click += async (s, e) => await LoadFeishuStatusAsync();
            _feishuAction = ActionButton("绑定", false);
            _authActions.Add(_feishuAction);
            _feishuAction.Click += async (s, e) => await ToggleFeishuAsync();
            _list.Controls.Add(SecurityCard(
                "飞书账号",
                "绑定后可将日程笔记、进度汇报和分享内容同步到飞书文档。",
                _feishuValue,
                new Control[] { feishuRefresh, _feishuAction }));

            _status = new Label
            {
                Dock = DockStyle.Bottom,
                Height = 28,
                Text = "账号安全信息加载中…",
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                TextAlign = ContentAlignment.MiddleLeft
            };

            Controls.Add(_list);
            Controls.Add(_status);
            Controls.Add(header);
            Resize += (s, e) => ResizeCards();
        }

        public async Task LoadAsync()
        {
            if (!_state.IsLoggedIn)
            {
                _realNameValue.Text = "未登录";
                _passwordValue.Text = "登录后查看";
                _emailValue.Text = "未登录";
                _phoneValue.Text = "未登录";
                _githubValue.Text = "登录后查看";
                _feishuValue.Text = "登录后查看";
                SetStatus("请先登录账号。", Theme.Danger);
                foreach (ModernButton action in _authActions) action.Enabled = false;
                return;
            }
            foreach (ModernButton action in _authActions) action.Enabled = true;
            SetStatus("正在同步账号安全信息…", Theme.Muted);
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/auth/me");
                Dictionary<string, object> user = JsonUtil.Dict(result, "user");
                if (user.Count > 0) ApplyUser(user);
                RefreshUserRows();
                await LoadOauthStatusesAsync();
                SetStatus("账号安全信息已同步 · " + DateTime.Now.ToString("HH:mm:ss"), Theme.Subtle);
            }
            catch (Exception ex)
            {
                SetStatus("加载失败：" + ex.Message, Theme.Danger);
            }
        }

        private async Task LoadOauthStatusesAsync()
        {
            await LoadGithubStatusAsync();
            await LoadFeishuStatusAsync();
        }

        private async Task LoadGithubStatusAsync()
        {
            if (!_state.IsLoggedIn) return;
            _githubValue.Text = "正在读取 GitHub 绑定状态…";
            _githubAction.Enabled = false;
            try
            {
                Dictionary<string, object> status = await _state.Api.GetObjectAsync("/github/oauth/status");
                _githubConfigured = JsonUtil.Bool(status, "configured");
                _githubBound = JsonUtil.Bool(status, "bound");
                string login = JsonUtil.Str(status, "login");
                _githubValue.Text = _githubBound
                    ? "已绑定" + (string.IsNullOrWhiteSpace(login) ? "" : "：@" + login)
                    : (_githubConfigured ? "未绑定" : "站点尚未配置 GitHub OAuth");
                _githubAction.Text = _githubBound ? "解绑" : (_githubConfigured ? "绑定" : "未配置");
                _githubAction.Enabled = _githubConfigured;
            }
            catch (Exception ex)
            {
                _githubValue.Text = "读取失败：" + UiText.Short(ex.Message, 50);
                _githubAction.Text = "重试";
                _githubAction.Enabled = true;
            }
        }

        private async Task LoadFeishuStatusAsync()
        {
            if (!_state.IsLoggedIn) return;
            _feishuValue.Text = "正在读取飞书绑定状态…";
            _feishuAction.Enabled = false;
            try
            {
                Dictionary<string, object> status = await _state.Api.GetObjectAsync("/feishu/oauth/status");
                _feishuConfigured = JsonUtil.Bool(status, "configured");
                _feishuBound = JsonUtil.Bool(status, "bound");
                string userName = JsonUtil.Str(status, "user_name");
                _feishuValue.Text = _feishuBound
                    ? "已绑定" + (string.IsNullOrWhiteSpace(userName) ? "" : "：" + userName)
                    : (_feishuConfigured ? "未绑定" : "站点尚未配置飞书 OAuth");
                _feishuAction.Text = _feishuBound ? "解绑" : (_feishuConfigured ? "绑定" : "未配置");
                _feishuAction.Enabled = _feishuConfigured;
            }
            catch (Exception ex)
            {
                _feishuValue.Text = "读取失败：" + UiText.Short(ex.Message, 50);
                _feishuAction.Text = "重试";
                _feishuAction.Enabled = true;
            }
        }

        private void RefreshUserRows()
        {
            Dictionary<string, object> user = _state.User ?? new Dictionary<string, object>();
            _realNameValue.Text = Empty(JsonUtil.Str(user, "real_name"), "未填写");
            _passwordValue.Text = JsonUtil.Bool(user, "password_set") ? "已设置独立密码" : "当前为初始密码，建议尽快修改";
            _emailValue.Text = Empty(JsonUtil.Str(user, "email"), "未绑定邮箱");
            _phoneValue.Text = Empty(JsonUtil.Str(user, "phone"), "未绑定手机号");
        }

        private async Task EditRealNameAsync()
        {
            string current = JsonUtil.Str(_state.User, "real_name");
            using (TextPromptDialog dialog = new TextPromptDialog(
                "修改实名认证",
                "真实姓名（保存后用于实名门禁）",
                string.IsNullOrWhiteSpace(current) ? "输入本人真实姓名" : current))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                if (string.IsNullOrWhiteSpace(dialog.Value))
                {
                    MessageBox.Show("真实姓名不能为空。", "需要姓名", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                try
                {
                    SetStatus("正在保存实名信息…", Theme.Muted);
                    Dictionary<string, object> result = await _state.Api.PutObjectAsync("/auth/real-name",
                        new Dictionary<string, object> { { "real_name", dialog.Value.Trim() } });
                    Dictionary<string, object> user = JsonUtil.Dict(result, "user");
                    if (user.Count > 0) ApplyUser(user);
                    RefreshUserRows();
                    SetStatus("实名信息已保存。", Theme.PrimaryDark);
                }
                catch (Exception ex)
                {
                    SetStatus("保存失败：" + ex.Message, Theme.Danger);
                }
            }
        }

        private async Task BindEmailAsync()
        {
            string current = JsonUtil.Str(_state.User, "email");
            using (BindEmailDialog dialog = new BindEmailDialog(_state, current))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                if (dialog.User != null && dialog.User.Count > 0) ApplyUser(dialog.User);
                RefreshUserRows();
                SetStatus("邮箱已更新。", Theme.PrimaryDark);
                await Task.Yield();
            }
        }

        private async Task BindPhoneAsync()
        {
            string current = JsonUtil.Str(_state.User, "phone");
            using (BindPhoneDialog dialog = new BindPhoneDialog(_state, current))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                if (dialog.User != null && dialog.User.Count > 0) ApplyUser(dialog.User);
                RefreshUserRows();
                SetStatus("手机号已更新。", Theme.PrimaryDark);
                await Task.Yield();
            }
        }

        private void ChangePassword()
        {
            using (ChangePasswordDialog dialog = new ChangePasswordDialog(_state))
                dialog.ShowDialog(FindForm());
            RefreshUserRows();
        }

        private async Task ToggleGithubAsync()
        {
            if (!_githubConfigured)
            {
                await LoadGithubStatusAsync();
                return;
            }
            if (!_githubBound)
            {
                using (GithubLoginForm dialog = new GithubLoginForm(_state, true))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK || !dialog.Bound) return;
                }
                await LoadGithubStatusAsync();
                SetStatus("GitHub 账号已绑定。", Theme.PrimaryDark);
                return;
            }
            if (MessageBox.Show("确定解绑当前 GitHub 账号？", "解绑 GitHub",
                MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                _githubAction.Enabled = false;
                await _state.Api.PostObjectAsync("/github/oauth/unbind", new Dictionary<string, object>());
                await LoadGithubStatusAsync();
                SetStatus("GitHub 账号已解绑。", Theme.PrimaryDark);
            }
            catch (Exception ex)
            {
                SetStatus("解绑失败：" + ex.Message, Theme.Danger);
                _githubAction.Enabled = true;
            }
        }

        private async Task ToggleFeishuAsync()
        {
            if (!_feishuConfigured)
            {
                await LoadFeishuStatusAsync();
                return;
            }
            if (!_feishuBound)
            {
                using (FeishuBindDialog dialog = new FeishuBindDialog(_state))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK || !dialog.Bound) return;
                }
                await LoadFeishuStatusAsync();
                SetStatus("飞书账号已绑定。", Theme.PrimaryDark);
                return;
            }
            if (MessageBox.Show("确定解绑当前飞书账号？", "解绑飞书",
                MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                _feishuAction.Enabled = false;
                await _state.Api.PostObjectAsync("/feishu/oauth/unbind", new Dictionary<string, object>());
                await LoadFeishuStatusAsync();
                SetStatus("飞书账号已解绑。", Theme.PrimaryDark);
            }
            catch (Exception ex)
            {
                SetStatus("解绑失败：" + ex.Message, Theme.Danger);
                _feishuAction.Enabled = true;
            }
        }

        private void ApplyUser(Dictionary<string, object> user)
        {
            _state.SetUser(user, _state.Teams);
            _state.SaveSession();
        }

        private RoundedPanel SecurityCard(string titleText, string description, Label value, Control[] actions)
        {
            RoundedPanel card = new RoundedPanel
            {
                Height = 124,
                Margin = new Padding(0, 0, 0, 12),
                Padding = new Padding(18),
                BorderColor = Theme.Border,
                BackColor = Theme.Surface
            };
            TableLayoutPanel layout = new TableLayoutPanel
            {
                Dock = DockStyle.Fill,
                ColumnCount = 2,
                RowCount = 1,
                BackColor = Color.Transparent
            };
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 72));
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 28));
            layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));

            Panel textHost = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Surface };
            Label title = new Label
            {
                Text = titleText,
                Font = Theme.Font(10.2F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(0, 0)
            };
            value.Dock = DockStyle.None;
            value.Location = new Point(0, 31);
            value.MaximumSize = new Size(620, 22);
            Label desc = new Label
            {
                Text = description,
                Font = Theme.Font(8.3F),
                ForeColor = Theme.Muted,
                AutoSize = false,
                Height = 32,
                Dock = DockStyle.Bottom
            };
            textHost.Controls.Add(value);
            textHost.Controls.Add(title);
            textHost.Controls.Add(desc);

            FlowLayoutPanel actionHost = new FlowLayoutPanel
            {
                Dock = DockStyle.Fill,
                FlowDirection = FlowDirection.RightToLeft,
                WrapContents = false,
                Padding = new Padding(0, 8, 0, 0),
                BackColor = Theme.Surface
            };
            if (actions != null)
            {
                foreach (Control action in actions) actionHost.Controls.Add(action);
            }
            layout.Controls.Add(textHost, 0, 0);
            layout.Controls.Add(actionHost, 1, 0);
            card.Controls.Add(layout);
            return card;
        }

        private static Label ValueLabel()
        {
            return new Label
            {
                Text = "读取中…",
                Font = Theme.Font(9F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                AutoEllipsis = true
            };
        }

        private static ModernButton ActionButton(string text, bool secondary)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(108, 34),
                Margin = new Padding(8, 0, 0, 0),
                BackColor = secondary ? Theme.Surface : Theme.Primary,
                ForeColor = secondary ? Theme.PrimaryDark : Color.White,
                HoverColor = secondary ? Theme.PrimarySoft : Theme.PrimaryDark,
                BorderColor = secondary ? Theme.Border : Color.Transparent
            };
            button.Tag = button.BackColor;
            return button;
        }

        private void ResizeCards()
        {
            if (_list == null) return;
            int width = Math.Max(680, _list.ClientSize.Width - (_list.VerticalScroll.Visible ? 24 : 8));
            foreach (Control control in _list.Controls) control.Width = width;
        }

        private void SetStatus(string text, Color color)
        {
            _status.Text = text;
            _status.ForeColor = color;
        }

        private static string Empty(string value, string fallback)
        {
            return string.IsNullOrWhiteSpace(value) ? fallback : value;
        }
    }
}
