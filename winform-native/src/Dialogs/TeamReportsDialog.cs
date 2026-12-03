using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class TeamReportsDialog : Form
    {
        private readonly AppState _state;
        private readonly int _teamId;
        private readonly bool _canManage;
        private readonly List<Dictionary<string, object>> _members;
        private readonly DataGridView _scheduleGrid;
        private readonly ListBox _dueList;
        private readonly DataGridView _logsGrid;
        private readonly CheckBox _featuredOnly;
        private readonly ComboBox _boardSchedule;
        private readonly DataGridView _boardGrid;
        private readonly Label _status;
        private List<Dictionary<string, object>> _schedules = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _dues = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _logs = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _boardRows = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _boardPeriods = new List<Dictionary<string, object>>();
        private bool _loadingBoard;

        public TeamReportsDialog(AppState state, int teamId, List<Dictionary<string, object>> members, bool canManage)
        {
            _state = state;
            _teamId = teamId;
            _members = members ?? new List<Dictionary<string, object>>();
            _canManage = canManage;
            Text = "小组汇报中心";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(1080, 760);
            MinimumSize = new Size(900, 650);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 78, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "小组汇报中心",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            Label sub = new Label
            {
                Text = "周期任务、自由汇报、打卡看板、评论与优秀汇报统一管理。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 46)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            TabControl tabs = new TabControl
            {
                Dock = DockStyle.Fill,
                Font = Theme.Font(9.2F, FontStyle.Bold),
                Padding = new Point(18, 6)
            };

            TabPage schedulePage = new TabPage("周期任务") { BackColor = Theme.Surface };
            _scheduleGrid = Grid();
            _scheduleGrid.Dock = DockStyle.Fill;
            _scheduleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "title", HeaderText = "任务", FillWeight = 30 });
            _scheduleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "kind", HeaderText = "类型", FillWeight = 16 });
            _scheduleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "cycle", HeaderText = "周期/截止", FillWeight = 30 });
            _scheduleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            _scheduleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "self", HeaderText = "自评要求", FillWeight = 20 });
            Panel scheduleTools = Toolbar();
            ModernButton write = Btn("写汇报", 88, true);
            write.Click += async (s, e) => await WriteReportAsync();
            ModernButton scheduleCreate = Btn("＋ 新建任务", 96, false);
            scheduleCreate.Click += async (s, e) => await SaveScheduleAsync(null);
            ModernButton scheduleEdit = Btn("编辑任务", 82, false);
            scheduleEdit.Click += async (s, e) => await EditScheduleAsync();
            ModernButton scheduleDelete = Btn("删除任务", 82, false);
            scheduleDelete.ForeColor = Theme.Danger;
            scheduleDelete.Click += async (s, e) => await DeleteScheduleAsync();
            ModernButton refresh = Btn("刷新", 66, false);
            refresh.Click += async (s, e) => await LoadAllAsync();
            scheduleTools.Controls.Add(write);
            scheduleTools.Controls.Add(scheduleCreate);
            scheduleTools.Controls.Add(scheduleEdit);
            scheduleTools.Controls.Add(scheduleDelete);
            scheduleTools.Controls.Add(refresh);
            if (!_canManage)
            {
                scheduleCreate.Enabled = false;
                scheduleEdit.Enabled = false;
                scheduleDelete.Enabled = false;
            }
            _dueList = new ListBox
            {
                Dock = DockStyle.Bottom,
                Height = 170,
                Font = Theme.Font(8.9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            schedulePage.Controls.Add(_scheduleGrid);
            schedulePage.Controls.Add(_dueList);
            schedulePage.Controls.Add(scheduleTools);

            TabPage logsPage = new TabPage("汇报时间线") { BackColor = Theme.Surface };
            _logsGrid = Grid();
            _logsGrid.Dock = DockStyle.Fill;
            _logsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "提交时间", FillWeight = 20 });
            _logsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "member", HeaderText = "成员", FillWeight = 14 });
            _logsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "schedule", HeaderText = "周期任务", FillWeight = 20 });
            _logsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "content", HeaderText = "内容摘要", FillWeight = 42 });
            _logsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "score", HeaderText = "评分", FillWeight = 10 });
            _logsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "comments", HeaderText = "评论", FillWeight = 10 });
            Panel logTools = Toolbar();
            ModernButton logWrite = Btn("写汇报", 88, true);
            logWrite.Click += async (s, e) => await WriteReportAsync();
            ModernButton detail = Btn("详情/评论", 96, false);
            detail.Click += (s, e) => OpenReportDetail();
            ModernButton review = Btn("组长评价", 88, false);
            review.Click += async (s, e) => await ReviewReportAsync();
            ModernButton deleteLog = Btn("删除汇报", 86, false);
            deleteLog.ForeColor = Theme.Danger;
            deleteLog.Click += async (s, e) => await DeleteReportAsync();
            _featuredOnly = new CheckBox
            {
                Text = "只看优秀（优秀墙）",
                AutoSize = true,
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Text,
                Margin = new Padding(8, 8, 0, 0)
            };
            _featuredOnly.CheckedChanged += (s, e) => RenderLogs();
            ModernButton logRefresh = Btn("刷新", 66, false);
            logRefresh.Click += async (s, e) => await LoadLogsAsync();
            logTools.Controls.Add(logWrite);
            logTools.Controls.Add(detail);
            logTools.Controls.Add(review);
            logTools.Controls.Add(deleteLog);
            logTools.Controls.Add(_featuredOnly);
            logTools.Controls.Add(logRefresh);
            if (!_canManage) review.Enabled = false;
            logsPage.Controls.Add(_logsGrid);
            logsPage.Controls.Add(logTools);

            TabPage boardPage = new TabPage("打卡看板") { BackColor = Theme.Surface };
            Panel boardTools = Toolbar();
            boardTools.Controls.Add(new Label
            {
                Text = "打卡任务",
                AutoSize = true,
                Font = Theme.Font(8.7F, FontStyle.Bold),
                ForeColor = Theme.Text,
                Margin = new Padding(0, 8, 4, 0)
            });
            _boardSchedule = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Width = 260,
                Font = Theme.Font(9F),
                Margin = new Padding(0, 0, 8, 0)
            };
            _boardSchedule.SelectedIndexChanged += async (s, e) => await LoadBoardAsync();
            ModernButton boardRefresh = Btn("刷新看板", 88, false);
            boardRefresh.Click += async (s, e) => await LoadBoardAsync();
            boardTools.Controls.Add(_boardSchedule);
            boardTools.Controls.Add(boardRefresh);
            _boardGrid = Grid();
            _boardGrid.Dock = DockStyle.Fill;
            _boardGrid.CellDoubleClick += async (s, e) =>
            {
                if (e.RowIndex >= 0 && e.ColumnIndex >= 2) await OpenBoardCellReportAsync(e.RowIndex, e.ColumnIndex - 2);
            };
            boardPage.Controls.Add(_boardGrid);
            boardPage.Controls.Add(boardTools);

            tabs.TabPages.Add(schedulePage);
            tabs.TabPages.Add(logsPage);
            tabs.TabPages.Add(boardPage);

            _status = new Label
            {
                Dock = DockStyle.Bottom,
                Height = 28,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Padding = new Padding(24, 0, 0, 0),
                Text = "正在同步汇报数据…"
            };
            Controls.Add(tabs);
            Controls.Add(_status);
            Controls.Add(header);
            Shown += async (s, e) => await LoadAllAsync();
        }

        private async Task LoadAllAsync()
        {
            _status.Text = "正在同步汇报数据…";
            try
            {
                await LoadSchedulesAsync();
                await LoadLogsAsync();
                await LoadBoardAsync();
                _status.Text = "汇报数据已同步 · " + DateTime.Now.ToString("HH:mm:ss");
            }
            catch (Exception ex) { _status.Text = "加载失败：" + ex.Message; }
        }

        private async Task LoadSchedulesAsync()
        {
            Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/checkin/schedules");
            _schedules = JsonUtil.Rows(result, "schedules");
            _scheduleGrid.Rows.Clear();
            foreach (Dictionary<string, object> schedule in _schedules)
            {
                string kind = JsonUtil.Str(schedule, "kind") == "once" ? "一次性" : "周期";
                string cycle = JsonUtil.Str(schedule, "kind") == "once"
                    ? JsonUtil.Str(schedule, "once_at")
                    : (JsonUtil.Str(schedule, "freq") == "weekly"
                        ? "每周 " + string.Join("、", JsonUtil.Ints(schedule, "weekdays").Select(x => "周" + "一二三四五六日"[x - 1]).ToArray())
                            + " " + JsonUtil.Str(schedule, "due_time")
                        : "每日 " + JsonUtil.Str(schedule, "due_time"));
                List<string> self = new List<string>();
                if (JsonUtil.Bool(schedule, "need_self_progress")) self.Add("进度");
                if (JsonUtil.Bool(schedule, "need_self_rating")) self.Add("星级");
                int idx = _scheduleGrid.Rows.Add(
                    JsonUtil.Str(schedule, "title"), kind, cycle,
                    JsonUtil.Bool(schedule, "active") ? "启用" : "停用",
                    self.Count == 0 ? "无" : string.Join("、", self.ToArray()));
                _scheduleGrid.Rows[idx].Tag = schedule;
            }
            Dictionary<string, object> mine = await _state.Api.GetObjectAsync("/team/" + _teamId + "/checkin/my");
            _dues = JsonUtil.Rows(mine, "dues");
            _dueList.Items.Clear();
            foreach (Dictionary<string, object> due in _dues)
            {
                Dictionary<string, object> schedule = JsonUtil.Dict(due, "schedule");
                _dueList.Items.Add(
                    JsonUtil.Str(schedule, "title") + " · " + JsonUtil.Str(due, "period_key")
                    + " · " + DueStatusText(JsonUtil.Str(due, "status"))
                    + " · 截止 " + JsonUtil.Str(due, "due_at"));
            }
            if (_dues.Count == 0) _dueList.Items.Add("当前没有待提交的周期汇报。");

            int previous = _boardSchedule.SelectedIndex;
            _boardSchedule.Items.Clear();
            foreach (Dictionary<string, object> schedule in _schedules)
                if (JsonUtil.Bool(schedule, "active")) _boardSchedule.Items.Add(new ScheduleItem(schedule));
            if (_boardSchedule.Items.Count > 0)
                _boardSchedule.SelectedIndex = Math.Max(0, Math.Min(previous, _boardSchedule.Items.Count - 1));
        }

        private async Task LoadLogsAsync()
        {
            _logs = await _state.Api.GetRowsAsync("/team/" + _teamId + "/logs?limit=300&meta=1");
            RenderLogs();
        }

        private void RenderLogs()
        {
            _logsGrid.Rows.Clear();
            foreach (Dictionary<string, object> log in _logs)
            {
                if (_featuredOnly.Checked && !JsonUtil.Bool(log, "featured")) continue;
                string preview = HtmlText.ToPlainText(JsonUtil.Str(log, "content")).Replace("\r", " ").Replace("\n", " ");
                if (preview.Length > 110) preview = preview.Substring(0, 109) + "…";
                int idx = _logsGrid.Rows.Add(
                    JsonUtil.Str(log, "create_time"),
                    FirstNonEmpty(JsonUtil.Str(log, "nickname"), "成员"),
                    JsonUtil.Str(log, "schedule_title"),
                    preview,
                    JsonUtil.Int(log, "score") > 0 ? JsonUtil.Int(log, "score") + " 星" : "-",
                    JsonUtil.Rows(log, "comments").Count);
                _logsGrid.Rows[idx].Tag = log;
                if (JsonUtil.Bool(log, "featured")) _logsGrid.Rows[idx].DefaultCellStyle.BackColor = Theme.AccentSoft;
            }
        }

        private async Task WriteReportAsync()
        {
            using (SubmitReportDialog dialog = new SubmitReportDialog(_dues))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> schedule = dialog.SelectedDue == null
                        ? null : JsonUtil.Dict(dialog.SelectedDue, "schedule");
                    string path;
                    Dictionary<string, object> body;
                    if (dialog.FreeReport)
                    {
                        path = "/team/" + _teamId + "/log";
                        body = new Dictionary<string, object>
                        {
                            { "content", dialog.Html },
                            { "attachments", dialog.BuildAttachments() }
                        };
                    }
                    else
                    {
                        path = "/team/" + _teamId + "/checkin/submit";
                        body = new Dictionary<string, object>
                        {
                            { "schedule_id", JsonUtil.Int(schedule, "id") },
                            { "period_key", JsonUtil.Str(dialog.SelectedDue, "period_key") },
                            { "content", dialog.Html },
                            { "attachments", dialog.BuildAttachments() }
                        };
                        if (JsonUtil.Bool(schedule, "need_self_progress")) body["self_progress"] = dialog.SelfProgress;
                        if (JsonUtil.Bool(schedule, "need_self_rating")) body["self_rating"] = dialog.SelfRating;
                    }
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(path, body, 90);
                    MessageBox.Show(JsonUtil.Str(result, "message"), "汇报已提交", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadSchedulesAsync();
                    await LoadLogsAsync();
                    await LoadBoardAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "提交汇报失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task SaveScheduleAsync(Dictionary<string, object> existing)
        {
            if (!_canManage) return;
            using (CheckinScheduleDialog dialog = new CheckinScheduleDialog(existing))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    string path = "/team/" + _teamId + "/checkin/schedules" +
                        (existing == null ? "" : "/" + JsonUtil.Int(existing, "id"));
                    Dictionary<string, object> result;
                    if (existing == null)
                        result = await _state.Api.PostObjectAsync(path, dialog.BuildBody());
                    else
                        result = await _state.Api.PutObjectAsync(path, dialog.BuildBody());
                    MessageBox.Show(JsonUtil.Str(result, "message"), "保存成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadSchedulesAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "保存任务失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task EditScheduleAsync()
        {
            if (_scheduleGrid.SelectedRows.Count == 0) return;
            await SaveScheduleAsync(_scheduleGrid.SelectedRows[0].Tag as Dictionary<string, object>);
        }

        private async Task DeleteScheduleAsync()
        {
            if (!_canManage || _scheduleGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> schedule = _scheduleGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (schedule == null) return;
            if (MessageBox.Show("确定删除打卡任务「" + JsonUtil.Str(schedule, "title") + "」？历史汇报会保留。",
                "删除任务", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/checkin/schedules/" + JsonUtil.Int(schedule, "id"));
                await LoadSchedulesAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除任务失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private void OpenReportDetail()
        {
            Dictionary<string, object> report = SelectedReport();
            if (report == null) return;
            using (ReportCommentsDialog dialog = new ReportCommentsDialog(_state, _teamId, report))
                dialog.ShowDialog(FindForm());
            ReloadLogsQuietly();
        }

        private async Task ReviewReportAsync()
        {
            if (!_canManage) return;
            Dictionary<string, object> report = SelectedReport();
            if (report == null) return;
            if (JsonUtil.Int(report, "schedule_id") <= 0)
            {
                MessageBox.Show("只有周期打卡汇报可以评分。", "无法评价", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (ReportReviewDialog dialog = new ReportReviewDialog(report))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync(
                        "/team/" + _teamId + "/checkin/logs/" + JsonUtil.Int(report, "id") + "/review",
                        new Dictionary<string, object>
                        {
                            { "score", dialog.Score },
                            { "review", dialog.ReviewText },
                            { "featured", dialog.Featured }
                        });
                    await LoadLogsAsync();
                    _status.Text = "汇报评价已保存。";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "评价失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DeleteReportAsync()
        {
            Dictionary<string, object> report = SelectedReport();
            if (report == null) return;
            if (MessageBox.Show("确定删除这条汇报？", "删除汇报", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/log/" + JsonUtil.Int(report, "id"));
                await LoadLogsAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private Dictionary<string, object> SelectedReport()
        {
            if (_logsGrid.SelectedRows.Count == 0) return null;
            return _logsGrid.SelectedRows[0].Tag as Dictionary<string, object>;
        }

        private async Task LoadBoardAsync()
        {
            if (_loadingBoard) return;
            ScheduleItem item = _boardSchedule.SelectedItem as ScheduleItem;
            if (item == null) return;
            _loadingBoard = true;
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(
                    "/team/" + _teamId + "/checkin/schedules/" + JsonUtil.Int(item.Schedule, "id") + "/board");
                _boardRows = JsonUtil.Rows(result, "members");
                _boardPeriods = JsonUtil.Rows(result, "periods");
                _boardGrid.Rows.Clear();
                _boardGrid.Columns.Clear();
                _boardGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "member", HeaderText = "成员", FillWeight = 24 });
                _boardGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "role", HeaderText = "角色", FillWeight = 18 });
                foreach (Dictionary<string, object> period in _boardPeriods)
                {
                    _boardGrid.Columns.Add(new DataGridViewTextBoxColumn
                    {
                        Name = "p_" + JsonUtil.Str(period, "key"),
                        HeaderText = JsonUtil.Str(period, "label"),
                        FillWeight = 16
                    });
                }
                foreach (Dictionary<string, object> member in _boardRows)
                {
                    List<string> values = new List<string>
                    {
                        FirstNonEmpty(JsonUtil.Str(member, "real_name"), JsonUtil.Str(member, "name"), "成员"),
                        JsonUtil.Bool(member, "is_owner") ? "组长" :
                            (JsonUtil.Strings(member, "role_names").Count > 0 ? string.Join("、", JsonUtil.Strings(member, "role_names").ToArray()) : "组员")
                    };
                    foreach (Dictionary<string, object> cell in JsonUtil.Rows(member, "cells"))
                        values.Add(BoardStateText(JsonUtil.Str(cell, "state")));
                    int idx = _boardGrid.Rows.Add(values.ToArray());
                    _boardGrid.Rows[idx].Tag = member;
                }
                _status.Text = "看板已更新。双击有汇报的格子可查看详情。";
            }
            catch (Exception ex) { _status.Text = "看板加载失败：" + ex.Message; }
            finally { _loadingBoard = false; }
        }

        private async Task OpenBoardCellReportAsync(int rowIndex, int periodIndex)
        {
            if (rowIndex < 0 || rowIndex >= _boardRows.Count || periodIndex < 0 || periodIndex >= _boardPeriods.Count) return;
            Dictionary<string, object> member = _boardRows[rowIndex];
            List<Dictionary<string, object>> cells = JsonUtil.Rows(member, "cells");
            if (periodIndex >= cells.Count) return;
            int logId = JsonUtil.Int(cells[periodIndex], "log_id");
            if (logId <= 0)
            {
                MessageBox.Show("该周期没有已提交的汇报。", "暂无汇报", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            try
            {
                List<Dictionary<string, object>> rows = await _state.Api.GetRowsAsync(
                    "/team/" + _teamId + "/checkin/logs/by-ids?ids=" + logId);
                if (rows.Count == 0) return;
                using (ReportCommentsDialog dialog = new ReportCommentsDialog(_state, _teamId, rows[0]))
                    dialog.ShowDialog(FindForm());
                await LoadLogsAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "读取汇报失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async void ReloadLogsQuietly()
        {
            try { await LoadLogsAsync(); }
            catch { }
        }

        private static string DueStatusText(string status)
        {
            if (status == "submitted") return "已提交";
            if (status == "late_window") return "可补交";
            if (status == "missed") return "已错过";
            return "待提交";
        }

        private static string BoardStateText(string state)
        {
            if (state == "on") return "已交";
            if (state == "late") return "迟交";
            if (state == "miss") return "缺卡";
            return "待交";
        }

        private static string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }

        private static DataGridView Grid()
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
            return grid;
        }

        private static FlowLayoutPanel Toolbar()
        {
            return new FlowLayoutPanel
            {
                Dock = DockStyle.Top,
                Height = 54,
                Padding = new Padding(14, 9, 14, 7),
                FlowDirection = FlowDirection.LeftToRight,
                WrapContents = false,
                BackColor = Theme.Surface
            };
        }

        private static ModernButton Btn(string text, int width, bool primary)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(width, 34),
                Margin = new Padding(0, 0, 8, 0),
                BackColor = primary ? Theme.Primary : Theme.Surface,
                ForeColor = primary ? Color.White : Theme.PrimaryDark,
                HoverColor = primary ? Theme.PrimaryDark : Theme.PrimarySoft,
                BorderColor = primary ? Color.Transparent : Theme.Border,
                Font = Theme.Font(8.4F, FontStyle.Bold)
            };
            button.Tag = button.BackColor;
            return button;
        }

        private sealed class ScheduleItem
        {
            public Dictionary<string, object> Schedule { get; private set; }
            private readonly string _text;
            public ScheduleItem(Dictionary<string, object> schedule)
            {
                Schedule = schedule;
                _text = JsonUtil.Str(schedule, "title");
            }
            public override string ToString() { return _text; }
        }
    }
}
