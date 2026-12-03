using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ProfilePage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly Action _restartLogin;
        private readonly Func<string, Task> _navigate;
        private readonly AvatarCircle _avatar;
        private readonly Label _name;
        private readonly Label _account;
        private readonly Label _badge;
        private readonly Label _email;
        private readonly Label _realName;
        private readonly Label _studentNo;
        private readonly Label _teams;
        private readonly TextBox _nickname;
        private readonly TextBox _realNameInput;
        private readonly TextBox _studentNoInput;
        private readonly ModernButton _save;
        private readonly ModernButton _changePassword;
        private readonly ModernButton _accountSecurity;
        private readonly ModernButton _loginButton;
        private readonly Label _status;

        public ProfilePage(AppState state, Action restartLogin, Func<string, Task> navigate)
        {
            _state = state;
            _restartLogin = restartLogin;
            _navigate = navigate;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;
            AutoScroll = true;

            TableLayoutPanel root = new TableLayoutPanel
            {
                Dock = DockStyle.Top,
                Height = 790,
                ColumnCount = 2,
                RowCount = 2,
                BackColor = Theme.Background
            };
            root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 59));
            root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 41));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel profile = new RoundedPanel
            {
                Dock = DockStyle.Fill,
                Padding = new Padding(28),
                Margin = new Padding(0, 0, 14, 0)
            };
            Label profileTitle = SectionTitle("个人资料", 28, 24, 17F);
            Label profileSub = new Label
            {
                Text = "资料会同步到网站、小程序和项目小组。",
                AutoSize = true,
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                Location = new Point(30, 58)
            };
            _avatar = new AvatarCircle { Size = new Size(86, 86), Location = new Point(28, 94) };
            _name = new Label { Text = "游客", Font = Theme.Font(20F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(132, 96) };
            _account = new Label { Text = "未登录账号", Font = Theme.Font(9F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(134, 132) };
            _badge = new Label { Text = "游客模式", BackColor = Theme.AccentSoft, ForeColor = Theme.Accent, Font = Theme.Font(8F, FontStyle.Bold), AutoSize = true, Location = new Point(134, 156), Padding = new Padding(8, 4, 8, 4) };
            Label divider = new Label { BackColor = Theme.Border, Height = 1, Location = new Point(28, 206), Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right };
            profile.Resize += (s, e) => divider.Width = profile.ClientSize.Width - 56;

            Label infoTitle = SectionTitle("账号信息", 28, 230, 10F);
            _email = InfoRow(profile, "登录邮箱", "未绑定", 28, 267);
            _realName = InfoRow(profile, "实名认证", "未填写", 28, 307);
            _studentNo = InfoRow(profile, "学号", "未填写", 28, 347);
            _teams = InfoRow(profile, "项目小组", "未加入", 28, 387);

            Label editTitle = SectionTitle("编辑资料", 28, 442, 10F);
            Label nickLabel = FieldLabel("昵称", 28, 475);
            _nickname = Field("组内显示名称", 28, 499, 300);
            Label realLabel = FieldLabel("真实姓名", 28, 550);
            _realNameInput = Field("用于资源预约与采购实名门禁", 28, 574, 300);
            Label studentLabel = FieldLabel("学号", 28, 625);
            _studentNoInput = Field("用于团队与报销资料", 28, 649, 300);

            _save = new ModernButton { Text = "保存资料", Size = new Size(116, 38), Location = new Point(28, 707) };
            _save.Tag = _save.BackColor;
            _save.Click += async (s, e) => await SaveProfileAsync();
            _changePassword = new ModernButton
            {
                Text = "修改密码",
                Size = new Size(104, 38),
                Location = new Point(156, 707),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _changePassword.Tag = _changePassword.BackColor;
            _changePassword.Click += (s, e) => ChangePassword();
            _accountSecurity = new ModernButton
            {
                Text = "账号安全",
                Size = new Size(104, 38),
                Location = new Point(272, 707),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _accountSecurity.Tag = _accountSecurity.BackColor;
            _accountSecurity.Click += async (s, e) => await _navigate("security");
            _loginButton = new ModernButton
            {
                Text = "登录 / 切换账号",
                Size = new Size(132, 38),
                Location = new Point(388, 707),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _loginButton.Tag = _loginButton.BackColor;
            _loginButton.Click += (s, e) => _restartLogin();

            profile.Controls.AddRange(new Control[] {
                profileTitle, profileSub, _avatar, _name, _account, _badge, divider,
                infoTitle, _email, _realName, _studentNo, _teams,
                editTitle, nickLabel, _nickname, realLabel, _realNameInput,
                studentLabel, _studentNoInput, _save, _changePassword, _accountSecurity, _loginButton
            });

            Panel right = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Background };
            RoundedPanel security = new RoundedPanel { Dock = DockStyle.Top, Height = 252, Padding = new Padding(24), Margin = new Padding(0) };
            Label securityTitle = SectionTitle("账号与安全", 24, 22, 15F);
            Label securitySub = new Label
            {
                Text = "密码、实名与学校资料均在桌面端完成。",
                AutoSize = true,
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                Location = new Point(26, 55)
            };
            Label passwordInfo = InfoRow(security, "密码保护", "已启用", 24, 96);
            Label emailInfo = InfoRow(security, "登录方式", "邮箱 + GitHub", 24, 136);
            Label desktopInfo = InfoRow(security, "桌面数据", "自动同步", 24, 176);
            ModernButton reset = new ModernButton
            {
                Text = "忘记密码重置",
                Size = new Size(128, 36),
                Location = new Point(24, 203),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            reset.Tag = reset.BackColor;
            reset.Click += (s, e) => ResetPassword();
            security.Controls.AddRange(new Control[] { securityTitle, securitySub, passwordInfo, emailInfo, desktopInfo, reset });

            RoundedPanel shortcuts = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24), Margin = new Padding(0, 14, 0, 0) };
            Label shortcutsTitle = SectionTitle("桌面端快捷入口", 24, 22, 15F);
            Label shortcutsSub = new Label
            {
                Text = "所有入口在当前窗口内打开，不跳转网页。",
                AutoSize = true,
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                Location = new Point(26, 55)
            };
            FlowLayoutPanel actions = new FlowLayoutPanel
            {
                Location = new Point(24, 92),
                Width = 360,
                Height = 310,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right | AnchorStyles.Bottom
            };
            actions.Controls.Add(Shortcut("使用说明书", "搜索功能、负责人和管理员指南", "manual"));
            actions.Controls.Add(Shortcut("日程计划", "任务勾选、阶段进度与计划管理", "schedule"));
            actions.Controls.Add(Shortcut("项目小组", "成员、任务、文件、群聊与考勤", "teams"));
            actions.Controls.Add(Shortcut("资源分享", "项目、附件、评论与收藏", "share"));
            shortcuts.Controls.Add(actions);
            shortcuts.Controls.Add(shortcutsSub);
            shortcuts.Controls.Add(shortcutsTitle);
            shortcuts.Resize += (s, e) => actions.Size = new Size(shortcuts.ClientSize.Width - 48, Math.Max(180, shortcuts.ClientSize.Height - 104));

            right.Controls.Add(shortcuts);
            right.Controls.Add(security);
            root.Controls.Add(profile, 0, 0);
            root.Controls.Add(right, 1, 0);
            _status = new Label
            {
                Text = "个人中心已就绪",
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Dock = DockStyle.Fill,
                TextAlign = ContentAlignment.BottomLeft
            };
            root.Controls.Add(_status, 0, 1);
            root.SetColumnSpan(_status, 2);
            Controls.Add(root);
            Resize += (s, e) => {
                root.Width = Math.Max(760, ClientSize.Width - (VerticalScroll.Visible ? SystemInformation.VerticalScrollBarWidth : 0) - 2);
            };
        }

        private Label SectionTitle(string text, int x, int y, float size)
        {
            return new Label { Text = text, Font = Theme.Font(size, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private Label FieldLabel(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.5F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private TextBox Field(string placeholder, int x, int y, int width)
        {
            return new PlaceholderBox
            {
                PlaceholderText = placeholder,
                Location = new Point(x, y),
                Size = new Size(width, 34),
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text
            };
        }

        private Label InfoRow(Control parent, string label, string value, int x, int y)
        {
            Label l = new Label { Text = label, Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(x, y) };
            Label v = new Label { Text = value, Font = Theme.Font(9.2F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x + 112, y - 1) };
            parent.Controls.Add(l);
            parent.Controls.Add(v);
            return v;
        }

        private Control Shortcut(string title, string description, string page)
        {
            RoundedPanel panel = new RoundedPanel { Size = new Size(330, 66), Margin = new Padding(0, 0, 0, 10), BorderColor = Theme.Border, Cursor = Cursors.Hand };
            Label t = new Label { Text = title, Font = Theme.Font(9.6F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(16, 12) };
            Label d = new Label { Text = description, Font = Theme.Font(8.1F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(17, 36) };
            Label arrow = new Label { Text = "›", Font = Theme.Font(18F), ForeColor = Theme.Subtle, AutoSize = true, Location = new Point(300, 17) };
            EventHandler click = async (s, e) => await _navigate(page);
            panel.Click += click;
            t.Click += click;
            d.Click += click;
            arrow.Click += click;
            panel.Controls.AddRange(new Control[] { t, d, arrow });
            return panel;
        }

        public async Task LoadAsync()
        {
            _avatar.Initial = "客";
            _avatar.FillColor = Theme.Subtle;
            SetEditing(false);
            if (!_state.IsLoggedIn)
            {
                _name.Text = "游客";
                _account.Text = "登录后同步个人资料";
                _badge.Text = "游客模式";
                _badge.BackColor = Theme.AccentSoft;
                _badge.ForeColor = Theme.Accent;
                _email.Text = "未登录";
                _realName.Text = "未填写";
                _studentNo.Text = "未填写";
                _teams.Text = "未加入";
                _status.Text = "游客可浏览竞赛和说明书，登录后解锁个人模块。";
                return;
            }
            _status.Text = "正在同步账号资料…";
            try
            {
                Dictionary<string, object> me = await _state.Api.GetObjectAsync("/auth/me");
                Dictionary<string, object> user = JsonUtil.Dict(me, "user");
                List<Dictionary<string, object>> teams = JsonUtil.Rows(me, "teams");
                _state.SetUser(user, teams);
                string display = _state.DisplayName;
                bool admin = JsonUtil.Bool(user, "is_admin");
                _name.Text = display;
                _avatar.Initial = string.IsNullOrWhiteSpace(display) ? "用" : display.Substring(0, 1).ToUpperInvariant();
                _avatar.FillColor = admin ? Theme.Accent : Theme.Primary;
                _account.Text = "@" + JsonUtil.Str(user, "username") + "  ·  ID " + JsonUtil.Int(user, "id");
                _badge.Text = admin ? "管理员账号" : (string.IsNullOrWhiteSpace(JsonUtil.Str(user, "real_name")) ? "未实名账号" : "已实名账号");
                _badge.BackColor = admin ? Theme.AccentSoft : (string.IsNullOrWhiteSpace(JsonUtil.Str(user, "real_name")) ? Theme.AccentSoft : Theme.PrimarySoft);
                _badge.ForeColor = admin ? Theme.Accent : (string.IsNullOrWhiteSpace(JsonUtil.Str(user, "real_name")) ? Theme.Accent : Theme.PrimaryDark);
                _email.Text = Empty(JsonUtil.Str(user, "email"), "未绑定");
                _realName.Text = Empty(JsonUtil.Str(user, "real_name"), "未填写");
                _studentNo.Text = Empty(JsonUtil.Str(user, "student_no"), "未填写");
                _teams.Text = teams.Count + " 个项目小组";
                _nickname.Text = display;
                _realNameInput.Text = JsonUtil.Str(user, "real_name");
                _studentNoInput.Text = JsonUtil.Str(user, "student_no");
                SetEditing(true);
                _status.Text = "资料已同步 · " + DateTime.Now.ToString("HH:mm:ss");
            }
            catch (Exception ex)
            {
                _status.Text = "资料同步失败：" + ex.Message;
            }
        }

        private void SetEditing(bool enabled)
        {
            _nickname.Enabled = enabled;
            _realNameInput.Enabled = enabled;
            _studentNoInput.Enabled = enabled;
            _save.Enabled = enabled;
            _changePassword.Enabled = enabled;
            _accountSecurity.Enabled = enabled;
            _loginButton.Text = _state.IsLoggedIn ? "退出登录" : "登录账号";
            if (!enabled)
            {
                _nickname.Text = "";
                _realNameInput.Text = "";
                _studentNoInput.Text = "";
            }
        }

        private async Task SaveProfileAsync()
        {
            string nickname = _nickname.Text.Trim();
            if (string.IsNullOrWhiteSpace(nickname))
            {
                MessageBox.Show("昵称不能为空。", "需要昵称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            _save.Enabled = false;
            _save.Text = "保存中…";
            try
            {
                Dictionary<string, object> result = await _state.Api.PutObjectAsync("/auth/profile", new Dictionary<string, object> { { "nickname", nickname } });
                Dictionary<string, object> user = JsonUtil.Dict(result, "user");
                if (user.Count > 0) _state.SetUser(user, _state.Teams);

                string realName = _realNameInput.Text.Trim();
                if (!string.IsNullOrWhiteSpace(realName))
                {
                    Dictionary<string, object> real = await _state.Api.PutObjectAsync("/auth/real-name", new Dictionary<string, object> { { "real_name", realName } });
                    Dictionary<string, object> changed = JsonUtil.Dict(real, "user");
                    if (changed.Count > 0) _state.SetUser(changed, _state.Teams);
                }
                string studentNo = _studentNoInput.Text.Trim();
                if (!string.IsNullOrWhiteSpace(studentNo))
                {
                    Dictionary<string, object> student = await _state.Api.PutObjectAsync("/auth/student-no", new Dictionary<string, object> { { "student_no", studentNo } });
                    Dictionary<string, object> changed = JsonUtil.Dict(student, "user");
                    if (changed.Count > 0) _state.SetUser(changed, _state.Teams);
                }
                await LoadAsync();
                MessageBox.Show("个人资料已保存。", "已同步", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                _status.Text = "保存失败：" + ex.Message;
                MessageBox.Show(ex.Message, "保存失败", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            finally
            {
                _save.Enabled = _state.IsLoggedIn;
                _save.Text = "保存资料";
            }
        }

        private void ChangePassword()
        {
            using (ChangePasswordDialog dialog = new ChangePasswordDialog(_state))
                dialog.ShowDialog(FindForm());
        }

        private void ResetPassword()
        {
            using (ResetPasswordDialog dialog = new ResetPasswordDialog(_state, JsonUtil.Str(_state.User, "email")))
                dialog.ShowDialog(FindForm());
        }

        private string Empty(string value, string fallback)
        {
            return string.IsNullOrWhiteSpace(value) ? fallback : value;
        }
    }
}
