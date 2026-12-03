using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AttendanceSettingsDialog : Form
    {
        private readonly AppState _state;
        private readonly int _teamId;
        private readonly List<Dictionary<string, object>> _members;
        private readonly List<Dictionary<string, object>> _roles;
        private readonly TextBox _name;
        private readonly CheckBox _active;
        private readonly CheckedListBox _workdays;
        private readonly DataGridView _slotsGrid;
        private readonly ComboBox _scopeType;
        private readonly CheckedListBox _scopeList;
        private readonly CheckedListBox _managers;
        private readonly ComboBox _leaveMode;
        private readonly CheckBox _allowMakeup;
        private readonly NumericUpDown _makeupMinutes;
        private readonly DateTimePicker _startDate;
        private readonly DateTimePicker _endDate;
        private readonly DataGridView _exceptionsGrid;
        private readonly Label _status;
        private readonly ModernButton _save;
        private Dictionary<string, object> _policy;

        public AttendanceSettingsDialog(AppState state, int teamId,
            Dictionary<string, object> policy,
            List<Dictionary<string, object>> members,
            List<Dictionary<string, object>> roles)
        {
            _state = state;
            _teamId = teamId;
            _policy = policy ?? new Dictionary<string, object>();
            _members = members ?? new List<Dictionary<string, object>>();
            _roles = roles ?? new List<Dictionary<string, object>>();
            Text = "考勤设置";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(900, 760);
            MinimumSize = new Size(780, 660);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 72, BackColor = Theme.Background, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "考勤规则设置",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            Label sub = new Label
            {
                Text = "设置工作日、时段、考勤范围、负责人、请假与补签规则。",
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

            TabPage basic = new TabPage("基本规则") { BackColor = Theme.Surface, Padding = new Padding(18) };
            Label nameLabel = FieldLabel("规则名称", 20, 18);
            _name = new TextBox
            {
                Location = new Point(22, 41),
                Size = new Size(300, 34),
                MaxLength = 30,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White,
                Text = JsonUtil.Str(_policy, "name")
            };
            _active = new CheckBox
            {
                Text = "启用考勤",
                Location = new Point(344, 44),
                AutoSize = true,
                Font = Theme.Font(9F),
                Checked = JsonUtil.Bool(_policy, "active")
            };
            Label workdaysLabel = FieldLabel("工作日", 20, 88);
            _workdays = new CheckedListBox
            {
                Location = new Point(22, 111),
                Size = new Size(180, 126),
                CheckOnClick = true,
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            string[] dayNames = { "周一", "周二", "周三", "周四", "周五", "周六", "周日" };
            List<int> workdays = JsonUtil.Ints(_policy, "workdays");
            for (int i = 0; i < dayNames.Length; i++) _workdays.Items.Add(dayNames[i], workdays.Contains(i + 1));
            Label leaveLabel = FieldLabel("请假模式", 220, 88);
            _leaveMode = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(222, 111),
                Size = new Size(170, 34),
                Font = Theme.Font(9F)
            };
            _leaveMode.Items.Add("需负责人审批");
            _leaveMode.Items.Add("仅登记");
            _leaveMode.SelectedIndex = JsonUtil.Str(_policy, "leave_mode") == "register" ? 1 : 0;
            _allowMakeup = new CheckBox
            {
                Text = "允许请假补签",
                Location = new Point(222, 158),
                AutoSize = true,
                Font = Theme.Font(9F),
                Checked = JsonUtil.Bool(_policy, "allow_makeup")
            };
            _makeupMinutes = new NumericUpDown
            {
                Location = new Point(362, 155),
                Size = new Size(80, 30),
                Minimum = 1,
                Maximum = 480,
                Value = JsonUtil.Int(_policy, "makeup_minutes", 60),
                Font = Theme.Font(9F)
            };
            Label minutesLabel = new Label { Text = "分钟", AutoSize = true, ForeColor = Theme.Muted, Location = new Point(448, 161) };
            Label startLabel = FieldLabel("生效开始（可选）", 420, 88);
            _startDate = DatePicker(422, 111);
            Label endLabel = FieldLabel("生效结束（可选）", 592, 88);
            _endDate = DatePicker(594, 111);
            ApplyDate(_startDate, JsonUtil.Str(_policy, "start_date"));
            ApplyDate(_endDate, JsonUtil.Str(_policy, "end_date"));

            Label slotsLabel = FieldLabel("考勤时段（最多 8 个）", 20, 250);
            _slotsGrid = EditableGrid(22, 274, 820, 210);
            _slotsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "时段名称", FillWeight = 28 });
            _slotsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "start", HeaderText = "开始", FillWeight = 20 });
            _slotsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "late", HeaderText = "迟到线", FillWeight = 20 });
            _slotsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "end", HeaderText = "结束", FillWeight = 20 });
            foreach (Dictionary<string, object> slot in JsonUtil.Rows(_policy, "slots"))
                _slotsGrid.Rows.Add(JsonUtil.Str(slot, "name"), JsonUtil.Str(slot, "start"), JsonUtil.Str(slot, "late"), JsonUtil.Str(slot, "end"));
            if (_slotsGrid.Rows.Count == 0) _slotsGrid.Rows.Add("上午签到", "08:30", "09:00", "10:00");
            ModernButton addSlot = SmallButton("＋ 添加时段", 102, 832, 274);
            addSlot.Click += (s, e) => AddSlot();
            ModernButton delSlot = SmallButton("删除时段", 88, 832, 314);
            delSlot.ForeColor = Theme.Danger;
            delSlot.Click += (s, e) => DeleteSelected(_slotsGrid);
            basic.Controls.AddRange(new Control[] {
                nameLabel, _name, _active, workdaysLabel, _workdays, leaveLabel, _leaveMode,
                _allowMakeup, _makeupMinutes, minutesLabel, startLabel, _startDate, endLabel, _endDate,
                slotsLabel, _slotsGrid, addSlot, delSlot
            });

            TabPage scopePage = new TabPage("范围与负责人") { BackColor = Theme.Surface, Padding = new Padding(18) };
            Label scopeLabel = FieldLabel("考勤范围", 20, 18);
            _scopeType = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(22, 41),
                Size = new Size(220, 34),
                Font = Theme.Font(9F)
            };
            _scopeType.Items.Add("全部成员");
            _scopeType.Items.Add("按角色");
            _scopeType.Items.Add("按成员");
            string scopeType = JsonUtil.Str(_policy, "scope_type");
            _scopeType.SelectedIndex = scopeType == "roles" ? 1 : (scopeType == "members" ? 2 : 0);
            _scopeType.SelectedIndexChanged += (s, e) => FillScopeList();
            Label scopeChoose = FieldLabel("选择范围", 20, 88);
            _scopeList = new CheckedListBox
            {
                Location = new Point(22, 112),
                Size = new Size(330, 356),
                CheckOnClick = true,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            Label managerLabel = FieldLabel("考勤负责人（组长和拥有考勤权限者恒为负责人）", 390, 88);
            _managers = new CheckedListBox
            {
                Location = new Point(392, 112),
                Size = new Size(330, 356),
                CheckOnClick = true,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            foreach (Dictionary<string, object> member in _members)
            {
                _managers.Items.Add(new IdItem(JsonUtil.Int(member, "id"), MemberName(member)),
                    JsonUtil.Ints(_policy, "managers_json").Contains(JsonUtil.Int(member, "id")));
            }
            FillScopeList();
            scopePage.Controls.AddRange(new Control[] { scopeLabel, _scopeType, scopeChoose, _scopeList, managerLabel, _managers });

            TabPage exceptionsPage = new TabPage("特殊日期") { BackColor = Theme.Surface, Padding = new Padding(18) };
            Label exLabel = FieldLabel("休息 / 补班日期（日期格式 yyyy-MM-dd）", 20, 18);
            _exceptionsGrid = EditableGrid(22, 48, 700, 420);
            _exceptionsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "date", HeaderText = "日期", FillWeight = 28 });
            DataGridViewComboBoxColumn typeColumn = new DataGridViewComboBoxColumn
            {
                Name = "type",
                HeaderText = "类型",
                FillWeight = 18
            };
            typeColumn.Items.AddRange("休息", "补班");
            _exceptionsGrid.Columns.Add(typeColumn);
            _exceptionsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "备注", FillWeight = 54 });
            foreach (Dictionary<string, object> ex in JsonUtil.Rows(_policy, "exceptions"))
                _exceptionsGrid.Rows.Add(JsonUtil.Str(ex, "date"), JsonUtil.Str(ex, "type") == "work" ? "补班" : "休息", JsonUtil.Str(ex, "name"));
            ModernButton addEx = SmallButton("＋ 添加特殊日期", 124, 738, 48);
            addEx.Click += (s, e) => _exceptionsGrid.Rows.Add("", "休息", "");
            ModernButton delEx = SmallButton("删除", 70, 738, 88);
            delEx.ForeColor = Theme.Danger;
            delEx.Click += (s, e) => DeleteSelected(_exceptionsGrid);
            exceptionsPage.Controls.AddRange(new Control[] { exLabel, _exceptionsGrid, addEx, delEx });

            tabs.TabPages.Add(basic);
            tabs.TabPages.Add(scopePage);
            tabs.TabPages.Add(exceptionsPage);

            Panel buttons = new Panel { Dock = DockStyle.Bottom, Height = 64, BackColor = Theme.Surface, Padding = new Padding(18, 12, 18, 10) };
            _status = new Label
            {
                Text = "修改后点击保存，规则会立即同步到网站和桌面端。",
                AutoSize = true,
                ForeColor = Theme.Muted,
                Font = Theme.Font(8.4F),
                Location = new Point(18, 22)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(680, 12),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            _save = new ModernButton
            {
                Text = "保存规则",
                Size = new Size(100, 38),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(776, 12)
            };
            _save.Tag = _save.BackColor;
            _save.Click += async (s, e) => await SaveAsync();
            buttons.Controls.AddRange(new Control[] { _status, cancel, _save });
            buttons.Resize += (s, e) =>
            {
                _save.Left = buttons.ClientSize.Width - _save.Width - 18;
                cancel.Left = _save.Left - cancel.Width - 8;
            };
            Controls.Add(tabs);
            Controls.Add(buttons);
            Controls.Add(header);
            AcceptButton = _save;
            CancelButton = cancel;
        }

        private void FillScopeList()
        {
            _scopeList.Items.Clear();
            List<int> selected = JsonUtil.Ints(_policy, "scope_json");
            if (_scopeType.SelectedIndex == 1)
            {
                foreach (Dictionary<string, object> role in _roles)
                    _scopeList.Items.Add(new IdItem(JsonUtil.Int(role, "id"), JsonUtil.Str(role, "name")),
                        selected.Contains(JsonUtil.Int(role, "id")));
            }
            else if (_scopeType.SelectedIndex == 2)
            {
                foreach (Dictionary<string, object> member in _members)
                    _scopeList.Items.Add(new IdItem(JsonUtil.Int(member, "id"), MemberName(member)),
                        selected.Contains(JsonUtil.Int(member, "id")));
            }
            else
            {
                _scopeList.Items.Add("全部成员无需额外选择", false);
            }
        }

        private async Task SaveAsync()
        {
            if (_scopeType.SelectedIndex > 0 && CheckedIds(_scopeList).Count == 0)
            {
                MessageBox.Show("请选择考勤范围中的角色或成员。", "范围未选择", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (CheckedIds(_workdays).Count == 0)
            {
                MessageBox.Show("请至少选择一个工作日。", "工作日未选择", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (_slotsGrid.Rows.Count == 0)
            {
                MessageBox.Show("请至少设置一个考勤时段。", "时段未设置", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            List<Dictionary<string, object>> slots = new List<Dictionary<string, object>>();
            foreach (DataGridViewRow row in _slotsGrid.Rows)
            {
                if (row.IsNewRow) continue;
                string name = Convert.ToString(row.Cells["name"].Value).Trim();
                string start = Convert.ToString(row.Cells["start"].Value).Trim();
                string late = Convert.ToString(row.Cells["late"].Value).Trim();
                string end = Convert.ToString(row.Cells["end"].Value).Trim();
                if (string.IsNullOrWhiteSpace(name) || !IsTime(start) || !IsTime(late) || !IsTime(end)
                    || string.CompareOrdinal(start, late) > 0 || string.CompareOrdinal(late, end) > 0)
                {
                    MessageBox.Show("请检查时段名称和时间顺序：开始 ≤ 迟到线 ≤ 结束。", "时段格式错误",
                        MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                slots.Add(new Dictionary<string, object>
                {
                    { "id", "s_" + (slots.Count + 1) },
                    { "name", name },
                    { "start", start },
                    { "late", late },
                    { "end", end }
                });
            }
            List<Dictionary<string, object>> exceptions = new List<Dictionary<string, object>>();
            foreach (DataGridViewRow row in _exceptionsGrid.Rows)
            {
                if (row.IsNewRow) continue;
                string date = Convert.ToString(row.Cells["date"].Value).Trim();
                string type = Convert.ToString(row.Cells["type"].Value);
                string name = Convert.ToString(row.Cells["name"].Value).Trim();
                if (string.IsNullOrWhiteSpace(date)) continue;
                if (!System.Text.RegularExpressions.Regex.IsMatch(date, @"^\d{4}-\d{2}-\d{2}$"))
                {
                    MessageBox.Show("特殊日期格式必须为 yyyy-MM-dd。", "日期格式错误", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                exceptions.Add(new Dictionary<string, object>
                {
                    { "date", date },
                    { "type", type == "补班" ? "work" : "off" },
                    { "name", name }
                });
            }
            _save.Enabled = false;
            _save.Text = "保存中…";
            try
            {
                Dictionary<string, object> body = new Dictionary<string, object>
                {
                    { "name", _name.Text.Trim() },
                    { "active", _active.Checked ? 1 : 0 },
                    { "workdays", CheckedIds(_workdays) },
                    { "slots", slots },
                    { "scope_type", _scopeType.SelectedIndex == 1 ? "roles" : (_scopeType.SelectedIndex == 2 ? "members" : "all") },
                    { "scope_json", _scopeType.SelectedIndex == 0 ? new List<int>() : CheckedIds(_scopeList) },
                    { "managers", CheckedIds(_managers) },
                    { "leave_mode", _leaveMode.SelectedIndex == 1 ? "register" : "approval" },
                    { "allow_makeup", _allowMakeup.Checked ? 1 : 0 },
                    { "makeup_minutes", (int)_makeupMinutes.Value },
                    { "start_date", _startDate.Checked ? _startDate.Value.ToString("yyyy-MM-dd") : "" },
                    { "end_date", _endDate.Checked ? _endDate.Value.ToString("yyyy-MM-dd") : "" },
                    { "exceptions", exceptions }
                };
                await _state.Api.PutObjectAsync("/team/" + _teamId + "/attendance/settings", body);
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex)
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = ex.Message;
            }
            finally
            {
                _save.Enabled = true;
                _save.Text = "保存规则";
            }
        }

        private void AddSlot()
        {
            if (_slotsGrid.Rows.Count >= 8)
            {
                MessageBox.Show("最多设置 8 个考勤时段。", "数量限制", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            _slotsGrid.Rows.Add("时段 " + (_slotsGrid.Rows.Count + 1), "08:30", "09:00", "10:00");
        }

        private static void DeleteSelected(DataGridView grid)
        {
            if (grid.SelectedRows.Count == 0) return;
            foreach (DataGridViewRow row in grid.SelectedRows) if (!row.IsNewRow) grid.Rows.Remove(row);
        }

        private static List<int> CheckedIds(CheckedListBox list)
        {
            List<int> ids = new List<int>();
            foreach (object item in list.CheckedItems)
            {
                IdItem typed = item as IdItem;
                if (typed != null) ids.Add(typed.Id);
                else ids.Add(list.Items.IndexOf(item) + 1);
            }
            return ids;
        }

        private static bool IsTime(string value)
        {
            return System.Text.RegularExpressions.Regex.IsMatch(value ?? "", @"^([01]\d|2[0-3]):[0-5]\d$");
        }

        private static string MemberName(Dictionary<string, object> member)
        {
            string name = JsonUtil.Str(member, "real_name");
            if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(member, "nickname");
            if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(member, "username");
            return string.IsNullOrWhiteSpace(name) ? "成员" : name;
        }

        private static Label FieldLabel(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private static DateTimePicker DatePicker(int x, int y)
        {
            return new DateTimePicker
            {
                Location = new Point(x, y),
                Size = new Size(160, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd",
                ShowCheckBox = true,
                Checked = false,
                Value = DateTime.Today
            };
        }

        private static void ApplyDate(DateTimePicker picker, string text)
        {
            DateTime value;
            if (!string.IsNullOrWhiteSpace(text) && DateTime.TryParse(text, out value))
            {
                picker.Value = value;
                picker.Checked = true;
            }
        }

        private static DataGridView EditableGrid(int x, int y, int width, int height)
        {
            DataGridView grid = new DataGridView
            {
                Location = new Point(x, y),
                Size = new Size(width, height),
                BackgroundColor = Color.White,
                BorderStyle = BorderStyle.None,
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
                RowTemplate = { Height = 38 }
            };
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 36;
            grid.DefaultCellStyle.BackColor = Color.White;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            return grid;
        }

        private static ModernButton SmallButton(string text, int width, int x, int y)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                Location = new Point(x, y),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Font = Theme.Font(8.4F, FontStyle.Bold)
            };
            button.Tag = button.BackColor;
            return button;
        }

        private sealed class IdItem
        {
            public int Id { get; private set; }
            private readonly string _name;
            public IdItem(int id, string name) { Id = id; _name = name; }
            public override string ToString() { return _name; }
        }
    }
}
