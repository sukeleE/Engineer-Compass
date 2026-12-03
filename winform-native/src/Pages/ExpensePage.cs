using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ExpensePage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly DataGridView _projectGrid;
        private readonly DataGridView _rowGrid;
        private readonly RichTextBox _detail;
        private readonly Label _detailTitle;
        private readonly Label _detailMeta;
        private readonly ModernButton _newProject;
        private readonly ModernButton _newTeam;
        private readonly ModernButton _newMember;
        private readonly ModernButton _newRow;
        private readonly ModernButton _toggleStatus;
        private readonly Label _status;
        private List<Dictionary<string, object>> _projects = new List<Dictionary<string, object>>();
        private Dictionary<string, object> _currentPayload;

        public ExpensePage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3, BackColor = Theme.Background };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));
            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10) };
            Label hint = new Label { Text = "费用报销：新建项目 → 添加队伍/成员 → 负责人代录或成员认领填报 → 汇报统计。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(16, 17) };
            _newProject = ActionButton("＋ 报销项目", 102);
            _newProject.Click += async (s, e) => await CreateProjectAsync();
            _newTeam = ActionButton("＋ 队伍", 72);
            _newTeam.Click += async (s, e) => await AddTeamAsync();
            _newMember = ActionButton("＋ 成员", 72);
            _newMember.Click += async (s, e) => await AddMemberAsync();
            _newRow = ActionButton("＋ 费用", 72);
            _newRow.Click += async (s, e) => await AddExpenseAsync();
            _toggleStatus = ActionButton("截止/重开", 88);
            _toggleStatus.Click += async (s, e) => await ToggleStatusAsync();
            _newTeam.Enabled = _newMember.Enabled = _newRow.Enabled = _toggleStatus.Enabled = false;
            toolbar.Controls.AddRange(new Control[] { hint, _newProject, _newTeam, _newMember, _newRow, _toggleStatus });
            toolbar.Resize += (s, e) => {
                int right = toolbar.ClientSize.Width - 16;
                _toggleStatus.Left = right - _toggleStatus.Width;
                _newRow.Left = _toggleStatus.Left - 8 - _newRow.Width;
                _newMember.Left = _newRow.Left - 8 - _newMember.Width;
                _newTeam.Left = _newMember.Left - 8 - _newTeam.Width;
                _newProject.Left = _newTeam.Left - 8 - _newProject.Width;
            };

            SplitContainer split = new SplitContainer { Dock = DockStyle.Fill, Orientation = Orientation.Vertical, SplitterWidth = 8, FixedPanel = FixedPanel.Panel1, BackColor = Theme.Background };
            RoundedPanel listCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12) };
            Label listLabel = new Label { Text = "我的报销项目", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _projectGrid = Grid();
            _projectGrid.Location = new Point(12, 42);
            _projectGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _projectGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "项目", FillWeight = 50 });
            _projectGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 18 });
            _projectGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "rows", HeaderText = "记录", FillWeight = 14 });
            _projectGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "code", HeaderText = "邀请码", FillWeight = 18 });
            _projectGrid.SelectionChanged += async (s, e) => await LoadDetailAsync();
            listCard.Resize += (s, e) => _projectGrid.Size = new Size(listCard.ClientSize.Width - 24, listCard.ClientSize.Height - 52);
            listCard.Controls.Add(_projectGrid);
            listCard.Controls.Add(listLabel);
            split.Panel1.Controls.Add(listCard);

            TableLayoutPanel detailLayout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2, BackColor = Theme.Background };
            detailLayout.RowStyles.Add(new RowStyle(SizeType.Percent, 46));
            detailLayout.RowStyles.Add(new RowStyle(SizeType.Percent, 54));
            RoundedPanel overviewCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(16), Margin = new Padding(0, 0, 0, 8) };
            _detailTitle = new Label { Text = "选择报销项目", Font = Theme.Font(16F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(18, 16) };
            _detailMeta = new Label { Text = "队伍、成员与统计概览", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(20, 47) };
            _detail = new RichTextBox { BorderStyle = BorderStyle.None, ReadOnly = true, BackColor = Theme.Surface, ForeColor = Theme.Text, Font = Theme.Font(8.8F), Location = new Point(18, 78), Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right };
            overviewCard.Resize += (s, e) => _detail.Size = new Size(overviewCard.ClientSize.Width - 36, overviewCard.ClientSize.Height - 94);
            overviewCard.Controls.Add(_detail);
            overviewCard.Controls.Add(_detailMeta);
            overviewCard.Controls.Add(_detailTitle);

            RoundedPanel rowsCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12), Margin = new Padding(0) };
            Label rowsLabel = new Label { Text = "费用记录", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _rowGrid = Grid();
            _rowGrid.Location = new Point(12, 42);
            _rowGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _rowGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "category", HeaderText = "类别", FillWeight = 14 });
            _rowGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "owner", HeaderText = "归属人", FillWeight = 18 });
            _rowGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "amount", HeaderText = "金额", FillWeight = 14 });
            _rowGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "remark", HeaderText = "备注", FillWeight = 36 });
            _rowGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "更新时间", FillWeight = 24 });
            rowsCard.Resize += (s, e) => _rowGrid.Size = new Size(rowsCard.ClientSize.Width - 24, rowsCard.ClientSize.Height - 52);
            rowsCard.Controls.Add(_rowGrid);
            rowsCard.Controls.Add(rowsLabel);
            detailLayout.Controls.Add(overviewCard, 0, 0);
            detailLayout.Controls.Add(rowsCard, 0, 1);
            split.Panel2.Controls.Add(detailLayout);

            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);
            _status = new Label { Text = "正在加载费用报销…", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);
            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 760)
                {
                    split.SplitterDistance = Math.Max(300, (int)(split.Width * 0.25));
                    splitReady = true;
                }
            };
        }

        private ModernButton ActionButton(string text, int width)
        {
            ModernButton b = new ModernButton { Text = text, Size = new Size(width, 32), Anchor = AnchorStyles.Top | AnchorStyles.Right, Location = new Point(600, 11), Font = Theme.Font(8.2F, FontStyle.Bold) };
            b.Tag = b.BackColor;
            return b;
        }

        private DataGridView Grid()
        {
            DataGridView grid = new DataGridView
            {
                Dock = DockStyle.Fill,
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
                Font = Theme.Font(8.6F),
                RowTemplate = { Height = 44 }
            };
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 36;
            grid.DefaultCellStyle.BackColor = Theme.Surface;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            return grid;
        }

        public async Task LoadAsync()
        {
            if (!_state.IsLoggedIn)
            {
                _status.Text = "费用报销需要登录和实名认证。";
                _newProject.Enabled = false;
                return;
            }
            _status.Text = "正在加载我的报销项目…";
            try
            {
                _projects = await _state.Api.GetRowsAsync("/expense");
                _projectGrid.Rows.Clear();
                foreach (Dictionary<string, object> project in _projects)
                {
                    int idx = _projectGrid.Rows.Add(
                        JsonUtil.Str(project, "name"),
                        JsonUtil.Str(project, "status") == "closed" ? "已截止" : "填写中",
                        JsonUtil.Int(project, "row_count"),
                        JsonUtil.Str(project, "code")
                    );
                    _projectGrid.Rows[idx].Tag = project;
                }
                _status.Text = "共 " + _projects.Count + " 个报销项目";
                if (_projectGrid.Rows.Count > 0)
                {
                    _projectGrid.Rows[0].Selected = true;
                    _projectGrid.CurrentCell = _projectGrid.Rows[0].Cells[0];
                    await LoadDetailAsync();
                }
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private async Task LoadDetailAsync()
        {
            if (_projectGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> selected = _projectGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (selected == null) return;
            try
            {
                _currentPayload = await _state.Api.GetObjectAsync("/expense/" + JsonUtil.Int(selected, "id"));
                Dictionary<string, object> project = JsonUtil.Dict(_currentPayload, "project");
                List<Dictionary<string, object>> teams = JsonUtil.Rows(_currentPayload, "teams");
                List<Dictionary<string, object>> members = JsonUtil.Rows(_currentPayload, "members");
                List<Dictionary<string, object>> rows = JsonUtil.Rows(_currentPayload, "rows");
                _detailTitle.Text = JsonUtil.Str(project, "name");
                double total = rows.Sum(r => Money(JsonUtil.Dict(r, "data"), JsonUtil.Str(r, "category")));
                _detailMeta.Text = "竞赛 " + JsonUtil.Str(project, "event") + "  ·  队伍 " + teams.Count + "  ·  成员 " + members.Count + "  ·  记录 " + rows.Count + "  ·  合计 ¥" + total.ToString("0.00");
                _detail.Clear();
                Append("邀请码  " + JsonUtil.Str(project, "code") + "\n", Theme.Font(9F, FontStyle.Bold), Theme.PrimaryDark);
                Append("状态  " + (JsonUtil.Str(project, "status") == "closed" ? "已截止" : "填写中") + "\n\n", Theme.Font(8.7F), Theme.Muted);
                Append("队伍\n", Theme.Font(9F, FontStyle.Bold), Theme.Text);
                foreach (Dictionary<string, object> team in teams) Append("· " + JsonUtil.Str(team, "name") + "\n", Theme.Font(8.6F), Theme.Text);
                Append("\n成员\n", Theme.Font(9F, FontStyle.Bold), Theme.Text);
                foreach (Dictionary<string, object> member in members)
                    Append("· " + JsonUtil.Str(member, "name") + (JsonUtil.Bool(member, "claimed") ? "  [已认领]" : "  [待认领]") + "\n", Theme.Font(8.5F), Theme.Muted);
                _rowGrid.Rows.Clear();
                foreach (Dictionary<string, object> row in rows)
                {
                    Dictionary<string, object> data = JsonUtil.Dict(row, "data");
                    int idx = _rowGrid.Rows.Add(
                        CategoryName(JsonUtil.Str(row, "category")),
                        JsonUtil.Str(row, "owner_name"),
                        "¥" + Money(data, JsonUtil.Str(row, "category")).ToString("0.00"),
                        JsonUtil.Str(data, "备注"),
                        JsonUtil.Str(row, "update_time")
                    );
                    _rowGrid.Rows[idx].Tag = row;
                }
                _newTeam.Enabled = _newMember.Enabled = _newRow.Enabled = _toggleStatus.Enabled = true;
                _status.Text = "项目详情已同步";
            }
            catch (Exception ex)
            {
                _status.Text = "项目加载失败：" + ex.Message;
            }
        }

        private string CategoryName(string key)
        {
            switch (key)
            {
                case "reg": return "报名费";
                case "train": return "车票";
                case "hotel": return "住宿";
                case "mail": return "邮寄费";
                case "prop": return "耗材道具";
                case "misc": return "零散票据";
                default: return key;
            }
        }

        private double Money(Dictionary<string, object> data, string category)
        {
            string key = category == "hotel" ? "实付金额" : "金额";
            object value = JsonUtil.Get(data, key);
            double n;
            return value != null && double.TryParse(Convert.ToString(value), out n) ? n : 0;
        }

        private void Append(string text, Font font, Color color)
        {
            int start = _detail.TextLength;
            _detail.AppendText(text);
            _detail.Select(start, text.Length);
            _detail.SelectionFont = font;
            _detail.SelectionColor = color;
            _detail.SelectionStart = _detail.TextLength;
            _detail.SelectionLength = 0;
        }

        private async Task CreateProjectAsync()
        {
            using (CreateExpenseProjectDialog dialog = new CreateExpenseProjectDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/expense", new Dictionary<string, object>
                    {
                        { "name", dialog.ProjectName },
                        { "event", dialog.EventName }
                    });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "创建失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task AddTeamAsync()
        {
            if (_currentPayload == null) return;
            using (TextPromptDialog dialog = new TextPromptDialog("添加队伍", "队伍名称", "例如：硬件组"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> project = JsonUtil.Dict(_currentPayload, "project");
                    await _state.Api.PostObjectAsync("/expense/" + JsonUtil.Int(project, "id") + "/team", new Dictionary<string, object> { { "name", dialog.Value } });
                    await LoadDetailAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "添加失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task AddMemberAsync()
        {
            if (_currentPayload == null) return;
            List<Dictionary<string, object>> teams = JsonUtil.Rows(_currentPayload, "teams");
            if (teams.Count == 0)
            {
                MessageBox.Show("请先添加至少一个队伍。", "缺少队伍", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            Dictionary<string, object> project = JsonUtil.Dict(_currentPayload, "project");
            Dictionary<string, object> team = teams[0];
            using (TextPromptDialog dialog = new TextPromptDialog("添加报销成员", "成员姓名（须与本人认领姓名一致）", "例如：张三"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/expense/" + JsonUtil.Int(project, "id") + "/team/" + JsonUtil.Int(team, "id") + "/member",
                        new Dictionary<string, object> { { "name", dialog.Value } });
                    await LoadDetailAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "添加失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task AddExpenseAsync()
        {
            if (_currentPayload == null) return;
            List<Dictionary<string, object>> teams = JsonUtil.Rows(_currentPayload, "teams");
            List<Dictionary<string, object>> members = JsonUtil.Rows(_currentPayload, "members");
            if (teams.Count == 0 || members.Count == 0)
            {
                MessageBox.Show("请先添加队伍和成员。", "缺少基础数据", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (ExpenseRowDialog dialog = new ExpenseRowDialog(teams, members))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> project = JsonUtil.Dict(_currentPayload, "project");
                    Dictionary<string, object> body = new Dictionary<string, object>
                    {
                        { "category", dialog.CategoryKey },
                        { "data", dialog.BuildData() },
                        { "owner_name", dialog.OwnerName }
                    };
                    if (dialog.TeamId == 0) body["project_pay"] = true;
                    else body["team_id"] = dialog.TeamId;
                    await _state.Api.PostObjectAsync("/expense/o/" + JsonUtil.Str(project, "code") + "/row", body);
                    await LoadDetailAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "保存失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task ToggleStatusAsync()
        {
            if (_currentPayload == null) return;
            Dictionary<string, object> project = JsonUtil.Dict(_currentPayload, "project");
            string status = JsonUtil.Str(project, "status") == "closed" ? "open" : "closed";
            try
            {
                await _state.Api.SendPatchAsync("/expense/" + JsonUtil.Int(project, "id"), new Dictionary<string, object> { { "status", status } });
                await LoadDetailAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "操作失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }
    }
}
