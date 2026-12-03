using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class MyAttendanceDialog : Form
    {
        private readonly AppState _state;
        private readonly int _teamId;
        private readonly DataGridView _leaveGrid;
        private readonly DataGridView _makeupGrid;
        private readonly Label _status;

        public MyAttendanceDialog(AppState state, int teamId)
        {
            _state = state;
            _teamId = teamId;
            Text = "我的请假与补签";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(900, 620);
            MinimumSize = new Size(760, 520);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 76, BackColor = Theme.Background, Padding = new Padding(24, 16, 24, 8) };
            Label title = new Label
            {
                Text = "我的请假与补签",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 16)
            };
            Label sub = new Label
            {
                Text = "查看请假审批结果，并在规定时间内完成补签。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 48)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            TabControl tabs = new TabControl
            {
                Dock = DockStyle.Fill,
                Font = Theme.Font(9.2F, FontStyle.Bold),
                Padding = new Point(18, 6)
            };
            TabPage leavePage = new TabPage("请假记录") { BackColor = Theme.Surface };
            _leaveGrid = Grid();
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "range", HeaderText = "日期", FillWeight = 24 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "type", HeaderText = "类型", FillWeight = 14 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "reason", HeaderText = "原因", FillWeight = 36 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 16 });
            _leaveGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "review", HeaderText = "审批信息", FillWeight = 30 });
            Panel leaveBar = Bar();
            ModernButton refreshLeaves = Btn("刷新", 72, false);
            refreshLeaves.Click += async (s, e) => await LoadAsync();
            ModernButton deleteLeave = Btn("删除未批准请假", 126, false);
            deleteLeave.Click += async (s, e) => await DeleteLeaveAsync();
            leaveBar.Controls.Add(refreshLeaves);
            leaveBar.Controls.Add(deleteLeave);
            leavePage.Controls.Add(_leaveGrid);
            leavePage.Controls.Add(leaveBar);

            TabPage makeupPage = new TabPage("请假补签") { BackColor = Theme.Surface };
            _makeupGrid = Grid();
            _makeupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "planned", HeaderText = "计划补签", FillWeight = 24 });
            _makeupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "minutes", HeaderText = "时长", FillWeight = 12 });
            _makeupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 16 });
            _makeupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "checkin", HeaderText = "补签签到", FillWeight = 24 });
            _makeupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "checkout", HeaderText = "补签完成", FillWeight = 24 });
            Panel makeupBar = Bar();
            ModernButton makeupCheckin = Btn("补签签到", 92, true);
            makeupCheckin.Click += async (s, e) => await MakeupAsync(true);
            ModernButton makeupCheckout = Btn("完成补签", 92, true);
            makeupCheckout.Click += async (s, e) => await MakeupAsync(false);
            ModernButton refreshMakeup = Btn("刷新", 72, false);
            refreshMakeup.Click += async (s, e) => await LoadAsync();
            makeupBar.Controls.Add(makeupCheckin);
            makeupBar.Controls.Add(makeupCheckout);
            makeupBar.Controls.Add(refreshMakeup);
            makeupPage.Controls.Add(_makeupGrid);
            makeupPage.Controls.Add(makeupBar);
            tabs.TabPages.Add(leavePage);
            tabs.TabPages.Add(makeupPage);

            _status = new Label
            {
                Text = "正在加载…",
                Dock = DockStyle.Bottom,
                Height = 28,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Padding = new Padding(24, 0, 0, 0)
            };
            Controls.Add(tabs);
            Controls.Add(_status);
            Controls.Add(header);
            Shown += async (s, e) => await LoadAsync();
        }

        private async Task LoadAsync()
        {
            _status.Text = "正在同步请假与补签记录…";
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/my");
                _leaveGrid.Rows.Clear();
                foreach (Dictionary<string, object> leave in JsonUtil.Rows(result, "leaves"))
                {
                    string range = JsonUtil.Str(leave, "start_date");
                    if (JsonUtil.Str(leave, "end_date") != range) range += " 至 " + JsonUtil.Str(leave, "end_date");
                    string review = JsonUtil.Str(leave, "review_note");
                    if (string.IsNullOrWhiteSpace(review)) review = JsonUtil.Str(leave, "reviewer_name");
                    int idx = _leaveGrid.Rows.Add(
                        range,
                        JsonUtil.Str(leave, "leave_type"),
                        JsonUtil.Str(leave, "reason"),
                        LeaveStatusText(JsonUtil.Str(leave, "status")),
                        review
                    );
                    _leaveGrid.Rows[idx].Tag = leave;
                }
                _makeupGrid.Rows.Clear();
                foreach (Dictionary<string, object> makeup in JsonUtil.Rows(result, "makeups"))
                {
                    bool missed = JsonUtil.Str(makeup, "status") == "missed";
                    int idx = _makeupGrid.Rows.Add(
                        JsonUtil.Str(makeup, "planned_at"),
                        JsonUtil.Int(makeup, "minutes_required") + " 分钟",
                        MakeupStatusText(JsonUtil.Str(makeup, "status")),
                        JsonUtil.Str(makeup, "checkin_time"),
                        JsonUtil.Str(makeup, "checkout_time")
                    );
                    _makeupGrid.Rows[idx].Tag = makeup;
                    if (missed) _makeupGrid.Rows[idx].DefaultCellStyle.ForeColor = Theme.Muted;
                }
                _status.Text = "请假 " + _leaveGrid.Rows.Count + " 条 · 补签 " + _makeupGrid.Rows.Count + " 条";
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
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
            if (MessageBox.Show("确定删除这条请假记录？", "删除请假", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/attendance/leaves/" + JsonUtil.Int(leave, "id"));
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task MakeupAsync(bool checkin)
        {
            if (_makeupGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> makeup = _makeupGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (makeup == null) return;
            try
            {
                string action = checkin ? "checkin" : "checkout";
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                    "/team/" + _teamId + "/attendance/makeup/" + JsonUtil.Int(makeup, "id") + "/" + action,
                    new Dictionary<string, object>());
                MessageBox.Show(JsonUtil.Str(result, "message"), "补签结果", MessageBoxButtons.OK, MessageBoxIcon.Information);
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "补签失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private static string LeaveStatusText(string status)
        {
            if (status == "approved") return "已批准";
            if (status == "rejected") return "已驳回";
            return "待审批";
        }

        private static string MakeupStatusText(string status)
        {
            if (status == "pending") return "待补签";
            if (status == "checkin") return "补签中";
            if (status == "completed") return "已完成";
            if (status == "missed") return "已错过";
            return status;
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
                Font = Theme.Font(8.8F),
                RowTemplate = { Height = 42 }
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

        private static FlowLayoutPanel Bar()
        {
            return new FlowLayoutPanel
            {
                Dock = DockStyle.Bottom,
                Height = 54,
                Padding = new Padding(16, 12, 16, 8),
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
                BorderColor = primary ? Color.Transparent : Theme.Border
            };
            button.Tag = button.BackColor;
            return button;
        }
    }
}
