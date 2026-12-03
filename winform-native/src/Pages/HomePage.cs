using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class HomePage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly Func<string, Task> _navigate;
        private readonly Label _greeting;
        private readonly StatCard _competitionsCard;
        private readonly StatCard _scheduleCard;
        private readonly StatCard _teamCard;
        private readonly StatCard _shareCard;
        private readonly DataGridView _recentGrid;
        private readonly MonthlyBarChart _monthChart;
        private readonly Label _status;

        public HomePage(AppState state, Func<string, Task> navigate)
        {
            _state = state;
            _navigate = navigate;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel
            {
                Dock = DockStyle.Fill,
                ColumnCount = 1,
                RowCount = 4,
                BackColor = Theme.Background,
                Padding = new Padding(0)
            };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 190));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 118));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 32));

            RoundedPanel hero = new RoundedPanel { Dock = DockStyle.Fill, BackColor = Theme.Surface, BorderColor = Theme.Border, BorderWidth = 1, Margin = new Padding(0, 0, 0, 12) };
            Label eyebrow = new Label { Text = "ENGINEER-COMPASS  /  工作台", ForeColor = Theme.Primary, Font = Theme.Font(8F, FontStyle.Bold), AutoSize = true, Location = new Point(28, 22) };
            _greeting = new Label { Text = "你好，准备开始今天的备赛吗？", ForeColor = Theme.Text, Font = Theme.Font(22F, FontStyle.Bold), AutoSize = true, Location = new Point(26, 50) };
            Label desc = new Label
            {
                Text = "竞赛信息、日程任务、小组协作和 AI 建议都在同一个桌面工作空间。",
                ForeColor = Theme.Muted,
                Font = Theme.Font(9F),
                AutoSize = true,
                Location = new Point(29, 92)
            };
            ModernButton browse = new ModernButton
            {
                Text = "浏览竞赛库",
                Size = new Size(124, 36),
                Location = new Point(28, 128),
                BackColor = Theme.Primary,
                HoverColor = Theme.PrimaryDark,
                BorderColor = Theme.Primary
            };
            browse.Tag = browse.BackColor;
            browse.Click += async (s, e) => await _navigate("competitions");
            ModernButton askAi = new ModernButton
            {
                Text = "问问 AI 助手",
                Size = new Size(124, 36),
                Location = new Point(162, 128),
                BackColor = Theme.PrimarySoft,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Color.FromArgb(216, 239, 234),
                BorderColor = Color.FromArgb(196, 228, 222)
            };
            askAi.Tag = askAi.BackColor;
            askAi.Click += async (s, e) => await _navigate("ai");
            Label accent = new Label { BackColor = Theme.Primary, Size = new Size(4, 78), Location = new Point(0, 28) };
            PictureBox preview = new PictureBox
            {
                SizeMode = PictureBoxSizeMode.Zoom,
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface,
                Anchor = AnchorStyles.Top | AnchorStyles.Right | AnchorStyles.Bottom,
                Location = new Point(980, 24),
                Size = new Size(420, 140)
            };
            try { preview.Image = Image.FromFile(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets", "manual-preview.png")); } catch { }
            hero.Resize += (s, e) => {
                preview.Width = Math.Max(280, Math.Min(460, (int)(hero.ClientSize.Width * .36)));
                preview.Height = Math.Max(110, hero.ClientSize.Height - 42);
                preview.Left = hero.ClientSize.Width - preview.Width - 24;
                preview.Top = 21;
            };
            hero.Controls.AddRange(new Control[] { accent, eyebrow, _greeting, desc, browse, askAi, preview });
            root.Controls.Add(hero, 0, 0);

            TableLayoutPanel stats = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 4, RowCount = 1, Margin = new Padding(0, 0, 0, 12) };
            for (int i = 0; i < 4; i++) stats.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 25));
            _competitionsCard = new StatCard("A 类竞赛", "—", "正在同步", Theme.Primary) { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 10, 0) };
            _scheduleCard = new StatCard("我的日程", "—", "登录后同步", Theme.Accent) { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 10, 0) };
            _teamCard = new StatCard("项目小组", "—", "登录后同步", Theme.Muted) { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 10, 0) };
            _shareCard = new StatCard("资源分享", "—", "正在同步", Theme.Danger) { Dock = DockStyle.Fill, Margin = new Padding(0) };
            stats.Controls.Add(_competitionsCard, 0, 0);
            stats.Controls.Add(_scheduleCard, 1, 0);
            stats.Controls.Add(_teamCard, 2, 0);
            stats.Controls.Add(_shareCard, 3, 0);
            root.Controls.Add(stats, 0, 1);

            TableLayoutPanel lower = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 3, RowCount = 1, Margin = new Padding(0) };
            lower.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
            lower.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 26));
            lower.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 24));

            RoundedPanel recentCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(18, 15, 18, 15), Margin = new Padding(0, 0, 10, 0) };
            Label recentTitle = new Label { Text = "近期竞赛", Font = Theme.Font(11F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(18, 15) };
            Label recentSub = new Label { Text = "按月份排序，点击「竞赛库」查看完整详情", Font = Theme.Font(8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(18, 40) };
            _recentGrid = CreateGrid();
            _recentGrid.Location = new Point(18, 70);
            _recentGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _recentGrid.Size = new Size(600, 330);
            recentCard.Controls.Add(_recentGrid);
            recentCard.Controls.Add(recentSub);
            recentCard.Controls.Add(recentTitle);
            recentCard.Resize += (s, e) => _recentGrid.Size = new Size(recentCard.ClientSize.Width - 36, recentCard.ClientSize.Height - 84);
            lower.Controls.Add(recentCard, 0, 0);

            RoundedPanel chartCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(14, 15, 14, 15), Margin = new Padding(0, 0, 10, 0) };
            Label chartTitle = new Label { Text = "全年竞赛分布", Font = Theme.Font(11F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 15) };
            Label chartSub = new Label { Text = "按月统计", Font = Theme.Font(8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(14, 40) };
            _monthChart = new MonthlyBarChart { Location = new Point(10, 70), BackColor = Theme.Surface, Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right };
            chartCard.Resize += (s, e) => _monthChart.Size = new Size(chartCard.ClientSize.Width - 20, chartCard.ClientSize.Height - 80);
            chartCard.Controls.Add(_monthChart);
            chartCard.Controls.Add(chartSub);
            chartCard.Controls.Add(chartTitle);
            lower.Controls.Add(chartCard, 1, 0);

            RoundedPanel sideCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(18, 15, 18, 15), Margin = new Padding(0) };
            Label sideTitle = new Label { Text = "快捷起点", Font = Theme.Font(11F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(18, 15) };
            Label sideSub = new Label { Text = "常用工作流", Font = Theme.Font(8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(18, 40) };
            FlowLayoutPanel actions = new FlowLayoutPanel { Location = new Point(18, 75), Width = 260, Height = 280, FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoScroll = true, Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right };
            actions.Controls.Add(QuickAction("◷  查看我的日程", "schedule"));
            actions.Controls.Add(QuickAction("◎  打开项目小组", "teams"));
            actions.Controls.Add(QuickAction("▣  资源预约与审批", "booking"));
            actions.Controls.Add(QuickAction("▤  采购申报", "purchase"));
            actions.Controls.Add(QuickAction("¥  费用报销", "expense"));
            actions.Controls.Add(QuickAction("◇  浏览资源分享", "share"));
            actions.Controls.Add(QuickAction("●  个人中心与说明书", "profile"));
            sideCard.Controls.Add(actions);
            sideCard.Controls.Add(sideSub);
            sideCard.Controls.Add(sideTitle);
            sideCard.Resize += (s, e) => {
                actions.Size = new Size(sideCard.ClientSize.Width - 36, Math.Max(120, sideCard.ClientSize.Height - 88));
                ResizeQuickActions(actions);
            };
            actions.Resize += (s, e) => ResizeQuickActions(actions);
            lower.Controls.Add(sideCard, 2, 0);
            root.Controls.Add(lower, 0, 2);

            _status = new Label { Text = "", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 3);
            Controls.Add(root);
        }

        private ModernButton QuickAction(string text, string page)
        {
            ModernButton b = new ModernButton
            {
                Text = text,
                Width = 245,
                Height = 42,
                BackColor = Theme.PrimarySoft,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Color.FromArgb(216, 239, 234),
                BorderColor = Color.FromArgb(200, 229, 223),
                TextAlign = ContentAlignment.MiddleLeft,
                Margin = new Padding(0, 0, 0, 10)
            };
            b.Tag = b.BackColor;
            b.Click += async (s, e) => await _navigate(page);
            return b;
        }

        private void ResizeQuickActions(FlowLayoutPanel actions)
        {
            int width = Math.Max(130, actions.ClientSize.Width - SystemInformation.VerticalScrollBarWidth - 6);
            foreach (Control control in actions.Controls)
                control.Width = width;
        }

        private DataGridView CreateGrid()
        {
            DataGridView grid = new DataGridView
            {
                BackgroundColor = Theme.Surface,
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                AllowUserToAddRows = false,
                AllowUserToDeleteRows = false,
                AllowUserToResizeRows = false,
                RowHeadersVisible = false,
                AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
                SelectionMode = DataGridViewSelectionMode.FullRowSelect,
                MultiSelect = false,
                CellBorderStyle = DataGridViewCellBorderStyle.SingleHorizontal,
                ColumnHeadersBorderStyle = DataGridViewHeaderBorderStyle.None,
                GridColor = Theme.Border,
                EnableHeadersVisualStyles = false,
                Font = Theme.Font(8.8F),
                RowTemplate = { Height = 44 }
            };
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 38;
            grid.DefaultCellStyle.BackColor = Theme.Surface;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "竞赛名称", FillWeight = 54 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "type", HeaderText = "赛道", FillWeight = 22 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "month", HeaderText = "月份", FillWeight = 14 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "difficulty", HeaderText = "难度", FillWeight = 18 });
            return grid;
        }

        public async Task LoadAsync()
        {
            _greeting.Text = _state.IsLoggedIn ? "你好，" + _state.DisplayName + "，准备开始今天的备赛吗？" : "游客模式，先从竞赛库开始探索。";
            _status.Text = "正在同步桌面端数据…";
            try
            {
                List<Dictionary<string, object>> competitions = await _state.Api.GetRowsAsync("/competition");
                _competitionsCard.SetValue(competitions.Count.ToString(), "当前已收录 A 类竞赛");
                int[] monthly = new int[12];
                foreach (Dictionary<string, object> comp in competitions)
                {
                    int month = JsonUtil.Int(comp, "start_month");
                    if (month >= 1 && month <= 12) monthly[month - 1]++;
                }
                _monthChart.SetValues(monthly);
                _recentGrid.Rows.Clear();
                foreach (Dictionary<string, object> comp in competitions.Take(8))
                {
                    _recentGrid.Rows.Add(
                        JsonUtil.Str(comp, "name"),
                        JsonUtil.Str(comp, "type"),
                        UiText.Month(JsonUtil.Int(comp, "start_month")),
                        UiText.Difficulty(JsonUtil.Int(comp, "difficulty"))
                    );
                }
                _status.Text = "竞赛数据已同步，正在加载社区与个人数据…";

                List<Dictionary<string, object>> posts = new List<Dictionary<string, object>>();
                try
                {
                    Dictionary<string, object> share = await _state.Api.GetObjectAsync("/share/posts?sort=new&page=1&size=6");
                    posts = JsonUtil.Rows(share, "rows");
                }
                catch { }

                if (posts.Count > 0)
                {
                    _shareCard.SetValue(posts.Count + "+", "可浏览的资源与经验帖");
                }
                else
                {
                    _shareCard.SetValue("—", "资源列表暂不可用");
                }

                if (_state.IsLoggedIn)
                {
                    List<Dictionary<string, object>> schedules = new List<Dictionary<string, object>>();
                    try { schedules = await _state.Api.GetRowsAsync("/schedule/list"); } catch { }
                    Dictionary<string, object> me = await _state.Api.GetObjectAsync("/auth/me");
                    List<Dictionary<string, object>> teams = JsonUtil.Rows(me, "teams");
                    _state.SetUser(JsonUtil.Dict(me, "user"), teams);
                    int taskCount = schedules.Sum(x => JsonUtil.Rows(JsonUtil.Dict(x, "plan"), "phases").Count);
                    _scheduleCard.SetValue(schedules.Count.ToString(), "份计划 · " + taskCount + " 个阶段");
                    _teamCard.SetValue(teams.Count.ToString(), "个已加入项目小组");
                }
                else
                {
                    _scheduleCard.SetValue("游客", "登录后同步个人日程");
                    _teamCard.SetValue("游客", "登录后同步小组");
                }
                _status.Text = "数据更新于 " + DateTime.Now.ToString("HH:mm:ss") + "  ·  与网页端共用账号和数据库";
            }
            catch (Exception ex)
            {
                _status.Text = "同步失败：" + ex.Message;
            }
        }
    }
}
