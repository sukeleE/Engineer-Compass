using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class SchedulePage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly DataGridView _grid;
        private readonly Label _detailTitle;
        private readonly Label _detailMeta;
        private readonly CheckedListBox _tasks;
        private readonly RichTextBox _notes;
        private readonly ModernButton _saveButton;
        private readonly Label _status;
        private readonly List<Dictionary<string, object>> _schedules = new List<Dictionary<string, object>>();
        private readonly List<int[]> _taskMap = new List<int[]>();
        private Dictionary<string, object> _selected;
        private bool _updating;

        public SchedulePage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3, BackColor = Theme.Background };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10), Padding = new Padding(14) };
            Label hint = new Label { Text = "勾选任务后点击“保存进度”，修改会同步到网页端与小程序。", ForeColor = Theme.Muted, Font = Theme.Font(8.5F), AutoSize = true, Location = new Point(16, 17) };
            ModernButton refresh = new ModernButton
            {
                Text = "刷新",
                Size = new Size(78, 32),
                BackColor = Theme.Surface,
                ForeColor = Theme.Primary,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(820, 11)
            };
            refresh.Tag = refresh.BackColor;
            refresh.Click += async (s, e) => await LoadAsync();
            toolbar.Controls.Add(hint);
            toolbar.Controls.Add(refresh);
            toolbar.Resize += (s, e) => refresh.Left = toolbar.ClientSize.Width - refresh.Width - 16;

            SplitContainer split = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Vertical,
                SplitterWidth = 8,
                FixedPanel = FixedPanel.Panel1,
                BackColor = Theme.Background
            };
            RoundedPanel listCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12) };
            _grid = new DataGridView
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
                Font = Theme.Font(8.8F),
                RowTemplate = { Height = 48 }
            };
            _grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            _grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            _grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold);
            _grid.ColumnHeadersHeight = 38;
            _grid.DefaultCellStyle.BackColor = Theme.Surface;
            _grid.DefaultCellStyle.ForeColor = Theme.Text;
            _grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            _grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "title", HeaderText = "计划", FillWeight = 56 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "progress", HeaderText = "完成度", FillWeight = 20 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "date", HeaderText = "创建时间", FillWeight = 24 });
            _grid.SelectionChanged += (s, e) => SelectSchedule();
            listCard.Controls.Add(_grid);
            split.Panel1.Controls.Add(listCard);

            RoundedPanel detailCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(20) };
            _detailTitle = new Label { Text = "选择一份计划", Font = Theme.Font(16F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(20, 18) };
            _detailMeta = new Label { Text = "登录后可查看任务、勾选完成并同步进度。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(22, 48) };
            _tasks = new CheckedListBox
            {
                Location = new Point(20, 82),
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9F),
                CheckOnClick = true,
                IntegralHeight = false,
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
            };
            _tasks.ItemCheck += (s, e) => {
                if (_updating) return;
                BeginInvoke(new Action(() => SyncTaskCheck(e.Index)));
            };
            _notes = new RichTextBox
            {
                Location = new Point(20, 330),
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                Font = Theme.Font(8.8F),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right | AnchorStyles.Bottom
            };
            _saveButton = new ModernButton
            {
                Text = "保存进度",
                Size = new Size(112, 36),
                Location = new Point(20, 286),
                Enabled = false,
                Anchor = AnchorStyles.Top | AnchorStyles.Right
            };
            _saveButton.Tag = _saveButton.BackColor;
            _saveButton.Click += async (s, e) => await SaveProgressAsync();
            detailCard.Resize += (s, e) => {
                _tasks.Width = detailCard.ClientSize.Width - 40;
                _tasks.Height = Math.Max(150, detailCard.ClientSize.Height - 420);
                _saveButton.Left = detailCard.ClientSize.Width - _saveButton.Width - 20;
                _notes.Top = _saveButton.Bottom + 16;
                _notes.Width = detailCard.ClientSize.Width - 40;
                _notes.Height = Math.Max(80, detailCard.ClientSize.Height - _notes.Top - 18);
            };
            detailCard.Controls.Add(_notes);
            detailCard.Controls.Add(_saveButton);
            detailCard.Controls.Add(_tasks);
            detailCard.Controls.Add(_detailMeta);
            detailCard.Controls.Add(_detailTitle);
            split.Panel2.Controls.Add(detailCard);

            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);
            _status = new Label { Text = "正在加载日程…", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);

            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 700)
                {
                    split.SplitterDistance = Math.Max(340, (int)(split.Width * 0.38));
                    splitReady = true;
                }
            };
        }

        public async Task LoadAsync()
        {
            if (!_state.IsLoggedIn)
            {
                _status.Text = "请先从个人中心登录账号，或重新启动桌面端登录。";
                _detailTitle.Text = "需要登录";
                _detailMeta.Text = "游客不能读取个人备赛日程。";
                return;
            }
            _status.Text = "正在加载日程…";
            try
            {
                List<Dictionary<string, object>> rows = await _state.Api.GetRowsAsync("/schedule/list");
                _schedules.Clear();
                _schedules.AddRange(rows);
                _grid.Rows.Clear();
                foreach (Dictionary<string, object> row in rows)
                {
                    Dictionary<string, object> plan = JsonUtil.Dict(row, "plan");
                    List<Dictionary<string, object>> phases = JsonUtil.Rows(plan, "phases");
                    int total = 0;
                    int done = 0;
                    foreach (Dictionary<string, object> phase in phases)
                    {
                        foreach (Dictionary<string, object> task in JsonUtil.Rows(phase, "tasks"))
                        {
                            total++;
                            if (JsonUtil.Bool(task, "done")) done++;
                        }
                    }
                    string compName = JsonUtil.Str(row, "comp_name");
                    string summary = JsonUtil.Str(plan, "summary");
                    string title = string.IsNullOrWhiteSpace(compName) ? UiText.Short(summary, 28) : compName;
                    int index = _grid.Rows.Add(title, total > 0 ? Math.Round(done * 100.0 / total) + "%" : "—", JsonUtil.Str(row, "create_time"));
                    _grid.Rows[index].Tag = row;
                }
                _status.Text = "共 " + rows.Count + " 份计划 · 勾选任务后记得保存";
                if (_grid.Rows.Count > 0)
                {
                    _grid.Rows[0].Selected = true;
                    _grid.CurrentCell = _grid.Rows[0].Cells[0];
                    SelectSchedule();
                }
                else
                {
                    _detailTitle.Text = "还没有备赛计划";
                    _detailMeta.Text = "可在“竞赛库”选择竞赛并生成 AI 计划。";
                }
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private void SelectSchedule()
        {
            if (_grid.SelectedRows.Count == 0) return;
            Dictionary<string, object> row = _grid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (row == null) return;
            _selected = row;
            Dictionary<string, object> plan = JsonUtil.Dict(row, "plan");
            List<Dictionary<string, object>> phases = JsonUtil.Rows(plan, "phases");
            _detailTitle.Text = string.IsNullOrWhiteSpace(JsonUtil.Str(row, "comp_name")) ? "我的备赛计划" : JsonUtil.Str(row, "comp_name");
            _detailMeta.Text = UiText.Short(JsonUtil.Str(plan, "summary"), 92);
            _tasks.Items.Clear();
            _taskMap.Clear();
            _updating = true;
            for (int pi = 0; pi < phases.Count; pi++)
            {
                Dictionary<string, object> phase = phases[pi];
                string phaseName = JsonUtil.Str(phase, "phase");
                string date = JsonUtil.Str(phase, "date");
                _tasks.Items.Add("—— " + phaseName + (string.IsNullOrWhiteSpace(date) ? "" : " · " + date));
                _taskMap.Add(new[] { -1, -1 });
                List<Dictionary<string, object>> tasks = JsonUtil.Rows(phase, "tasks");
                for (int ti = 0; ti < tasks.Count; ti++)
                {
                    Dictionary<string, object> task = tasks[ti];
                    int idx = _tasks.Items.Add(JsonUtil.Str(task, "text"));
                    _taskMap.Add(new[] { pi, ti });
                    _tasks.SetItemChecked(idx, JsonUtil.Bool(task, "done"));
                }
            }
            _updating = false;
            _saveButton.Enabled = phases.Count > 0;
            _notes.Clear();
            _notes.SelectionFont = Theme.Font(9F, FontStyle.Bold);
            _notes.SelectionColor = Theme.Text;
            _notes.AppendText("阶段达标要求\n");
            _notes.SelectionFont = Theme.Font(8.7F);
            _notes.SelectionColor = Theme.Muted;
            foreach (Dictionary<string, object> phase in phases)
            {
                string check = JsonUtil.Str(phase, "check_standard");
                if (!string.IsNullOrWhiteSpace(check))
                {
                    _notes.AppendText("· " + JsonUtil.Str(phase, "phase") + "：" + check + "\n");
                }
            }
        }

        private void SyncTaskCheck(int index)
        {
            if (_selected == null || index < 0 || index >= _taskMap.Count) return;
            int[] map = _taskMap[index];
            if (map[0] < 0) return;
            Dictionary<string, object> plan = JsonUtil.Dict(_selected, "plan");
            List<Dictionary<string, object>> phases = JsonUtil.Rows(plan, "phases");
            if (map[0] >= phases.Count) return;
            List<Dictionary<string, object>> tasks = JsonUtil.Rows(phases[map[0]], "tasks");
            if (map[1] >= tasks.Count) return;
            tasks[map[1]]["done"] = _tasks.GetItemChecked(index);
            _saveButton.Enabled = true;
            _status.Text = "任务状态已修改，尚未保存。";
        }

        private async Task SaveProgressAsync()
        {
            if (_selected == null) return;
            _saveButton.Enabled = false;
            _saveButton.Text = "保存中…";
            try
            {
                int id = JsonUtil.Int(_selected, "id");
                Dictionary<string, object> plan = JsonUtil.Dict(_selected, "plan");
                await _state.Api.PostObjectAsync("/schedule/" + id + "/edit", new Dictionary<string, object> { { "plan_json", plan } });
                _status.Text = "进度已保存并同步到其他端。";
                MessageBox.Show("任务进度已保存。", "已同步", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                _status.Text = "保存失败：" + ex.Message;
                MessageBox.Show(ex.Message, "保存失败", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            finally
            {
                _saveButton.Enabled = true;
                _saveButton.Text = "保存进度";
            }
        }
    }
}
