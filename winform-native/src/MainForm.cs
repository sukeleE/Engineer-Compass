using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class MainForm : Form
    {
        private readonly AppState _state;
        private readonly string _initialPage;
        private readonly Dictionary<string, NavItem> _nav;
        private readonly Dictionary<string, Control> _pages;
        private readonly Dictionary<string, Func<Control>> _factories;
        private Panel _pageHost;
        private Label _pageTitle;
        private Label _pageSubtitle;
        private Label _modeBadge;
        private Label _userName;
        private Label _userRole;
        private AvatarCircle _avatar;
        private ActivityBar _activity;
        private string _currentKey;

        public MainForm(AppState state) : this(state, "home")
        {
        }

        public MainForm(AppState state, string initialPage)
        {
            _state = state;
            _initialPage = string.IsNullOrWhiteSpace(initialPage) ? "home" : initialPage;
            Text = "Engineer-Compass 桌面端";
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(1260, 800);
            ClientSize = new Size(1580, 960);
            BackColor = Theme.Background;
            Font = Theme.Font(9.5F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Theme.DoubleBuffer(this);
            SetStyle(ControlStyles.ResizeRedraw, true);
            KeyPreview = true;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            _nav = new Dictionary<string, NavItem>();
            _pages = new Dictionary<string, Control>();
            _factories = new Dictionary<string, Func<Control>>
            {
                { "home", () => new HomePage(_state, NavigateAsync) },
                { "competitions", () => new CompetitionPage(_state) },
                { "schedule", () => new SchedulePage(_state) },
                { "teams", () => new TeamsPage(_state) },
                { "booking", () => new BookingPage(_state) },
                { "purchase", () => new PurchasePage(_state) },
                { "expense", () => new ExpensePage(_state) },
                { "ai", () => new AiPage(_state) },
                { "share", () => new SharePage(_state) },
                { "manual", () => new ManualPage(_state) },
                { "profile", () => new ProfilePage(_state, SignOutAndRestart, NavigateAsync) },
                { "security", () => new AccountSecurityPage(_state, NavigateAsync) }
            };

            Controls.Add(BuildContent());
            Controls.Add(BuildSidebar());
            ApplyUser();
            Resize += (s, e) => Invalidate(true);

            Shown += async (s, e) => {
                Theme.FadeIn(this);
                await NavigateAsync(_initialPage);
            };
        }

        private Control BuildSidebar()
        {
            TableLayoutPanel sidebar = new TableLayoutPanel
            {
                Dock = DockStyle.Left,
                Width = 238,
                ColumnCount = 1,
                RowCount = 3,
                BackColor = Theme.Surface,
                Padding = new Padding(0)
            };
            sidebar.RowStyles.Add(new RowStyle(SizeType.Absolute, 104));
            sidebar.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            sidebar.RowStyles.Add(new RowStyle(SizeType.Absolute, 150));
            sidebar.Paint += (s, e) => {
                using (Pen pen = new Pen(Theme.Border))
                    e.Graphics.DrawLine(pen, sidebar.Width - 1, 0, sidebar.Width - 1, sidebar.Height);
            };

            Panel brand = new Panel { Dock = DockStyle.Fill, Padding = new Padding(22, 20, 16, 12), BackColor = Theme.Surface };
            Label mark = new Label
            {
                Text = "EC",
                Size = new Size(42, 42),
                Location = new Point(22, 21),
                BackColor = Theme.Primary,
                ForeColor = Color.White,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = Theme.Font(12F, FontStyle.Bold)
            };
            Label title = new Label
            {
                Text = "工科竞赛导航",
                AutoSize = true,
                Location = new Point(76, 24),
                Font = Theme.Font(11.5F, FontStyle.Bold),
                ForeColor = Theme.Text
            };
            Label sub = new Label
            {
                Text = "NATIVE DESKTOP",
                AutoSize = true,
                Location = new Point(77, 49),
                Font = Theme.Font(7.2F, FontStyle.Bold),
                ForeColor = Theme.Subtle
            };
            brand.Controls.Add(mark);
            brand.Controls.Add(title);
            brand.Controls.Add(sub);

            FlowLayoutPanel nav = new FlowLayoutPanel
            {
                Dock = DockStyle.Fill,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                AutoScroll = true,
                Padding = new Padding(10, 4, 10, 10),
                BackColor = Theme.Surface
            };
            AddGroup(nav, "日常工作");
            AddNav(nav, "home", "\uE80F", "工作台");
            AddNav(nav, "competitions", "\uE8A5", "竞赛库");
            AddNav(nav, "schedule", "\uE787", "日程计划");
            AddGroup(nav, "项目协作");
            AddNav(nav, "teams", "\uE716", "项目小组");
            AddNav(nav, "booking", "\uE8B7", "资源预约");
            AddNav(nav, "purchase", "\uE7BF", "采购申报");
            AddNav(nav, "expense", "\uE8C7", "费用报销");
            AddGroup(nav, "知识与账号");
            AddNav(nav, "ai", "\uE945", "AI 助手");
            AddNav(nav, "share", "\uE72D", "资源分享");
            AddNav(nav, "manual", "\uE8FD", "使用说明书");
            AddNav(nav, "profile", "\uE77B", "个人中心");
            nav.Resize += (s, e) => ResizeSidebarNav(nav);

            Panel footer = new Panel { Dock = DockStyle.Fill, Padding = new Padding(16, 10, 16, 16), BackColor = Theme.Surface };
            RoundedPanel userCard = new RoundedPanel
            {
                Dock = DockStyle.Top,
                Height = 72,
                Padding = new Padding(12),
                BorderColor = Theme.Border,
                BackColor = Theme.Background
            };
            _avatar = new AvatarCircle { Location = new Point(12, 17), Size = new Size(38, 38) };
            _userName = new Label { Text = "游客", AutoSize = true, Font = Theme.Font(9.6F, FontStyle.Bold), ForeColor = Theme.Text, Location = new Point(60, 13) };
            _userRole = new Label { Text = "未登录", AutoSize = true, Font = Theme.Font(8.1F), ForeColor = Theme.Muted, Location = new Point(60, 37) };
            userCard.Controls.Add(_avatar);
            userCard.Controls.Add(_userName);
            userCard.Controls.Add(_userRole);
            userCard.Cursor = Cursors.Hand;
            userCard.Click += async (s, e) => await NavigateAsync("profile");
            _avatar.Click += async (s, e) => await NavigateAsync("profile");
            _userName.Click += async (s, e) => await NavigateAsync("profile");
            _userRole.Click += async (s, e) => await NavigateAsync("profile");

            Label version = new Label
            {
                Text = "Native WinForms  ·  ReaLTaiizor",
                AutoSize = true,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.4F),
                Location = new Point(4, 92)
            };
            Label sync = new Label
            {
                Text = "与网站、小程序共用实时数据",
                AutoSize = true,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.4F),
                Location = new Point(4, 114)
            };
            footer.Controls.Add(sync);
            footer.Controls.Add(version);
            footer.Controls.Add(userCard);

            sidebar.Controls.Add(brand, 0, 0);
            sidebar.Controls.Add(nav, 0, 1);
            sidebar.Controls.Add(footer, 0, 2);
            return sidebar;
        }

        private void AddGroup(Control parent, string text)
        {
            Label label = new Label
            {
                Text = text,
                AutoSize = false,
                Width = 204,
                Height = 24,
                Margin = new Padding(8, 4, 0, 0),
                Padding = new Padding(0, 6, 0, 0),
                Font = Theme.Font(7.4F, FontStyle.Bold),
                ForeColor = Theme.Subtle,
                TextAlign = ContentAlignment.MiddleLeft
            };
            parent.Controls.Add(label);
        }

        private void AddNav(Control parent, string key, string glyph, string text)
        {
            NavItem item = new NavItem
            {
                Key = key,
                IconText = glyph,
                Text = text,
                Width = 204,
                Height = 38,
                Margin = new Padding(2, 0, 0, 1),
                Font = Theme.Font(9.6F, FontStyle.Bold)
            };
            item.Click += async (s, e) => await NavigateAsync(item.Key);
            _nav[key] = item;
            parent.Controls.Add(item);
        }

        private void ResizeSidebarNav(FlowLayoutPanel nav)
        {
            int width = Math.Max(
                150,
                nav.ClientSize.Width
                - nav.Padding.Horizontal
                - SystemInformation.VerticalScrollBarWidth
                - 8);
            foreach (Control child in nav.Controls)
                child.Width = Math.Max(130, width - child.Margin.Horizontal);
        }

        private Control BuildContent()
        {
            Panel root = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Background };
            Panel header = new Panel
            {
                Dock = DockStyle.Top,
                Height = 92,
                BackColor = Theme.Surface,
                Padding = new Padding(30, 18, 30, 12)
            };
            header.Paint += (s, e) => {
                using (Pen pen = new Pen(Theme.Border))
                    e.Graphics.DrawLine(pen, 0, header.Height - 1, header.Width, header.Height - 1);
            };

            _pageTitle = new Label
            {
                Text = "工作台",
                AutoSize = true,
                Location = new Point(30, 17),
                Font = Theme.Font(20F, FontStyle.Bold),
                ForeColor = Theme.Text
            };
            _pageSubtitle = new Label
            {
                Text = "掌握竞赛节奏与项目进展",
                AutoSize = true,
                Location = new Point(32, 57),
                Font = Theme.Font(9.4F),
                ForeColor = Theme.Muted
            };
            Label mode = new Label
            {
                Text = "桌面原生",
                Size = new Size(82, 30),
                BackColor = Theme.PrimarySoft,
                ForeColor = Theme.PrimaryDark,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = Theme.Font(7.8F, FontStyle.Bold),
                Location = new Point(145, 20)
            };
            _modeBadge = mode;
            ModernButton refresh = new ModernButton
            {
                Text = "刷新",
                Size = new Size(74, 34),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(1160, 17)
            };
            refresh.Tag = refresh.BackColor;
            refresh.Click += async (s, e) => await RefreshCurrentAsync();
            ModernButton messages = new ModernButton
            {
                Text = "消息",
                Size = new Size(68, 34),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(1084, 17)
            };
            messages.Tag = messages.BackColor;
            messages.Click += (s, e) => {
                using (NotificationsForm dialog = new NotificationsForm(_state))
                    dialog.ShowDialog(this);
            };
            header.Controls.Add(mode);
            header.Controls.Add(_pageTitle);
            header.Controls.Add(_pageSubtitle);
            header.Controls.Add(messages);
            header.Controls.Add(refresh);
            header.Resize += (s, e) => {
                refresh.Left = header.ClientSize.Width - refresh.Width - 30;
                messages.Left = refresh.Left - messages.Width - 8;
                _modeBadge.Left = _pageTitle.Right + 10;
            };

            _activity = new ActivityBar { Dock = DockStyle.Bottom, BackColor = Theme.Surface };
            header.Controls.Add(_activity);

            _pageHost = new Panel
            {
                Dock = DockStyle.Fill,
                BackColor = Theme.Background,
                Padding = new Padding(28, 20, 28, 22)
            };
            root.Controls.Add(_pageHost);
            root.Controls.Add(header);
            return root;
        }

        private async Task RefreshCurrentAsync()
        {
            if (string.IsNullOrWhiteSpace(_currentKey) || !_pages.ContainsKey(_currentKey)) return;
            Control page = _pages[_currentKey];
            IAppPage loadable = page as IAppPage;
            if (loadable == null) return;
            if (_activity != null) _activity.Running = true;
            try { await loadable.LoadAsync(); }
            catch (Exception ex) { ShowPageError(page, ex.Message); }
            finally { if (_activity != null) _activity.Running = false; }
        }

        public async Task NavigateAsync(string key)
        {
            if (string.IsNullOrWhiteSpace(key)) key = "home";
            if (!_factories.ContainsKey(key)) return;
            if (_currentKey == key && _pages.ContainsKey(key)) return;

            foreach (NavItem item in _nav.Values)
            {
                item.Selected = item.Key == key || (key == "security" && item.Key == "profile");
                item.Invalidate();
            }

            Control page;
            if (!_pages.TryGetValue(key, out page))
            {
                page = _factories[key]();
                page.Dock = DockStyle.Fill;
                _pages[key] = page;
            }
            _pageHost.SuspendLayout();
            _pageHost.Controls.Clear();
            _pageHost.Controls.Add(page);
            _pageHost.ResumeLayout(true);
            _pageHost.PerformLayout();
            _pageHost.Invalidate(true);
            _pageHost.Update();
            _currentKey = key;
            SetPageMeta(key);

            IAppPage loadable = page as IAppPage;
            if (loadable == null) return;
            if (_activity != null) _activity.Running = true;
            try
            {
                await loadable.LoadAsync();
            }
            catch (Exception ex)
            {
                ShowPageError(page, ex.Message);
            }
            finally
            {
                if (_activity != null) _activity.Running = false;
                ApplyUser();
            }
        }

        public Task NavigateForScreenshotAsync(string key)
        {
            return NavigateAsync(key);
        }

        private void SetPageMeta(string key)
        {
            switch (key)
            {
                case "competitions":
                    _pageTitle.Text = "竞赛库";
                    _pageSubtitle.Text = "全年 A 类竞赛、赛制、技术栈与备赛资源";
                    break;
                case "schedule":
                    _pageTitle.Text = "日程计划";
                    _pageSubtitle.Text = "阶段任务、完成进度与备赛节奏";
                    break;
                case "teams":
                    _pageTitle.Text = "项目小组";
                    _pageSubtitle.Text = "成员角色、任务、文件、群聊与考勤";
                    break;
                case "booking":
                    _pageTitle.Text = "资源预约";
                    _pageSubtitle.Text = "空间、物品库存、预约冲突与审批";
                    break;
                case "purchase":
                    _pageTitle.Text = "采购申报";
                    _pageSubtitle.Text = "采购档案、物料申请、审批与发票状态";
                    break;
                case "expense":
                    _pageTitle.Text = "费用报销";
                    _pageSubtitle.Text = "队伍成员、费用记录与报销统计";
                    break;
                case "ai":
                    _pageTitle.Text = "AI 助手";
                    _pageSubtitle.Text = "结合竞赛上下文生成备赛建议";
                    break;
                case "share":
                    _pageTitle.Text = "资源分享";
                    _pageSubtitle.Text = "浏览、发布和讨论项目经验与资料";
                    break;
                case "manual":
                    _pageTitle.Text = "使用说明书";
                    _pageSubtitle.Text = "覆盖网页端、小程序和桌面端的完整操作指南";
                    break;
                case "profile":
                    _pageTitle.Text = "个人中心";
                    _pageSubtitle.Text = "账号资料、安全设置与桌面端偏好";
                    break;
                case "security":
                    _pageTitle.Text = "账号安全";
                    _pageSubtitle.Text = "密码、邮箱、手机号与第三方账号绑定";
                    break;
                default:
                    _pageTitle.Text = "工作台";
                    _pageSubtitle.Text = "掌握竞赛节奏与项目进展";
                    break;
            }
            _modeBadge.Left = _pageTitle.Right + 10;
        }

        private void ApplyUser()
        {
            if (_userName == null || _avatar == null) return;
            if (_state.User == null)
            {
                _userName.Text = "游客";
                _userRole.Text = "登录后同步数据";
                _avatar.Initial = "客";
                _avatar.FillColor = Theme.Subtle;
                return;
            }
            string name = _state.DisplayName;
            _userName.Text = name;
            string realName = JsonUtil.Str(_state.User, "real_name");
            _userRole.Text = string.IsNullOrWhiteSpace(realName) ? "未实名账号" : realName;
            _avatar.Initial = string.IsNullOrWhiteSpace(name) ? "用" : name.Substring(0, 1).ToUpperInvariant();
            _avatar.FillColor = JsonUtil.Bool(_state.User, "is_admin") ? Theme.Accent : Theme.Primary;
        }

        private void ShowPageError(Control page, string message)
        {
            Label error = new Label
            {
                Text = "加载失败：" + message,
                ForeColor = Theme.Danger,
                BackColor = Theme.DangerSoft,
                Font = Theme.Font(9F),
                AutoSize = false,
                Height = 42,
                Dock = DockStyle.Top,
                TextAlign = ContentAlignment.MiddleLeft,
                Padding = new Padding(14, 0, 0, 0)
            };
            page.Controls.Add(error);
            error.BringToFront();
        }

        private void SignOutAndRestart()
        {
            _state.SignOut();
            Hide();
            LoginForm login = new LoginForm(_state);
            login.FormClosed += (s, e) => Close();
            login.Show();
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.F5)
            {
                RefreshShortcut();
                return true;
            }
            if (keyData == Keys.F1)
            {
                NavigateShortcut("manual");
                return true;
            }
            if (keyData == (Keys.Control | Keys.D1)) { NavigateShortcut("home"); return true; }
            if (keyData == (Keys.Control | Keys.D2)) { NavigateShortcut("competitions"); return true; }
            if (keyData == (Keys.Control | Keys.D3)) { NavigateShortcut("schedule"); return true; }
            if (keyData == (Keys.Control | Keys.D4)) { NavigateShortcut("teams"); return true; }
            if (keyData == (Keys.Control | Keys.D5)) { NavigateShortcut("booking"); return true; }
            if (keyData == (Keys.Control | Keys.D6)) { NavigateShortcut("purchase"); return true; }
            if (keyData == (Keys.Control | Keys.D7)) { NavigateShortcut("expense"); return true; }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        private async void NavigateShortcut(string key)
        {
            try { await NavigateAsync(key); }
            catch (Exception ex) { MessageBox.Show(ex.Message, "页面打开失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async void RefreshShortcut()
        {
            try { await RefreshCurrentAsync(); }
            catch (Exception ex) { MessageBox.Show(ex.Message, "刷新失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }
    }
}
