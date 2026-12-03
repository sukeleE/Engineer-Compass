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
    public sealed class TeamsPage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly DataGridView _teamGrid;
        private readonly TabControl _tabs;
        private readonly RichTextBox _overview;
        private readonly DataGridView _taskGrid;
        private readonly DataGridView _memberGrid;
        private readonly DataGridView _fileGrid;
        private readonly RichTextBox _chat;
        private readonly TextBox _chatInput;
        private readonly RichTextBox _attendance;
        private readonly ModernButton _createTeam;
        private readonly ModernButton _joinTeam;
        private readonly ModernButton _inviteButton;
        private readonly ModernButton _roleButton;
        private readonly ModernButton _memberButton;
        private readonly ModernButton _taskAdd;
        private readonly ModernButton _taskToggle;
        private readonly ModernButton _taskDelete;
        private readonly ModernButton _upload;
        private readonly ModernButton _download;
        private readonly ModernButton _fileDelete;
        private readonly ModernButton _chatSend;
        private readonly ModernButton _attendanceCheckin;
        private readonly Label _status;
        private Dictionary<string, object> _detail;
        private Dictionary<string, object> _currentTeam;
        private List<Dictionary<string, object>> _members = new List<Dictionary<string, object>>();
        private int _teamId;
        private string _inviteCode;
        private bool _canManageRoles;
        private bool _canManageTasks;
        private bool _canManageMembers;
        private bool _canUploadFiles;
        private bool _canDeleteFiles;

        public TeamsPage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel
            {
                Dock = DockStyle.Fill,
                ColumnCount = 1,
                RowCount = 3,
                BackColor = Theme.Background
            };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10), Padding = new Padding(14) };
            Label hint = new Label
            {
                Text = "选择小组后，可在桌面端处理任务、成员、资料、群聊和考勤。",
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(16, 18)
            };
            _createTeam = ActionButton("＋ 创建小组", 112);
            _createTeam.Click += async (s, e) => await CreateTeamAsync();
            _joinTeam = ActionButton("加入小组", 92);
            _joinTeam.Click += async (s, e) => await JoinTeamAsync();
            _inviteButton = ActionButton("复制邀请码", 104);
            _inviteButton.Click += (s, e) => CopyInvite();
            _roleButton = ActionButton("＋ 角色", 78);
            _roleButton.Click += async (s, e) => await CreateRoleAsync();
            _memberButton = ActionButton("＋ 成员", 78);
            _memberButton.Click += async (s, e) => await AddMemberAsync();
            toolbar.Controls.AddRange(new Control[] { hint, _createTeam, _joinTeam, _inviteButton, _roleButton, _memberButton });
            toolbar.Resize += (s, e) => {
                int right = toolbar.ClientSize.Width - 14;
                _memberButton.Left = right - _memberButton.Width;
                _roleButton.Left = _memberButton.Left - 7 - _roleButton.Width;
                _inviteButton.Left = _roleButton.Left - 7 - _inviteButton.Width;
                _joinTeam.Left = _inviteButton.Left - 7 - _joinTeam.Width;
                _createTeam.Left = _joinTeam.Left - 7 - _createTeam.Width;
            };

            SplitContainer split = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Vertical,
                SplitterWidth = 8,
                FixedPanel = FixedPanel.Panel1,
                BackColor = Theme.Background
            };

            RoundedPanel listCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12) };
            Label listTitle = new Label { Text = "我的小组", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _teamGrid = Grid();
            _teamGrid.Location = new Point(12, 42);
            _teamGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _teamGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "小组", FillWeight = 56 });
            _teamGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "members", HeaderText = "人数", FillWeight = 18 });
            _teamGrid.SelectionChanged += async (s, e) => await LoadSelectedTeamAsync();
            listCard.Resize += (s, e) => _teamGrid.Size = new Size(listCard.ClientSize.Width - 24, listCard.ClientSize.Height - 54);
            listCard.Controls.Add(_teamGrid);
            listCard.Controls.Add(listTitle);
            split.Panel1.Controls.Add(listCard);

            _tabs = new TabControl
            {
                Dock = DockStyle.Fill,
                Font = Theme.Font(9.2F, FontStyle.Bold),
                Padding = new Point(18, 7),
                ItemSize = new Size(96, 34),
                SizeMode = TabSizeMode.Fixed
            };
            TabPage overviewPage = NewTab("概览");
            _overview = new RichTextBox
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F),
                Padding = new Padding(18)
            };
            overviewPage.Controls.Add(_overview);

            TabPage taskPage = NewTab("任务");
            _taskGrid = Grid();
            _taskGrid.Dock = DockStyle.Fill;
            _taskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "title", HeaderText = "任务", FillWeight = 42 });
            _taskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "owner", HeaderText = "负责人", FillWeight = 18 });
            _taskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "deadline", HeaderText = "截止", FillWeight = 18 });
            _taskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            _taskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "progress", HeaderText = "进度", FillWeight = 10 });
            Panel taskBar = BottomBar();
            _taskAdd = BarButton("＋ 新任务", 92);
            _taskAdd.Click += async (s, e) => await CreateTaskAsync();
            _taskToggle = BarButton("完成 / 恢复", 104);
            _taskToggle.Click += async (s, e) => await ToggleTaskAsync();
            _taskDelete = BarButton("删除", 66);
            _taskDelete.Click += async (s, e) => await DeleteTaskAsync();
            taskBar.Controls.Add(_taskAdd);
            taskBar.Controls.Add(_taskToggle);
            taskBar.Controls.Add(_taskDelete);
            taskPage.Controls.Add(_taskGrid);
            taskPage.Controls.Add(taskBar);

            TabPage memberPage = NewTab("成员");
            _memberGrid = Grid();
            _memberGrid.Dock = DockStyle.Fill;
            _memberGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "成员", FillWeight = 36 });
            _memberGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "role", HeaderText = "角色", FillWeight = 34 });
            _memberGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "join", HeaderText = "加入时间", FillWeight = 30 });
            memberPage.Controls.Add(_memberGrid);

            TabPage filePage = NewTab("资料");
            _fileGrid = Grid();
            _fileGrid.Dock = DockStyle.Fill;
            _fileGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "文件名", FillWeight = 46 });
            _fileGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "size", HeaderText = "大小", FillWeight = 14 });
            _fileGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "uploader", HeaderText = "上传者", FillWeight = 20 });
            _fileGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "date", HeaderText = "上传时间", FillWeight = 20 });
            _fileGrid.CellDoubleClick += async (s, e) => {
                if (e.RowIndex >= 0) await DownloadFileAsync();
            };
            Panel fileBar = BottomBar();
            _upload = BarButton("＋ 上传资料", 100);
            _upload.Click += async (s, e) => await UploadFileAsync();
            _download = BarButton("下载", 66);
            _download.Click += async (s, e) => await DownloadFileAsync();
            _fileDelete = BarButton("删除", 66);
            _fileDelete.Click += async (s, e) => await DeleteFileAsync();
            fileBar.Controls.Add(_upload);
            fileBar.Controls.Add(_download);
            fileBar.Controls.Add(_fileDelete);
            filePage.Controls.Add(_fileGrid);
            filePage.Controls.Add(fileBar);

            TabPage chatPage = NewTab("群聊");
            _chat = new RichTextBox
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F),
                Padding = new Padding(16)
            };
            Panel composer = new Panel { Dock = DockStyle.Bottom, Height = 62, BackColor = Theme.Surface, Padding = new Padding(12, 10, 12, 10) };
            _chatInput = new PlaceholderBox
            {
                PlaceholderText = "输入消息…",
                Dock = DockStyle.Fill,
                Font = Theme.Font(9.4F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            _chatSend = new ModernButton { Text = "发送", Dock = DockStyle.Right, Width = 86, Margin = new Padding(8) };
            _chatSend.Tag = _chatSend.BackColor;
            _chatSend.Click += async (s, e) => await SendMessageAsync();
            composer.Controls.Add(_chatInput);
            composer.Controls.Add(_chatSend);
            chatPage.Controls.Add(_chat);
            chatPage.Controls.Add(composer);

            TabPage attendancePage = NewTab("考勤");
            _attendance = new RichTextBox
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F),
                Padding = new Padding(18)
            };
            Panel attendanceBar = BottomBar();
            _attendanceCheckin = BarButton("签到码打卡", 106);
            _attendanceCheckin.Click += async (s, e) => await CheckinAsync();
            ModernButton attendanceRefresh = BarButton("刷新考勤", 90);
            attendanceRefresh.Click += async (s, e) => await LoadAttendanceAsync();
            attendanceBar.Controls.Add(_attendanceCheckin);
            attendanceBar.Controls.Add(attendanceRefresh);
            attendancePage.Controls.Add(_attendance);
            attendancePage.Controls.Add(attendanceBar);

            _tabs.TabPages.Add(overviewPage);
            _tabs.TabPages.Add(taskPage);
            _tabs.TabPages.Add(memberPage);
            _tabs.TabPages.Add(filePage);
            _tabs.TabPages.Add(chatPage);
            _tabs.TabPages.Add(attendancePage);
            split.Panel2.Controls.Add(_tabs);

            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);
            _status = new Label
            {
                Text = "正在加载项目小组…",
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Dock = DockStyle.Fill,
                TextAlign = ContentAlignment.BottomLeft
            };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);

            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 900)
                {
                    split.SplitterDistance = Math.Max(270, (int)(split.Width * 0.24));
                    splitReady = true;
                }
            };
        }

        private ModernButton ActionButton(string text, int width)
        {
            ModernButton b = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                Location = new Point(500, 11),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Font = Theme.Font(8.3F, FontStyle.Bold)
            };
            b.Tag = b.BackColor;
            return b;
        }

        private ModernButton BarButton(string text, int width)
        {
            ModernButton b = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                Margin = new Padding(0, 0, 8, 0),
                Font = Theme.Font(8.4F, FontStyle.Bold)
            };
            b.Tag = b.BackColor;
            return b;
        }

        private TabPage NewTab(string text)
        {
            return new TabPage(text) { BackColor = Theme.Surface, Padding = new Padding(0) };
        }

        private Panel BottomBar()
        {
            FlowLayoutPanel panel = new FlowLayoutPanel
            {
                Dock = DockStyle.Bottom,
                Height = 52,
                Padding = new Padding(12, 10, 12, 8),
                FlowDirection = FlowDirection.LeftToRight,
                WrapContents = false,
                BackColor = Theme.Surface
            };
            return panel;
        }

        private DataGridView Grid()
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
                _status.Text = "项目小组需要登录账号。";
                _createTeam.Visible = false;
                _joinTeam.Visible = false;
                return;
            }
            _createTeam.Visible = true;
            _joinTeam.Visible = true;
            _status.Text = "正在加载项目小组…";
            try
            {
                Dictionary<string, object> me = await _state.Api.GetObjectAsync("/auth/me");
                _state.SetUser(JsonUtil.Dict(me, "user"), JsonUtil.Rows(me, "teams"));
                _teamGrid.Rows.Clear();
                foreach (Dictionary<string, object> team in _state.Teams)
                {
                    int idx = _teamGrid.Rows.Add(JsonUtil.Str(team, "name"), JsonUtil.Int(team, "member_count"));
                    _teamGrid.Rows[idx].Tag = team;
                }
                _status.Text = "共 " + _state.Teams.Count + " 个项目小组";
                if (_teamGrid.Rows.Count > 0)
                {
                    _teamGrid.Rows[0].Selected = true;
                    _teamGrid.CurrentCell = _teamGrid.Rows[0].Cells[0];
                    await LoadSelectedTeamAsync();
                }
                else
                {
                    _teamId = 0;
                    _overview.Text = "还没有加入小组。\r\n\r\n可以创建新的项目小组，或使用邀请码加入现有小组。";
                    _taskGrid.Rows.Clear();
                    _memberGrid.Rows.Clear();
                    _fileGrid.Rows.Clear();
                    _chat.Clear();
                    _attendance.Clear();
                    SetTeamActions(false);
                }
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private async Task LoadSelectedTeamAsync()
        {
            if (_teamGrid.SelectedRows.Count == 0) return;
            _currentTeam = _teamGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (_currentTeam == null) return;
            int nextTeamId = JsonUtil.Int(_currentTeam, "id");
            if (nextTeamId <= 0 || nextTeamId == _teamId && _detail != null) return;
            _teamId = nextTeamId;
            await LoadTeamDetailAsync();
        }

        private async Task LoadTeamDetailAsync()
        {
            if (_teamId <= 0) return;
            _status.Text = "正在加载小组详情…";
            try
            {
                _detail = await _state.Api.GetObjectAsync("/team/" + _teamId);
                Dictionary<string, object> team = JsonUtil.Dict(_detail, "team");
                Dictionary<string, object> mine = JsonUtil.Dict(_detail, "me");
                Dictionary<string, object> perms = JsonUtil.Dict(_detail, "perms");
                _members = JsonUtil.Rows(_detail, "members");
                _inviteCode = JsonUtil.Str(team, "invite_code");
                bool owner = JsonUtil.Bool(mine, "is_owner");
                _canManageRoles = owner || JsonUtil.Bool(perms, "role");
                _canManageTasks = owner || JsonUtil.Bool(perms, "task");
                _canManageMembers = owner || JsonUtil.Bool(perms, "member");
                _canUploadFiles = owner || JsonUtil.Bool(perms, "file_upload");
                _canDeleteFiles = owner || JsonUtil.Bool(perms, "file_delete");
                SetTeamActions(true);
                RenderOverview(team, mine, perms);
                RenderTasks();
                RenderMembers();
                await LoadFilesAsync();
                await LoadMessagesAsync();
                await LoadAttendanceAsync();
                _status.Text = "小组数据已同步 · " + DateTime.Now.ToString("HH:mm:ss");
            }
            catch (Exception ex)
            {
                _status.Text = "小组加载失败：" + ex.Message;
            }
        }

        private void SetTeamActions(bool hasTeam)
        {
            _inviteButton.Enabled = hasTeam;
            _roleButton.Enabled = hasTeam && _canManageRoles;
            _memberButton.Enabled = hasTeam && _canManageMembers;
            _taskAdd.Enabled = hasTeam && _canManageTasks;
            _taskToggle.Enabled = _taskAdd.Enabled;
            _taskDelete.Enabled = _taskAdd.Enabled;
            _upload.Enabled = hasTeam && _canUploadFiles;
            _download.Enabled = hasTeam;
            _fileDelete.Enabled = hasTeam && _canDeleteFiles;
            _attendanceCheckin.Enabled = hasTeam;
        }

        private void RenderOverview(Dictionary<string, object> team, Dictionary<string, object> mine, Dictionary<string, object> perms)
        {
            _overview.Clear();
            Append(_overview, JsonUtil.Str(team, "name") + "\r\n", Theme.Font(18F, FontStyle.Bold), Theme.Text);
            string desc = JsonUtil.Str(team, "desc");
            Append(_overview, (string.IsNullOrWhiteSpace(desc) ? "暂无小组简介" : desc) + "\r\n\r\n", Theme.Font(9.2F), Theme.Muted);
            Append(_overview, "成员  " + _members.Count + "    邀请码  " + _inviteCode + "\r\n", Theme.Font(9.2F), Theme.PrimaryDark);
            Append(_overview, "我的权限  " + (JsonUtil.Bool(mine, "is_owner") ? "组长全权限" : PermissionText(perms)) + "\r\n\r\n", Theme.Font(8.8F), Theme.Text);
            Append(_overview, "角色分工\r\n", Theme.Font(10F, FontStyle.Bold), Theme.Text);
            List<Dictionary<string, object>> roles = JsonUtil.Rows(_detail, "roles");
            if (roles.Count == 0) Append(_overview, "暂无自定义角色\r\n", Theme.Font(8.8F), Theme.Muted);
            foreach (Dictionary<string, object> role in roles)
                Append(_overview, "· " + JsonUtil.Str(role, "name") + "  |  " + JsonUtil.Strings(role, "permissions").Count + " 项权限\r\n", Theme.Font(8.8F), Theme.Text);
            Append(_overview, "\r\n小组计划 " + JsonUtil.Rows(_detail, "plans").Count + " 份  设备 " + JsonUtil.Rows(_detail, "devices").Count + " 台\r\n", Theme.Font(8.8F), Theme.Muted);
        }

        private string PermissionText(Dictionary<string, object> perms)
        {
            List<string> names = new List<string>();
            if (JsonUtil.Bool(perms, "task")) names.Add("任务");
            if (JsonUtil.Bool(perms, "role")) names.Add("角色");
            if (JsonUtil.Bool(perms, "member")) names.Add("成员");
            if (JsonUtil.Bool(perms, "file_upload")) names.Add("上传资料");
            if (JsonUtil.Bool(perms, "attendance")) names.Add("考勤");
            return names.Count == 0 ? "普通成员" : string.Join("、", names.ToArray());
        }

        private void RenderTasks()
        {
            _taskGrid.Rows.Clear();
            List<Dictionary<string, object>> tasks = JsonUtil.Rows(_detail, "tasks");
            foreach (Dictionary<string, object> task in tasks)
            {
                string status = StatusText(JsonUtil.Str(task, "status"));
                int idx = _taskGrid.Rows.Add(
                    JsonUtil.Str(task, "title"),
                    FirstNonEmpty(JsonUtil.Str(task, "assignee_name"), JsonUtil.Str(task, "assignee")),
                    JsonUtil.Str(task, "deadline"),
                    status,
                    JsonUtil.Int(task, "progress") + "%"
                );
                _taskGrid.Rows[idx].Tag = task;
            }
        }

        private void RenderMembers()
        {
            _memberGrid.Rows.Clear();
            foreach (Dictionary<string, object> member in _members)
            {
                string name = FirstNonEmpty(JsonUtil.Str(member, "nickname"), JsonUtil.Str(member, "username"));
                bool owner = JsonUtil.Bool(member, "is_owner");
                List<string> roles = JsonUtil.Strings(member, "role_names");
                string role = owner ? "组长" : (roles.Count > 0 ? string.Join("、", roles.ToArray()) : "组员");
                _memberGrid.Rows.Add(name, role, JsonUtil.Str(member, "join_time"));
            }
        }

        private async Task LoadFilesAsync()
        {
            _fileGrid.Rows.Clear();
            List<Dictionary<string, object>> files = await _state.Api.GetRowsAsync("/team/" + _teamId + "/files");
            foreach (Dictionary<string, object> file in files)
            {
                int idx = _fileGrid.Rows.Add(
                    JsonUtil.Str(file, "file_name"),
                    FormatSize(JsonUtil.Long(file, "file_size")),
                    JsonUtil.Str(file, "uploader"),
                    JsonUtil.Str(file, "create_time")
                );
                _fileGrid.Rows[idx].Tag = file;
            }
        }

        private async Task LoadMessagesAsync()
        {
            _chat.Clear();
            List<Dictionary<string, object>> messages = await _state.Api.GetRowsAsync("/team/" + _teamId + "/messages");
            foreach (Dictionary<string, object> message in Enumerable.Reverse(messages))
            {
                Append(_chat, FirstNonEmpty(JsonUtil.Str(message, "nickname"), "成员") + "  ·  " + JsonUtil.Str(message, "create_time") + "\r\n",
                    Theme.Font(8.3F, FontStyle.Bold), Theme.PrimaryDark);
                Append(_chat, JsonUtil.Str(message, "content") + "\r\n\r\n", Theme.Font(9.1F), Theme.Text);
            }
            if (messages.Count == 0) Append(_chat, "暂无群聊消息，发送第一条消息开始协作。\r\n", Theme.Font(9F), Theme.Muted);
            _chat.SelectionStart = _chat.TextLength;
            _chat.ScrollToCaret();
        }

        private async Task LoadAttendanceAsync()
        {
            _attendance.Clear();
            if (_teamId <= 0) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/my");
                Dictionary<string, object> policy = JsonUtil.Dict(result, "policy");
                Append(_attendance, "今日考勤\r\n", Theme.Font(16F, FontStyle.Bold), Theme.Text);
                Append(_attendance, "规则  " + JsonUtil.Str(policy, "name") + "    状态  " +
                    (JsonUtil.Bool(policy, "active") ? "启用" : "停用") + "    纳入范围  " +
                    (JsonUtil.Bool(result, "in_scope") ? "是" : "否") + "\r\n\r\n", Theme.Font(9F), Theme.Muted);
                bool working = JsonUtil.Bool(result, "today_working");
                if (!working)
                {
                    Append(_attendance, "今天不是考勤工作日。\r\n", Theme.Font(9F), Theme.Text);
                    return;
                }
                List<Dictionary<string, object>> today = JsonUtil.Rows(result, "today");
                foreach (Dictionary<string, object> slot in today)
                {
                    Dictionary<string, object> record = JsonUtil.Dict(slot, "record");
                    string status = AttendanceText(JsonUtil.Str(slot, "status"));
                    Append(_attendance, "· " + JsonUtil.Str(slot, "slot_name") + "  |  " + status, Theme.Font(9.4F, FontStyle.Bold), Theme.Text);
                    if (record.Count > 0) Append(_attendance, "  ·  " + JsonUtil.Str(record, "checkin_time"), Theme.Font(8.6F), Theme.Muted);
                    Append(_attendance, "\r\n", Theme.Font(9F), Theme.Text);
                }
                Append(_attendance, "\r\n可使用考勤负责人提供的签到码完成打卡。请假与补签记录会显示在网站端完整统计中。", Theme.Font(8.6F), Theme.Subtle);
            }
            catch (Exception ex)
            {
                Append(_attendance, "考勤信息暂不可用：" + ex.Message, Theme.Font(9F), Theme.Danger);
            }
        }

        private async Task CreateTeamAsync()
        {
            using (CreateTeamDialog dialog = new CreateTeamDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/team", new Dictionary<string, object>
                    {
                        { "name", dialog.TeamName },
                        { "desc", dialog.TeamDescription }
                    });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "创建失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task JoinTeamAsync()
        {
            using (TextPromptDialog dialog = new TextPromptDialog("加入项目小组", "邀请码", "输入小组邀请码"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/team/join", new Dictionary<string, object> { { "invite_code", dialog.Value.Trim().ToUpperInvariant() } });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "加入失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private void CopyInvite()
        {
            if (string.IsNullOrWhiteSpace(_inviteCode)) return;
            try { Clipboard.SetText(_inviteCode); _status.Text = "邀请码已复制：" + _inviteCode; }
            catch { _status.Text = "邀请码：" + _inviteCode; }
        }

        private async Task CreateRoleAsync()
        {
            using (RoleEditorDialog dialog = new RoleEditorDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/team/" + _teamId + "/role", new Dictionary<string, object>
                    {
                        { "name", dialog.RoleName },
                        { "level", dialog.RoleLevel },
                        { "permissions", dialog.SelectedPermissions }
                    });
                    await LoadTeamDetailAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "创建角色失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task AddMemberAsync()
        {
            using (TextPromptDialog dialog = new TextPromptDialog("添加小组成员", "搜索用户", "输入昵称、用户名或邮箱"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> found = await _state.Api.GetObjectAsync("/team/users/search?q=" + Uri.EscapeDataString(dialog.Value.Trim()) + "&team_id=" + _teamId);
                    List<Dictionary<string, object>> users = JsonUtil.Rows(found, "users");
                    if (users.Count == 0)
                    {
                        MessageBox.Show("没有找到可加入的用户。", "搜索结果", MessageBoxButtons.OK, MessageBoxIcon.Information);
                        return;
                    }
                    using (MemberPickerDialog picker = new MemberPickerDialog(users))
                    {
                        if (picker.ShowDialog(FindForm()) != DialogResult.OK || picker.SelectedIds.Count == 0) return;
                        await _state.Api.PostObjectAsync("/team/" + _teamId + "/member/add", new Dictionary<string, object> { { "user_ids", picker.SelectedIds } });
                        await LoadTeamDetailAsync();
                    }
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "添加成员失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task CreateTaskAsync()
        {
            if (!_canManageTasks) return;
            using (TaskEditorDialog dialog = new TaskEditorDialog(_members))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> body = new Dictionary<string, object>
                    {
                        { "title", dialog.TaskTitle },
                        { "desc", dialog.TaskDescription },
                        { "status", "todo" },
                        { "progress", 0 }
                    };
                    if (!string.IsNullOrWhiteSpace(dialog.Deadline)) body["deadline"] = dialog.Deadline;
                    if (dialog.AssigneeId > 0) body["assignee_id"] = dialog.AssigneeId;
                    await _state.Api.PostObjectAsync("/team/" + _teamId + "/task", body);
                    await LoadTeamDetailAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "创建任务失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task ToggleTaskAsync()
        {
            if (_taskGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> task = _taskGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (task == null) return;
            bool done = JsonUtil.Str(task, "status") == "done";
            try
            {
                await _state.Api.PutObjectAsync("/team/" + _teamId + "/task/" + JsonUtil.Int(task, "id"), new Dictionary<string, object>
                {
                    { "status", done ? "todo" : "done" },
                    { "progress", done ? 0 : 100 }
                });
                await LoadTeamDetailAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "更新任务失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task DeleteTaskAsync()
        {
            if (_taskGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> task = _taskGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (task == null) return;
            if (MessageBox.Show("确定删除任务「" + JsonUtil.Str(task, "title") + "」？", "删除任务", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/task/" + JsonUtil.Int(task, "id"));
                await LoadTeamDetailAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task UploadFileAsync()
        {
            if (!_canUploadFiles) return;
            using (OpenFileDialog dialog = new OpenFileDialog { Title = "上传小组资料", CheckFileExists = true })
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                FileInfo info = new FileInfo(dialog.FileName);
                if (info.Length > 20 * 1024 * 1024)
                {
                    MessageBox.Show("单个文件不能超过 20 MB。", "文件过大", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
                try
                {
                    _status.Text = "正在上传 " + info.Name + "…";
                    string data = Convert.ToBase64String(File.ReadAllBytes(info.FullName));
                    await _state.Api.PostObjectAsync("/team/" + _teamId + "/file", new Dictionary<string, object>
                    {
                        { "file_name", info.Name },
                        { "file_type", MimeType(info.Extension) },
                        { "data", data }
                    }, 90);
                    await LoadFilesAsync();
                    _status.Text = "资料已上传";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "上传失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DownloadFileAsync()
        {
            if (_fileGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> file = _fileGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (file == null) return;
            string fileName = JsonUtil.Str(file, "file_name");
            using (SaveFileDialog dialog = new SaveFileDialog { Title = "保存小组资料", FileName = fileName })
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    _status.Text = "正在下载 " + fileName + "…";
                    byte[] bytes = await _state.Api.GetBytesAsync("/team/file/" + JsonUtil.Int(file, "id") + "/download", 120);
                    File.WriteAllBytes(dialog.FileName, bytes);
                    _status.Text = "已保存：" + Path.GetFileName(dialog.FileName);
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "下载失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DeleteFileAsync()
        {
            if (_fileGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> file = _fileGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (file == null) return;
            if (MessageBox.Show("确定删除资料「" + JsonUtil.Str(file, "file_name") + "」？", "删除资料", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/file/" + JsonUtil.Int(file, "id"));
                await LoadFilesAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task SendMessageAsync()
        {
            string text = _chatInput.Text.Trim();
            if (string.IsNullOrWhiteSpace(text)) return;
            _chatSend.Enabled = false;
            try
            {
                await _state.Api.PostObjectAsync("/team/" + _teamId + "/message", new Dictionary<string, object>
                {
                    { "content", text },
                    { "attachments", new List<object>() }
                });
                _chatInput.Text = "";
                await LoadMessagesAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "发送失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            finally { _chatSend.Enabled = true; }
        }

        private async Task CheckinAsync()
        {
            using (TextPromptDialog dialog = new TextPromptDialog("签到码打卡", "签到码", "输入考勤负责人提供的签到码"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync("/team/" + _teamId + "/attendance/checkin", new Dictionary<string, object>
                    {
                        { "code", dialog.Value.Trim().ToUpperInvariant() }
                    });
                    MessageBox.Show(JsonUtil.Str(result, "message"), "打卡结果", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadAttendanceAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "打卡失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private string StatusText(string status)
        {
            if (status == "done") return "已完成";
            if (status == "doing") return "进行中";
            if (status == "blocked") return "受阻";
            return "待开始";
        }

        private string AttendanceText(string status)
        {
            if (status == "normal") return "已签到";
            if (status == "late") return "迟到";
            if (status == "can_checkin") return "可打卡";
            if (status == "waiting") return "未开始";
            if (status == "leave") return "已请假";
            if (status == "leave_pending") return "请假待审";
            if (status == "absent") return "缺勤";
            return status;
        }

        private string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }

        private string FormatSize(long bytes)
        {
            if (bytes >= 1024 * 1024) return Math.Round(bytes / 1024.0 / 1024.0, 1) + " MB";
            if (bytes >= 1024) return Math.Round(bytes / 1024.0, 1) + " KB";
            return bytes + " B";
        }

        private string MimeType(string extension)
        {
            string ext = (extension ?? "").ToLowerInvariant();
            if (ext == ".png") return "image/png";
            if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
            if (ext == ".gif") return "image/gif";
            if (ext == ".pdf") return "application/pdf";
            if (ext == ".txt") return "text/plain";
            if (ext == ".md") return "text/markdown";
            if (ext == ".json") return "application/json";
            if (ext == ".zip") return "application/zip";
            return "application/octet-stream";
        }

        private void Append(RichTextBox box, string text, Font font, Color color)
        {
            int start = box.TextLength;
            box.AppendText(text);
            box.Select(start, text.Length);
            box.SelectionFont = font;
            box.SelectionColor = color;
            box.SelectionStart = box.TextLength;
            box.SelectionLength = 0;
        }
    }
}
