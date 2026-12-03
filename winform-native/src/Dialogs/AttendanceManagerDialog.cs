using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AttendanceManagerDialog : Form
    {
        private readonly AppState _state;
        private readonly int _teamId;
        private readonly List<Dictionary<string, object>> _members;
        private readonly List<Dictionary<string, object>> _roles;
        private readonly Label _status;
        private readonly DateTimePicker _boardDate;
        private readonly DataGridView _boardGrid;
        private readonly Label _boardInfo;
        private readonly DataGridView _leaveGrid;
        private readonly DataGridView _codeGrid;
        private readonly DataGridView _statsGrid;
        private readonly TextBox _statsMonth;
        private Dictionary<string, object> _policy = new Dictionary<string, object>();
        private List<Dictionary<string, object>> _slots = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _boardRows = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _codes = new List<Dictionary<string, object>>();

        public AttendanceManagerDialog(AppState state, int teamId,
            List<Dictionary<string, object>> members, List<Dictionary<string, object>> roles)
        {
            _state = state;
            _teamId = teamId;
            _members = members ?? new List<Dictionary<string, object>>();
            _roles = roles ?? new List<Dictionary<string, object>>();
            Text = "考勤中心";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(1040, 700);
            MinimumSize = new Size(860, 600);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 74, BackColor = Theme.Background, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "考勤中心",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            Label sub = new Label
            {
                Text = "日看板、请假审批、签到码和月度统计集中处理。",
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

            TabPage boardPage = new TabPage("日看板") { BackColor = Theme.Surface };
            Panel boardTools = Toolbar();
            Label dateLabel = ToolLabel("日期");
            boardTools.Controls.Add(dateLabel);
            _boardDate = new DateTimePicker
            {
                Width = 126,
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd",
                Value = DateTime.Today,
                Margin = new Padding(4, 0, 8, 0)
            };
            _boardDate.ValueChanged += async (s, e) => await LoadBoardAsync();
            ModernButton boardRefresh = Btn("刷新", 72, false);
            boardRefresh.Click += async (s, e) => await LoadBoardAsync();
            ModernButton proxy = Btn("代签选中成员", 108, true);
            proxy.Click += async (s, e) => await ProxyAsync();
            boardTools.Controls.Add(_boardDate);
            boardTools.Controls.Add(boardRefresh);
            boardTools.Controls.Add(proxy);
            _boardInfo = new Label
            {
                Dock = DockStyle.Top,
                Height = 34,
                Padding = new Padding(16, 8, 0, 0),
                ForeColor = Theme.Muted,
                Font = Theme.Font(8.6F)
            };
            _boardGrid = Grid();
            boardPage.Controls.Add(_boardGrid);
            boardPage.Controls.Add(_boardInfo);
            boardPage.Controls.Add(boardTools);

            TabPage leavePage = new TabPage("请假审批") { BackColor = Theme.Surface };
            Panel leaveTools = Toolbar();
            ModernButton leaveRefresh = Btn("刷新", 72, false);
            leaveRefresh.Click += async (s, e) => await LoadLeavesAsync();
            ModernButton approve = Btn("批准", 72, true);
            approve.Click += async (s, e) => await ReviewLeaveAsync("approved");
            ModernButton reject = Btn("驳回", 72, false);
            reject.ForeColor = Theme.Danger;
            reject.Click += async (s, e) => await ReviewLeaveAsync("rejected");
            ModernButton deleteLeave = Btn("删除", 72, false);
            deleteLeave.Click += async (s, e) => await DeleteLeaveAsync();
            leaveTools.Controls.Add(leaveRefresh);
            leaveTools.Controls.Add(approve);
            leaveTools.Controls.Add(reject);
            leaveTools.Controls.Add(deleteLeave);
            _leaveGrid = Grid();
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "member", HeaderText = "成员", FillWeight = 16 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "range", HeaderText = "日期", FillWeight = 24 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "type", HeaderText = "类型", FillWeight = 10 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "reason", HeaderText = "原因", FillWeight = 30 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "review", HeaderText = "审批", FillWeight = 18 });
            leavePage.Controls.Add(_leaveGrid);
            leavePage.Controls.Add(leaveTools);

            TabPage codePage = new TabPage("签到码") { BackColor = Theme.Surface };
            Panel codeTools = Toolbar();
            ModernButton codeCreate = Btn("发布签到码", 100, true);
            codeCreate.Click += async (s, e) => await CreateCodeAsync();
            ModernButton codeRefresh = Btn("刷新", 72, false);
            codeRefresh.Click += async (s, e) => await LoadCodesAsync();
            ModernButton codeCopy = Btn("复制签到码", 96, false);
            codeCopy.Click += (s, e) => CopyCode();
            ModernButton codeDisable = Btn("停用", 72, false);
            codeDisable.ForeColor = Theme.Danger;
            codeDisable.Click += async (s, e) => await DisableCodeAsync();
            codeTools.Controls.Add(codeCreate);
            codeTools.Controls.Add(codeRefresh);
            codeTools.Controls.Add(codeCopy);
            codeTools.Controls.Add(codeDisable);
            _codeGrid = Grid();
            _codeGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "code", HeaderText = "签到码", FillWeight = 16 });
            _codeGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "slot", HeaderText = "时段", FillWeight = 18 });
            _codeGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            _codeGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "expires", HeaderText = "失效时间", FillWeight = 24 });
            _codeGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "uses", HeaderText = "使用次数", FillWeight = 14 });
            _codeGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "creator", HeaderText = "发布人", FillWeight = 16 });
            codePage.Controls.Add(_codeGrid);
            codePage.Controls.Add(codeTools);

            TabPage statsPage = new TabPage("月度统计") { BackColor = Theme.Surface };
            Panel statsTools = Toolbar();
            statsTools.Controls.Add(ToolLabel("月份"));
            _statsMonth = new TextBox
            {
                Width = 90,
                Text = DateTime.Today.ToString("yyyy-MM"),
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                Margin = new Padding(4, 0, 8, 0)
            };
            statsTools.Controls.Add(_statsMonth);
            ModernButton statsRefresh = Btn("刷新", 72, true);
            statsRefresh.Click += async (s, e) => await LoadStatsAsync();
            ModernButton statsExport = Btn("导出 CSV", 88, false);
            statsExport.Click += (s, e) => ExportStatsCsv();
            statsTools.Controls.Add(statsRefresh);
            statsTools.Controls.Add(statsExport);
            _statsGrid = Grid();
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "member", HeaderText = "成员", FillWeight = 24 });
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "normal", HeaderText = "正常", FillWeight = 10 });
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "late", HeaderText = "迟到", FillWeight = 10 });
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "leave", HeaderText = "请假", FillWeight = 10 });
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "pending", HeaderText = "待批", FillWeight = 10 });
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "absent", HeaderText = "缺勤", FillWeight = 10 });
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "total", HeaderText = "应签", FillWeight = 10 });
            _statsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "rate", HeaderText = "出勤率", FillWeight = 12 });
            statsPage.Controls.Add(_statsGrid);
            statsPage.Controls.Add(statsTools);

            tabs.TabPages.Add(boardPage);
            tabs.TabPages.Add(leavePage);
            tabs.TabPages.Add(codePage);
            tabs.TabPages.Add(statsPage);

            _status = new Label
            {
                Dock = DockStyle.Bottom,
                Height = 28,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Padding = new Padding(24, 0, 0, 0),
                Text = "正在同步考勤数据…"
            };
            Controls.Add(tabs);
            Controls.Add(_status);
            Controls.Add(header);
            Shown += async (s, e) => await LoadAllAsync();
        }

        private async Task LoadAllAsync()
        {
            _status.Text = "正在同步考勤数据…";
            try
            {
                Dictionary<string, object> settings = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/settings");
                _policy = JsonUtil.Dict(settings, "settings");
                _slots = JsonUtil.Rows(_policy, "slots");
                await LoadBoardAsync();
                await LoadLeavesAsync();
                await LoadCodesAsync();
                await LoadStatsAsync();
                _status.Text = "考勤数据已同步 · " + DateTime.Now.ToString("HH:mm:ss");
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private async Task LoadBoardAsync()
        {
            try
            {
                string date = _boardDate.Value.ToString("yyyy-MM-dd");
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(
                    "/team/" + _teamId + "/attendance/board?date=" + Uri.EscapeDataString(date));
                _boardRows = JsonUtil.Rows(result, "rows");
                bool working = JsonUtil.Bool(result, "working");
                List<Dictionary<string, object>> slots = JsonUtil.Rows(result, "slots");
                _boardInfo.Text = working
                    ? date + " · " + _boardRows.Count + " 名成员 · " + slots.Count + " 个时段"
                    : date + " 不是考勤工作日";
                _boardGrid.Rows.Clear();
                _boardGrid.Columns.Clear();
                _boardGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "member", HeaderText = "成员", FillWeight = 20 });
                _boardGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "role", HeaderText = "角色", FillWeight = 16 });
                foreach (Dictionary<string, object> slot in slots)
                {
                    _boardGrid.Columns.Add(new DataGridViewTextBoxColumn
                    {
                        Name = "slot_" + JsonUtil.Str(slot, "id"),
                        HeaderText = JsonUtil.Str(slot, "name") + "\r\n" + JsonUtil.Str(slot, "start") + "-" + JsonUtil.Str(slot, "end"),
                        FillWeight = 18
                    });
                }
                foreach (Dictionary<string, object> row in _boardRows)
                {
                    List<string> values = new List<string>
                    {
                        FirstNonEmpty(JsonUtil.Str(row, "real_name"), JsonUtil.Str(row, "nickname"), "成员"),
                        JsonUtil.Bool(row, "is_owner") ? "组长" :
                            (JsonUtil.Strings(row, "role_names").Count > 0 ? string.Join("、", JsonUtil.Strings(row, "role_names").ToArray()) : "组员")
                    };
                    foreach (Dictionary<string, object> cell in JsonUtil.Rows(row, "cells"))
                    {
                        Dictionary<string, object> record = JsonUtil.Dict(cell, "record");
                        string status = AttendanceText(JsonUtil.Str(cell, "status"));
                        string time = JsonUtil.Str(record, "checkin_time");
                        values.Add(status + (string.IsNullOrWhiteSpace(time) ? "" : "\r\n" + time));
                    }
                    int idx = _boardGrid.Rows.Add(values.ToArray());
                    _boardGrid.Rows[idx].Tag = row;
                }
                _status.Text = "日看板已刷新。";
            }
            catch (Exception ex) { _status.Text = "看板加载失败：" + ex.Message; }
        }

        private async Task LoadLeavesAsync()
        {
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/leaves");
                _leaveGrid.Rows.Clear();
                foreach (Dictionary<string, object> leave in JsonUtil.Rows(result, "leaves"))
                {
                    string range = JsonUtil.Str(leave, "start_date");
                    if (JsonUtil.Str(leave, "end_date") != range) range += " 至 " + JsonUtil.Str(leave, "end_date");
                    string review = FirstNonEmpty(JsonUtil.Str(leave, "reviewer_name"), JsonUtil.Str(leave, "review_note"));
                    int idx = _leaveGrid.Rows.Add(
                        FirstNonEmpty(JsonUtil.Str(leave, "real_name"), JsonUtil.Str(leave, "nickname"), "成员"),
                        range,
                        JsonUtil.Str(leave, "leave_type"),
                        JsonUtil.Str(leave, "reason"),
                        LeaveStatusText(JsonUtil.Str(leave, "status")),
                        review
                    );
                    _leaveGrid.Rows[idx].Tag = leave;
                }
            }
            catch (Exception ex) { _status.Text = "请假记录加载失败：" + ex.Message; }
        }

        private async Task ReviewLeaveAsync(string status)
        {
            if (_leaveGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> leave = _leaveGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (leave == null) return;
            if (JsonUtil.Str(leave, "status") != "pending")
            {
                MessageBox.Show("该请假单已经处理。", "无法审批", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            string note = "";
            if (status == "rejected")
            {
                using (TextPromptDialog dialog = new TextPromptDialog("驳回请假", "驳回原因", "请填写驳回原因"))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                    note = dialog.Value;
                }
            }
            try
            {
                await _state.Api.PutObjectAsync("/team/" + _teamId + "/attendance/leaves/" + JsonUtil.Int(leave, "id") + "/status",
                    new Dictionary<string, object> { { "status", status }, { "review_note", note } });
                await LoadLeavesAsync();
                _status.Text = status == "approved" ? "请假已批准。" : "请假已驳回。";
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "审批失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task DeleteLeaveAsync()
        {
            if (_leaveGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> leave = _leaveGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (leave == null) return;
            if (JsonUtil.Str(leave, "status") == "approved")
            {
                MessageBox.Show("已批准的请假不能删除。", "无法删除", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (MessageBox.Show("确定删除该请假记录？", "删除请假", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/attendance/leaves/" + JsonUtil.Int(leave, "id"));
                await LoadLeavesAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task LoadCodesAsync()
        {
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/codes");
                _codes = JsonUtil.Rows(result, "codes");
                _codeGrid.Rows.Clear();
                foreach (Dictionary<string, object> code in _codes)
                {
                    int idx = _codeGrid.Rows.Add(
                        JsonUtil.Str(code, "code"),
                        JsonUtil.Str(code, "slot_name"),
                        JsonUtil.Str(code, "status") == "active" ? "有效" : "已停用",
                        JsonUtil.Str(code, "expires_at"),
                        JsonUtil.Int(code, "use_count") + " / " +
                            (JsonUtil.Int(code, "max_uses") == 0 ? "不限" : JsonUtil.Int(code, "max_uses").ToString()),
                        JsonUtil.Str(code, "creator_name")
                    );
                    _codeGrid.Rows[idx].Tag = code;
                }
            }
            catch (Exception ex) { _status.Text = "签到码加载失败：" + ex.Message; }
        }

        private async Task CreateCodeAsync()
        {
            using (AttendanceCodeDialog dialog = new AttendanceCodeDialog(_slots))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/team/" + _teamId + "/attendance/codes",
                        new Dictionary<string, object>
                        {
                            { "date", DateTime.Today.ToString("yyyy-MM-dd") },
                            { "slot_id", dialog.SlotId },
                            { "max_uses", dialog.MaxUses }
                        });
                    await LoadCodesAsync();
                    try { Clipboard.SetText(JsonUtil.Str(result, "code")); } catch { }
                    MessageBox.Show("签到码：" + JsonUtil.Str(result, "code") + "\r\n已复制到剪贴板。",
                        "签到码已发布", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "发布签到码失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private void CopyCode()
        {
            if (_codeGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> code = _codeGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (code == null) return;
            try { Clipboard.SetText(JsonUtil.Str(code, "code")); _status.Text = "签到码已复制。"; }
            catch (Exception ex) { MessageBox.Show(ex.Message, "复制失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task DisableCodeAsync()
        {
            if (_codeGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> code = _codeGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (code == null) return;
            if (MessageBox.Show("确定停用签到码 " + JsonUtil.Str(code, "code") + "？", "停用签到码",
                MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/attendance/codes/" + JsonUtil.Int(code, "id"));
                await LoadCodesAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "停用失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task LoadStatsAsync()
        {
            string month = (_statsMonth.Text ?? "").Trim();
            if (!System.Text.RegularExpressions.Regex.IsMatch(month, @"^\d{4}-\d{2}$"))
            {
                month = DateTime.Today.ToString("yyyy-MM");
                _statsMonth.Text = month;
            }
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(
                    "/team/" + _teamId + "/attendance/stats?month=" + Uri.EscapeDataString(month));
                _statsGrid.Rows.Clear();
                foreach (Dictionary<string, object> row in JsonUtil.Rows(result, "rows"))
                {
                    int normal = JsonUtil.Int(row, "normal");
                    int late = JsonUtil.Int(row, "late");
                    int total = JsonUtil.Int(row, "total");
                    int rate = total > 0 ? (int)Math.Round((normal + late) * 100.0 / total) : 0;
                    int idx = _statsGrid.Rows.Add(
                        FirstNonEmpty(JsonUtil.Str(row, "real_name"), JsonUtil.Str(row, "nickname"), "成员"),
                        normal, late, JsonUtil.Int(row, "leave"), JsonUtil.Int(row, "leave_pending"),
                        JsonUtil.Int(row, "absent"), total, rate + "%"
                    );
                    _statsGrid.Rows[idx].Tag = row;
                }
                _status.Text = month + " 考勤统计已刷新。";
            }
            catch (Exception ex) { _status.Text = "统计加载失败：" + ex.Message; }
        }

        private void ExportStatsCsv()
        {
            if (_statsGrid.Rows.Count == 0)
            {
                MessageBox.Show("暂无可导出的统计数据。", "没有数据", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (SaveFileDialog dialog = new SaveFileDialog
            {
                Title = "导出考勤统计",
                Filter = "CSV 文件|*.csv",
                FileName = "考勤统计_" + (_statsMonth.Text ?? DateTime.Today.ToString("yyyy-MM")) + ".csv"
            })
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    StringBuilder sb = new StringBuilder();
                    sb.AppendLine("成员,正常,迟到,请假,待批,缺勤,应签,出勤率");
                    foreach (DataGridViewRow row in _statsGrid.Rows)
                    {
                        List<string> values = new List<string>();
                        foreach (DataGridViewCell cell in row.Cells)
                            values.Add("\"" + Convert.ToString(cell.Value).Replace("\"", "\"\"") + "\"");
                        sb.AppendLine(string.Join(",", values.ToArray()));
                    }
                    File.WriteAllText(dialog.FileName, sb.ToString(), new UTF8Encoding(true));
                    _status.Text = "已导出：" + Path.GetFileName(dialog.FileName);
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "导出失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task ProxyAsync()
        {
            if (_boardGrid.SelectedRows.Count == 0)
            {
                MessageBox.Show("请先在日看板选择需要代签的成员。", "未选择成员", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            Dictionary<string, object> row = _boardGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (row == null) return;
            string name = FirstNonEmpty(JsonUtil.Str(row, "real_name"), JsonUtil.Str(row, "nickname"), "成员");
            using (AttendanceProxyDialog dialog = new AttendanceProxyDialog(name, _slots))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/team/" + _teamId + "/attendance/checkin/proxy",
                        new Dictionary<string, object>
                        {
                            { "user_id", JsonUtil.Int(row, "id") },
                            { "date", dialog.Date },
                            { "slot_id", dialog.SlotId },
                            { "time", dialog.Time },
                            { "note", dialog.Note }
                        });
                    MessageBox.Show(JsonUtil.Str(result, "message"), "代签结果", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadBoardAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "代签失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private static string AttendanceText(string status)
        {
            if (status == "normal") return "正常";
            if (status == "late") return "迟到";
            if (status == "leave") return "请假";
            if (status == "leave_pending") return "请假待批";
            if (status == "absent") return "缺勤";
            if (status == "can_checkin") return "可打卡";
            if (status == "waiting") return "未开始";
            return status;
        }

        private static string LeaveStatusText(string status)
        {
            if (status == "approved") return "已批准";
            if (status == "rejected") return "已驳回";
            return "待审批";
        }

        private static string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }

        private static Label ToolLabel(string text)
        {
            return new Label { Text = text, AutoSize = true, Font = Theme.Font(8.7F, FontStyle.Bold), ForeColor = Theme.Text, Margin = new Padding(0, 8, 0, 0) };
        }

        private static Panel Toolbar()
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

        private static DataGridView Grid()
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
                RowTemplate = { Height = 46 }
            };
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(7.9F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 42;
            grid.DefaultCellStyle.BackColor = Theme.Surface;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            return grid;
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
                BorderColor = primary ? Color.Transparent : Theme.Border
            };
            button.Tag = button.BackColor;
            return button;
        }
    }
}
