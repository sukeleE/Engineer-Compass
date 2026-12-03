using System;
using System.Collections.Generic;
using System.Diagnostics;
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
        private readonly DataGridView _roleGrid;
        private readonly DataGridView _planGrid;
        private readonly DataGridView _planTaskGrid;
        private readonly DataGridView _deviceGrid;
        private readonly DataGridView _deviceBookingGrid;
        private readonly DataGridView _fileGrid;
        private readonly RichTextBox _chat;
        private readonly TextBox _chatInput;
        private readonly DataGridView _chatGroupGrid;
        private readonly Label _chatTitle;
        private readonly ModernButton _chatCreate;
        private readonly ModernButton _chatOpen;
        private readonly ModernButton _chatLeave;
        private readonly ModernButton _chatInvite;
        private readonly ModernButton _chatInvites;
        private readonly ModernButton _chatManage;
        private readonly RichTextBox _attendance;
        private readonly ModernButton _attendanceLeave;
        private readonly ModernButton _attendanceMy;
        private readonly ModernButton _attendanceCenter;
        private readonly ModernButton _attendanceSettings;
        private readonly ModernButton _createTeam;
        private readonly ModernButton _joinTeam;
        private readonly ModernButton _inviteButton;
        private readonly ModernButton _roleButton;
        private readonly ModernButton _roleAdd;
        private readonly ModernButton _roleEdit;
        private readonly ModernButton _roleDelete;
        private readonly ModernButton _memberButton;
        private readonly ModernButton _memberRole;
        private readonly ModernButton _memberRemove;
        private readonly ModernButton _memberTransfer;
        private readonly ModernButton _memberSelfRole;
        private readonly ModernButton _memberAiGrouping;
        private readonly ModernButton _planGenerate;
        private readonly ModernButton _planToggle;
        private readonly ModernButton _planDelete;
        private readonly ModernButton _reportsOpen;
        private readonly RichTextBox _reportsSummary;
        private readonly ModernButton _deviceAdd;
        private readonly ModernButton _deviceDelete;
        private readonly ModernButton _deviceBook;
        private readonly ModernButton _deviceApprove;
        private readonly ModernButton _deviceReject;
        private readonly ModernButton _taskAdd;
        private readonly ModernButton _taskToggle;
        private readonly ModernButton _taskDelete;
        private readonly ModernButton _upload;
        private readonly ModernButton _download;
        private readonly ModernButton _fileDelete;
        private readonly ModernButton _fileReference;
        private readonly ModernButton _chatSend;
        private readonly ModernButton _attendanceCheckin;
        private readonly ModernButton _settingsEdit;
        private readonly ModernButton _settingsTransfer;
        private readonly ModernButton _settingsDissolve;
        private readonly RichTextBox _settingsInfo;
        private readonly Label _status;
        private Dictionary<string, object> _detail;
        private Dictionary<string, object> _currentTeam;
        private List<Dictionary<string, object>> _members = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _roles = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _plans = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _devices = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _deviceBookings = new List<Dictionary<string, object>>();
        private int _teamId;
        private int _chatGroupId;
        private string _inviteCode;
        private bool _canManageRoles;
        private bool _canManageTasks;
        private bool _canManageMembers;
        private bool _canUploadFiles;
        private bool _canDeleteFiles;
        private bool _canManageTeam;
        private bool _canManageAttendance;
        private bool _canManageDevices;
        private bool _canApproveDevices;
        private bool _isOwner;
        private Dictionary<string, object> _attendancePolicy = new Dictionary<string, object>();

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
                ItemSize = new Size(58, 34),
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
            _memberGrid.CellDoubleClick += async (s, e) =>
            {
                if (e.RowIndex >= 0) await EditMemberRolesAsync();
            };
            Panel memberBar = BottomBar();
            _memberRole = BarButton("分配角色", 88);
            _memberRole.Click += async (s, e) => await EditMemberRolesAsync();
            _memberSelfRole = BarButton("自选角色", 88);
            _memberSelfRole.Click += async (s, e) => await EditMyRolesAsync();
            _memberRemove = BarButton("移出小组", 88);
            _memberRemove.Click += async (s, e) => await RemoveMemberAsync();
            _memberTransfer = BarButton("设为组长", 88);
            _memberTransfer.Click += async (s, e) => await TransferOwnerAsync();
            _memberAiGrouping = BarButton("AI 智能分组", 104);
            _memberAiGrouping.Click += async (s, e) => await AiGroupingAsync();
            memberBar.Controls.Add(_memberRole);
            memberBar.Controls.Add(_memberSelfRole);
            memberBar.Controls.Add(_memberRemove);
            memberBar.Controls.Add(_memberTransfer);
            memberBar.Controls.Add(_memberAiGrouping);
            memberPage.Controls.Add(_memberGrid);
            memberPage.Controls.Add(memberBar);

            TabPage rolePage = NewTab("角色");
            _roleGrid = Grid();
            _roleGrid.Dock = DockStyle.Fill;
            _roleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "角色", FillWeight = 34 });
            _roleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "level", HeaderText = "层级", FillWeight = 12 });
            _roleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "members", HeaderText = "成员", FillWeight = 18 });
            _roleGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "permissions", HeaderText = "权限", FillWeight = 58 });
            _roleGrid.CellDoubleClick += async (s, e) =>
            {
                if (e.RowIndex >= 0) await EditRoleAsync();
            };
            Panel roleBar = BottomBar();
            _roleAdd = BarButton("＋ 新建角色", 100);
            _roleAdd.Click += async (s, e) => await CreateRoleAsync();
            _roleEdit = BarButton("编辑角色", 88);
            _roleEdit.Click += async (s, e) => await EditRoleAsync();
            _roleDelete = BarButton("删除角色", 88);
            _roleDelete.Click += async (s, e) => await DeleteRoleAsync();
            roleBar.Controls.Add(_roleAdd);
            roleBar.Controls.Add(_roleEdit);
            roleBar.Controls.Add(_roleDelete);
            rolePage.Controls.Add(_roleGrid);
            rolePage.Controls.Add(roleBar);

            TabPage planPage = NewTab("计划");
            _planGrid = Grid();
            _planGrid.Dock = DockStyle.Fill;
            _planGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "title", HeaderText = "计划", FillWeight = 44 });
            _planGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "comp", HeaderText = "关联竞赛", FillWeight = 32 });
            _planGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "phases", HeaderText = "阶段", FillWeight = 12 });
            _planGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "updated", HeaderText = "更新时间", FillWeight = 28 });
            _planGrid.SelectionChanged += (s, e) => RenderPlanTasks();
            _planTaskGrid = Grid();
            _planTaskGrid.Dock = DockStyle.Fill;
            _planTaskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "phase", HeaderText = "阶段", FillWeight = 20 });
            _planTaskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "dept", HeaderText = "部门", FillWeight = 14 });
            _planTaskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "task", HeaderText = "任务", FillWeight = 46 });
            _planTaskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            _planTaskGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "owner", HeaderText = "完成人", FillWeight = 16 });
            Panel planBar = BottomBar();
            _planGenerate = BarButton("AI 生成计划", 102);
            _planGenerate.Click += async (s, e) => await GenerateTeamPlanAsync();
            _planToggle = BarButton("勾选 / 取消", 98);
            _planToggle.Click += async (s, e) => await TogglePlanTaskAsync();
            _planDelete = BarButton("删除计划", 88);
            _planDelete.Click += async (s, e) => await DeletePlanAsync();
            ModernButton planRefresh = BarButton("刷新计划", 88);
            planRefresh.Click += async (s, e) => await LoadTeamPlansAsync();
            planBar.Controls.Add(_planGenerate);
            planBar.Controls.Add(_planToggle);
            planBar.Controls.Add(_planDelete);
            planBar.Controls.Add(planRefresh);
            SplitContainer planSplit = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Vertical,
                SplitterWidth = 6,
                FixedPanel = FixedPanel.Panel1,
                BackColor = Theme.Background
            };
            planSplit.Panel1.Controls.Add(_planGrid);
            planSplit.Panel2.Controls.Add(_planTaskGrid);
            planSplit.SizeChanged += (s, e) =>
            {
                if (planSplit.Width > 700 && planSplit.SplitterDistance > planSplit.Width / 2)
                    planSplit.SplitterDistance = Math.Max(260, (int)(planSplit.Width * 0.36));
            };
            planPage.Controls.Add(planSplit);
            planPage.Controls.Add(planBar);

            TabPage reportsPage = NewTab("汇报");
            _reportsSummary = new RichTextBox
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F),
                Padding = new Padding(18)
            };
            Panel reportsBar = BottomBar();
            _reportsOpen = BarButton("打开汇报中心", 108);
            _reportsOpen.Click += (s, e) => OpenReportsCenter();
            ModernButton quickReport = BarButton("写一条汇报", 94);
            quickReport.Click += (s, e) => OpenReportsCenter();
            reportsBar.Controls.Add(_reportsOpen);
            reportsBar.Controls.Add(quickReport);
            reportsPage.Controls.Add(_reportsSummary);
            reportsPage.Controls.Add(reportsBar);

            TabPage devicePage = NewTab("设备");
            SplitContainer deviceSplit = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Horizontal,
                SplitterWidth = 6,
                BackColor = Theme.Background
            };
            _deviceGrid = Grid();
            _deviceGrid.Dock = DockStyle.Fill;
            _deviceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "设备", FillWeight = 42 });
            _deviceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "spec", HeaderText = "规格 / 数量", FillWeight = 30 });
            _deviceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 16 });
            _deviceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "booking", HeaderText = "预约", FillWeight = 18 });
            Panel deviceBar = BottomBar();
            _deviceAdd = BarButton("＋ 添加设备", 96);
            _deviceAdd.Click += async (s, e) => await AddDeviceAsync();
            _deviceDelete = BarButton("删除设备", 78);
            _deviceDelete.Click += async (s, e) => await DeleteDeviceAsync();
            _deviceBook = BarButton("预约设备", 78);
            _deviceBook.Click += async (s, e) => await BookDeviceAsync();
            deviceBar.Controls.Add(_deviceAdd);
            deviceBar.Controls.Add(_deviceDelete);
            deviceBar.Controls.Add(_deviceBook);
            deviceSplit.Panel1.Controls.Add(_deviceGrid);
            deviceSplit.Panel1.Controls.Add(deviceBar);

            _deviceBookingGrid = Grid();
            _deviceBookingGrid.Dock = DockStyle.Fill;
            _deviceBookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "device", HeaderText = "设备", FillWeight = 22 });
            _deviceBookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "user", HeaderText = "预约人", FillWeight = 15 });
            _deviceBookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "预约时间", FillWeight = 32 });
            _deviceBookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "purpose", HeaderText = "用途", FillWeight = 24 });
            _deviceBookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            Panel bookingBar = BottomBar();
            _deviceApprove = BarButton("批准预约", 84);
            _deviceApprove.Click += async (s, e) => await ReviewDeviceBookingAsync("approved");
            _deviceReject = BarButton("驳回 / 取消", 94);
            _deviceReject.Click += async (s, e) => await ReviewDeviceBookingAsync("rejected");
            ModernButton bookingRefresh = BarButton("刷新预约", 86);
            bookingRefresh.Click += async (s, e) => await LoadDeviceBookingsAsync();
            bookingBar.Controls.Add(_deviceApprove);
            bookingBar.Controls.Add(_deviceReject);
            bookingBar.Controls.Add(bookingRefresh);
            deviceSplit.Panel2.Controls.Add(_deviceBookingGrid);
            deviceSplit.Panel2.Controls.Add(bookingBar);
            deviceSplit.SizeChanged += (s, e) =>
            {
                if (deviceSplit.Height > 400 && deviceSplit.SplitterDistance > deviceSplit.Height / 2)
                    deviceSplit.SplitterDistance = Math.Max(220, (int)(deviceSplit.Height * 0.48));
            };
            devicePage.Controls.Add(deviceSplit);

            TabPage filePage = NewTab("资料");
            _fileGrid = Grid();
            _fileGrid.Dock = DockStyle.Fill;
            _fileGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "文件名", FillWeight = 46 });
            _fileGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "size", HeaderText = "大小", FillWeight = 14 });
            _fileGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "source", HeaderText = "来源", FillWeight = 16 });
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
            _fileReference = BarButton("引用资源 / 飞书", 112);
            _fileReference.Click += (s, e) => OpenFileReference();
            fileBar.Controls.Add(_upload);
            fileBar.Controls.Add(_fileReference);
            fileBar.Controls.Add(_download);
            fileBar.Controls.Add(_fileDelete);
            filePage.Controls.Add(_fileGrid);
            filePage.Controls.Add(fileBar);

            TabPage chatPage = NewTab("群聊");
            SplitContainer chatSplit = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Vertical,
                SplitterWidth = 6,
                FixedPanel = FixedPanel.Panel1,
                BackColor = Theme.Background
            };
            _chatGroupGrid = Grid();
            _chatGroupGrid.Dock = DockStyle.Fill;
            _chatGroupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "群聊", FillWeight = 44 });
            _chatGroupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "type", HeaderText = "类型", FillWeight = 20 });
            _chatGroupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "members", HeaderText = "人数", FillWeight = 16 });
            _chatGroupGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "joined", HeaderText = "状态", FillWeight = 18 });
            _chatGroupGrid.CellDoubleClick += async (s, e) =>
            {
                if (e.RowIndex >= 0) await OpenChatGroupAsync();
            };
            Panel chatGroupBar = BottomBar();
            _chatCreate = BarButton("＋ 建群", 72);
            _chatCreate.Click += async (s, e) => await CreateChatGroupAsync();
            _chatOpen = BarButton("进入", 60);
            _chatOpen.Click += async (s, e) => await OpenChatGroupAsync();
            _chatInvites = BarButton("邀请", 60);
            _chatInvites.Click += async (s, e) => await ProcessChatInvitesAsync();
            _chatLeave = BarButton("退群", 60);
            _chatLeave.Click += async (s, e) => await LeaveChatGroupAsync();
            _chatManage = BarButton("消息管理", 84);
            _chatManage.Click += (s, e) => OpenChatMessageManager();
            chatGroupBar.Controls.Add(_chatCreate);
            chatGroupBar.Controls.Add(_chatOpen);
            chatGroupBar.Controls.Add(_chatInvites);
            chatGroupBar.Controls.Add(_chatLeave);
            chatGroupBar.Controls.Add(_chatManage);
            chatSplit.Panel1.Controls.Add(_chatGroupGrid);
            chatSplit.Panel1.Controls.Add(chatGroupBar);

            Panel chatRight = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Surface };
            _chatTitle = new Label
            {
                Text = "选择群聊开始讨论",
                Dock = DockStyle.Top,
                Height = 46,
                Padding = new Padding(16, 13, 16, 0),
                Font = Theme.Font(11F, FontStyle.Bold),
                ForeColor = Theme.Text,
                BackColor = Theme.Surface
            };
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
            _chatInvite = new ModernButton
            {
                Text = "邀请成员",
                Dock = DockStyle.Right,
                Width = 88,
                Margin = new Padding(8),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _chatInvite.Tag = _chatInvite.BackColor;
            _chatInvite.Click += async (s, e) => await InviteChatMembersAsync();
            composer.Controls.Add(_chatInput);
            composer.Controls.Add(_chatSend);
            composer.Controls.Add(_chatInvite);
            chatRight.Controls.Add(_chat);
            chatRight.Controls.Add(composer);
            chatRight.Controls.Add(_chatTitle);
            chatSplit.Panel2.Controls.Add(chatRight);
            chatPage.Controls.Add(chatSplit);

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
            _attendanceLeave = BarButton("我要请假", 82);
            _attendanceLeave.Click += async (s, e) => await RequestLeaveAsync();
            _attendanceMy = BarButton("我的请假/补签", 110);
            _attendanceMy.Click += (s, e) => OpenMyAttendance();
            _attendanceCheckin = BarButton("签到码打卡", 106);
            _attendanceCheckin.Click += async (s, e) => await CheckinAsync();
            _attendanceCenter = BarButton("考勤中心", 88);
            _attendanceCenter.Click += (s, e) => OpenAttendanceCenter();
            _attendanceSettings = BarButton("考勤设置", 88);
            _attendanceSettings.Click += (s, e) => OpenAttendanceSettings();
            ModernButton attendanceRefresh = BarButton("刷新考勤", 90);
            attendanceRefresh.Click += async (s, e) => await LoadAttendanceAsync();
            attendanceBar.Controls.Add(_attendanceLeave);
            attendanceBar.Controls.Add(_attendanceMy);
            attendanceBar.Controls.Add(_attendanceCheckin);
            attendanceBar.Controls.Add(_attendanceCenter);
            attendanceBar.Controls.Add(_attendanceSettings);
            attendanceBar.Controls.Add(attendanceRefresh);
            attendancePage.Controls.Add(_attendance);
            attendancePage.Controls.Add(attendanceBar);

            TabPage settingsPage = NewTab("设置");
            _settingsInfo = new RichTextBox
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F),
                Padding = new Padding(18)
            };
            Panel settingsBar = BottomBar();
            _settingsEdit = BarButton("编辑小组资料", 112);
            _settingsEdit.Click += async (s, e) => await EditTeamAsync();
            _settingsTransfer = BarButton("转让组长", 88);
            _settingsTransfer.Click += async (s, e) => await TransferOwnerDialogAsync();
            _settingsDissolve = BarButton("解散小组", 88);
            _settingsDissolve.BackColor = Theme.Danger;
            _settingsDissolve.HoverColor = Color.FromArgb(159, 18, 57);
            _settingsDissolve.Tag = _settingsDissolve.BackColor;
            _settingsDissolve.Click += async (s, e) => await DissolveTeamAsync();
            settingsBar.Controls.Add(_settingsEdit);
            settingsBar.Controls.Add(_settingsTransfer);
            settingsBar.Controls.Add(_settingsDissolve);
            settingsPage.Controls.Add(_settingsInfo);
            settingsPage.Controls.Add(settingsBar);

            _tabs.TabPages.Add(overviewPage);
            _tabs.TabPages.Add(taskPage);
            _tabs.TabPages.Add(memberPage);
            _tabs.TabPages.Add(rolePage);
            _tabs.TabPages.Add(planPage);
            _tabs.TabPages.Add(reportsPage);
            _tabs.TabPages.Add(devicePage);
            _tabs.TabPages.Add(filePage);
            _tabs.TabPages.Add(chatPage);
            _tabs.TabPages.Add(attendancePage);
            _tabs.TabPages.Add(settingsPage);
            split.Panel2.Controls.Add(_tabs);
            _tabs.SelectedIndex = 0;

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
            bool chatSplitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 900)
                {
                    split.SplitterDistance = Math.Max(270, (int)(split.Width * 0.24));
                    splitReady = true;
                }
            };
            chatSplit.SizeChanged += (s, e) => {
                if (!chatSplitReady && chatSplit.Width > 700)
                {
                    chatSplit.SplitterDistance = Math.Max(220, (int)(chatSplit.Width * 0.28));
                    chatSplitReady = true;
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
                    _roleGrid.Rows.Clear();
                    _planGrid.Rows.Clear();
                    _planTaskGrid.Rows.Clear();
                    _reportsSummary.Clear();
                    _deviceGrid.Rows.Clear();
                    _deviceBookingGrid.Rows.Clear();
                    _fileGrid.Rows.Clear();
                    _chatGroupGrid.Rows.Clear();
                    _chat.Clear();
                    _attendance.Clear();
                    _settingsInfo.Clear();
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
                _roles = JsonUtil.Rows(_detail, "roles");
                _inviteCode = JsonUtil.Str(team, "invite_code");
                bool owner = JsonUtil.Bool(mine, "is_owner");
                _isOwner = owner;
                _canManageRoles = owner || JsonUtil.Bool(perms, "role");
                _canManageTasks = owner || JsonUtil.Bool(perms, "task");
                _canManageMembers = owner || JsonUtil.Bool(perms, "member");
                _canUploadFiles = owner || JsonUtil.Bool(perms, "file_upload");
                _canDeleteFiles = owner || JsonUtil.Bool(perms, "file_delete");
                _canManageTeam = owner || JsonUtil.Bool(perms, "team");
                _canManageAttendance = owner || JsonUtil.Bool(perms, "attendance");
                _canManageDevices = owner || JsonUtil.Bool(perms, "device");
                _canApproveDevices = owner || JsonUtil.Bool(perms, "device_approve");
                SetTeamActions(true);
                RenderOverview(team, mine, perms);
                RenderTasks();
                RenderMembers();
                RenderRoles();
                RenderSettings(team, mine, perms);
                await LoadTeamPlansAsync();
                await LoadReportsSummaryAsync();
                RenderDevices();
                await LoadDeviceBookingsAsync();
                await LoadFilesAsync();
                await LoadChatGroupsAsync();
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
            _memberRole.Enabled = hasTeam && _canManageMembers;
            _memberSelfRole.Enabled = hasTeam;
            _memberRemove.Enabled = hasTeam && _canManageMembers;
            _memberTransfer.Enabled = hasTeam && _isOwner;
            _memberAiGrouping.Enabled = hasTeam && _canManageMembers;
            _roleAdd.Enabled = hasTeam && _canManageRoles;
            _roleEdit.Enabled = hasTeam && _canManageRoles;
            _roleDelete.Enabled = hasTeam && _canManageRoles;
            _planGenerate.Enabled = hasTeam && (_isOwner || _canManageTeam);
            _planToggle.Enabled = hasTeam;
            _planDelete.Enabled = hasTeam && (_isOwner || _canManageTeam);
            _reportsOpen.Enabled = hasTeam;
            _deviceAdd.Enabled = hasTeam && _canManageDevices;
            _deviceDelete.Enabled = hasTeam && _canManageDevices;
            _deviceBook.Enabled = hasTeam && _devices.Count > 0;
            _deviceApprove.Enabled = hasTeam && _canApproveDevices;
            _deviceReject.Enabled = hasTeam;
            _taskAdd.Enabled = hasTeam && _canManageTasks;
            _taskToggle.Enabled = _taskAdd.Enabled;
            _taskDelete.Enabled = _taskAdd.Enabled;
            _upload.Enabled = hasTeam && _canUploadFiles;
            _download.Enabled = hasTeam;
            _fileDelete.Enabled = hasTeam && _canDeleteFiles;
            _fileReference.Enabled = hasTeam && _canUploadFiles;
            _attendanceCheckin.Enabled = hasTeam;
            _attendanceLeave.Enabled = hasTeam;
            _attendanceMy.Enabled = hasTeam;
            _attendanceCenter.Enabled = hasTeam && _canManageAttendance;
            _attendanceSettings.Enabled = hasTeam && _canManageAttendance;
            _chatCreate.Enabled = hasTeam;
            _chatOpen.Enabled = hasTeam;
            _chatLeave.Enabled = hasTeam;
            _chatInvites.Enabled = hasTeam;
            _chatManage.Enabled = hasTeam && _chatGroupId > 0;
            _chatSend.Enabled = hasTeam && _chatGroupId > 0;
            _chatInvite.Enabled = hasTeam && _chatGroupId > 0;
            _settingsEdit.Enabled = hasTeam && _canManageTeam;
            _settingsTransfer.Enabled = hasTeam && _isOwner;
            _settingsDissolve.Enabled = hasTeam && _isOwner;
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
                int idx = _memberGrid.Rows.Add(name, role, JsonUtil.Str(member, "join_time"));
                _memberGrid.Rows[idx].Tag = member;
            }
        }

        private void RenderRoles()
        {
            _roleGrid.Rows.Clear();
            foreach (Dictionary<string, object> role in _roles)
            {
                int roleId = JsonUtil.Int(role, "id");
                int count = _members.Count(m => JsonUtil.Ints(m, "role_ids").Contains(roleId));
                List<string> permissionKeys = JsonUtil.Strings(role, "permissions");
                List<string> labels = new List<string>();
                foreach (string key in permissionKeys) labels.Add(PermissionLabel(key));
                int idx = _roleGrid.Rows.Add(
                    JsonUtil.Str(role, "name"),
                    "Lv." + JsonUtil.Int(role, "level"),
                    count + " 人",
                    labels.Count == 0 ? "无管理权限" : string.Join("、", labels.ToArray())
                );
                _roleGrid.Rows[idx].Tag = role;
            }
        }

        private async Task LoadTeamPlansAsync()
        {
            _plans = await _state.Api.GetRowsAsync("/team/" + _teamId + "/plan");
            _planGrid.Rows.Clear();
            foreach (Dictionary<string, object> plan in _plans)
            {
                Dictionary<string, object> body = JsonUtil.Dict(plan, "plan");
                List<Dictionary<string, object>> phases = JsonUtil.Rows(body, "phases");
                int idx = _planGrid.Rows.Add(
                    JsonUtil.Str(plan, "title"),
                    FirstNonEmpty(JsonUtil.Str(body, "comp_name"), "未关联竞赛"),
                    phases.Count + " 个阶段",
                    JsonUtil.Str(plan, "update_time"));
                _planGrid.Rows[idx].Tag = plan;
            }
            if (_planGrid.Rows.Count > 0)
            {
                _planGrid.Rows[0].Selected = true;
                _planGrid.CurrentCell = _planGrid.Rows[0].Cells[0];
            }
            RenderPlanTasks();
        }

        private void RenderPlanTasks()
        {
            _planTaskGrid.Rows.Clear();
            Dictionary<string, object> plan = SelectedPlan();
            if (plan == null) return;
            Dictionary<string, object> body = JsonUtil.Dict(plan, "plan");
            List<Dictionary<string, object>> phases = JsonUtil.Rows(body, "phases");
            for (int pi = 0; pi < phases.Count; pi++)
            {
                Dictionary<string, object> phase = phases[pi];
                List<Dictionary<string, object>> tasks = JsonUtil.Rows(phase, "tasks");
                for (int ti = 0; ti < tasks.Count; ti++)
                {
                    Dictionary<string, object> task = tasks[ti];
                    bool done = JsonUtil.Bool(task, "done");
                    bool multi = JsonUtil.Str(task, "mode") == "multi";
                    string status = done ? "已完成" : (multi
                        ? "多次 " + JsonUtil.Int(task, "count") + "/" + JsonUtil.Int(task, "target", 3)
                        : "待完成");
                    int idx = _planTaskGrid.Rows.Add(
                        JsonUtil.Str(phase, "phase"),
                        FirstNonEmpty(JsonUtil.Str(task, "dept"), "通用"),
                        JsonUtil.Str(task, "text"),
                        status,
                        JsonUtil.Str(task, "done_by"));
                    _planTaskGrid.Rows[idx].Tag = new Dictionary<string, object>
                    {
                        { "plan", plan },
                        { "task", task },
                        { "phase_idx", pi },
                        { "task_idx", ti }
                    };
                    if (done) _planTaskGrid.Rows[idx].DefaultCellStyle.ForeColor = Theme.Muted;
                }
            }
        }

        private Dictionary<string, object> SelectedPlan()
        {
            if (_planGrid.SelectedRows.Count == 0) return null;
            return _planGrid.SelectedRows[0].Tag as Dictionary<string, object>;
        }

        private void RenderDevices()
        {
            _devices = JsonUtil.Rows(_detail, "devices");
            _deviceGrid.Rows.Clear();
            foreach (Dictionary<string, object> device in _devices)
            {
                int pending = _deviceBookings.Count(b =>
                    JsonUtil.Int(b, "device_id") == JsonUtil.Int(device, "id") &&
                    JsonUtil.Str(b, "status") == "pending");
                int idx = _deviceGrid.Rows.Add(
                    JsonUtil.Str(device, "name"),
                    JsonUtil.Str(device, "spec"),
                    JsonUtil.Bool(device, "in_use") ? "使用中" : "空闲",
                    pending > 0 ? pending + " 条待审" : "无待审"
                );
                _deviceGrid.Rows[idx].Tag = device;
            }
            _deviceBook.Enabled = _devices.Count > 0;
        }

        private async Task LoadDeviceBookingsAsync()
        {
            _deviceBookings = await _state.Api.GetRowsAsync("/team/" + _teamId + "/bookings");
            _deviceBookingGrid.Rows.Clear();
            foreach (Dictionary<string, object> booking in _deviceBookings)
            {
                int idx = _deviceBookingGrid.Rows.Add(
                    JsonUtil.Str(booking, "device_name"),
                    FirstNonEmpty(JsonUtil.Str(booking, "user_name"), "成员"),
                    JsonUtil.Str(booking, "start_time") + " ~ " + JsonUtil.Str(booking, "end_time"),
                    JsonUtil.Str(booking, "purpose"),
                    DeviceBookingStatusText(JsonUtil.Str(booking, "status"))
                );
                _deviceBookingGrid.Rows[idx].Tag = booking;
            }
            RenderDevices();
        }

        private async Task AddDeviceAsync()
        {
            if (!_canManageDevices) return;
            using (AddDeviceDialog dialog = new AddDeviceDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/team/" + _teamId + "/device", new Dictionary<string, object>
                    {
                        { "name", dialog.DeviceName },
                        { "spec", dialog.DeviceSpec }
                    });
                    await LoadTeamDetailAsync();
                    _status.Text = "设备已添加。";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "添加设备失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DeleteDeviceAsync()
        {
            if (_deviceGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> device = _deviceGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (device == null) return;
            if (MessageBox.Show("确定删除设备「" + JsonUtil.Str(device, "name") + "」？", "删除设备",
                MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/device/" + JsonUtil.Int(device, "id"));
                await LoadTeamDetailAsync();
                _status.Text = "设备已删除。";
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除设备失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task BookDeviceAsync()
        {
            if (_devices.Count == 0) return;
            using (DeviceBookingDialog dialog = new DeviceBookingDialog(_devices))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/team/" + _teamId + "/booking",
                        new Dictionary<string, object>
                        {
                            { "device_id", dialog.DeviceId },
                            { "start_time", dialog.StartTime },
                            { "end_time", dialog.EndTime },
                            { "purpose", dialog.Purpose }
                        });
                    MessageBox.Show(JsonUtil.Str(result, "message"), "预约已提交", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadDeviceBookingsAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "提交预约失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task ReviewDeviceBookingAsync(string status)
        {
            if (_deviceBookingGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> booking = _deviceBookingGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (booking == null) return;
            if (JsonUtil.Str(booking, "status") != "pending")
            {
                MessageBox.Show("该预约已经处理。", "无法操作", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            bool mine = JsonUtil.Int(booking, "user_id") == JsonUtil.Int(_state.User, "id");
            Dictionary<string, object> body;
            if (status == "approved")
            {
                if (!_canApproveDevices) return;
                body = new Dictionary<string, object> { { "status", "approved" } };
            }
            else if (_canApproveDevices)
            {
                body = new Dictionary<string, object> { { "status", "rejected" } };
            }
            else if (mine)
            {
                body = new Dictionary<string, object>();
            }
            else return;
            try
            {
                Dictionary<string, object> result = await _state.Api.PutObjectAsync(
                    "/team/" + _teamId + "/booking/" + JsonUtil.Int(booking, "id"), body);
                MessageBox.Show(JsonUtil.Str(result, "message"), "预约状态已更新", MessageBoxButtons.OK, MessageBoxIcon.Information);
                await LoadDeviceBookingsAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "操作失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task GenerateTeamPlanAsync()
        {
            if (!_isOwner && !_canManageTeam) return;
            try
            {
                List<Dictionary<string, object>> competitions = await _state.Api.GetRowsAsync("/competition");
                if (competitions.Count == 0)
                {
                    MessageBox.Show("没有可用的竞赛数据。", "无法生成", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                using (CompetitionPickerDialog picker = new CompetitionPickerDialog(competitions))
                {
                    if (picker.ShowDialog(FindForm()) != DialogResult.OK) return;
                    _planGenerate.Enabled = false;
                    _planGenerate.Text = "生成中…";
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/team/" + _teamId + "/plan/generate",
                        new Dictionary<string, object> { { "comp_id", picker.CompetitionId } }, 110);
                    await LoadTeamPlansAsync();
                    _status.Text = JsonUtil.Bool(result, "template")
                        ? "AI 不可用，已生成模板计划。" : "小组 AI 计划已生成。";
                }
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "生成计划失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            finally
            {
                _planGenerate.Enabled = _isOwner || _canManageTeam;
                _planGenerate.Text = "AI 生成计划";
            }
        }

        private async Task TogglePlanTaskAsync()
        {
            if (_planTaskGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> meta = _planTaskGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (meta == null) return;
            Dictionary<string, object> plan = JsonUtil.Dict(meta, "plan");
            Dictionary<string, object> task = JsonUtil.Dict(meta, "task");
            int phaseIdx = JsonUtil.Int(meta, "phase_idx");
            int taskIdx = JsonUtil.Int(meta, "task_idx");
            string basePath = "/team/" + _teamId + "/plan/" + JsonUtil.Int(plan, "id") + "/task";
            try
            {
                if (JsonUtil.Str(task, "mode") == "multi")
                {
                    if (JsonUtil.Bool(task, "done"))
                    {
                        MessageBox.Show("该多次任务已经达标。撤销完成记录请在网站计划详情中操作。",
                            "多次任务", MessageBoxButtons.OK, MessageBoxIcon.Information);
                        return;
                    }
                    await _state.Api.PostObjectAsync(basePath + "/complete", new Dictionary<string, object>
                    {
                        { "phase_idx", phaseIdx },
                        { "task_idx", taskIdx },
                        { "complete", true }
                    });
                }
                else
                {
                    await _state.Api.PostObjectAsync(basePath, new Dictionary<string, object>
                    {
                        { "phase_idx", phaseIdx },
                        { "task_idx", taskIdx },
                        { "done", !JsonUtil.Bool(task, "done") }
                    });
                }
                await LoadTeamPlansAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "更新任务失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task DeletePlanAsync()
        {
            Dictionary<string, object> plan = SelectedPlan();
            if (plan == null) return;
            if (MessageBox.Show("确定删除计划「" + JsonUtil.Str(plan, "title") + "」？", "删除计划",
                MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/plan/" + JsonUtil.Int(plan, "id"));
                await LoadTeamPlansAsync();
                _status.Text = "小组计划已删除。";
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task LoadReportsSummaryAsync()
        {
            _reportsSummary.Clear();
            Append(_reportsSummary, "小组汇报中心\r\n", Theme.Font(17F, FontStyle.Bold), Theme.Text);
            Append(_reportsSummary, "集中处理周期打卡、定时汇报、自由汇报、评论、组长评价和优秀汇报。\r\n\r\n",
                Theme.Font(9F), Theme.Muted);
            try
            {
                List<Dictionary<string, object>> logs = await _state.Api.GetRowsAsync(
                    "/team/" + _teamId + "/logs?limit=300&meta=1");
                Dictionary<string, object> mine = await _state.Api.GetObjectAsync("/team/" + _teamId + "/checkin/my");
                List<Dictionary<string, object>> dues = JsonUtil.Rows(mine, "dues");
                int featured = logs.Count(l => JsonUtil.Bool(l, "featured"));
                int pending = dues.Count(d => JsonUtil.Str(d, "status") != "submitted");
                Append(_reportsSummary, "汇报记录  " + logs.Count + " 条\r\n", Theme.Font(10F, FontStyle.Bold), Theme.Text);
                Append(_reportsSummary, "待提交周期任务  " + pending + " 项\r\n", Theme.Font(9.2F), pending > 0 ? Theme.Accent : Theme.Muted);
                Append(_reportsSummary, "优秀汇报  " + featured + " 条\r\n", Theme.Font(9.2F), featured > 0 ? Theme.PrimaryDark : Theme.Muted);
                if (logs.Count > 0)
                    Append(_reportsSummary, "最近汇报  " + JsonUtil.Str(logs[0], "create_time") + " · "
                        + FirstNonEmpty(JsonUtil.Str(logs[0], "nickname"), "成员") + "\r\n", Theme.Font(8.8F), Theme.Muted);
                Append(_reportsSummary, "\r\n点击“打开汇报中心”查看周期任务、汇报时间线、评论区、组长评价和周期看板。",
                    Theme.Font(8.8F), Theme.Subtle);
            }
            catch (Exception ex)
            {
                Append(_reportsSummary, "汇报摘要加载失败：" + ex.Message, Theme.Font(9F), Theme.Danger);
            }
        }

        private void OpenReportsCenter()
        {
            if (_teamId <= 0) return;
            using (TeamReportsDialog dialog = new TeamReportsDialog(_state, _teamId, _members, _canManageTasks))
                dialog.ShowDialog(FindForm());
            LoadReportsSummaryQuietly();
        }

        private async void LoadReportsSummaryQuietly()
        {
            try { await LoadReportsSummaryAsync(); }
            catch { }
        }

        private void RenderSettings(Dictionary<string, object> team, Dictionary<string, object> mine, Dictionary<string, object> perms)
        {
            _settingsInfo.Clear();
            Append(_settingsInfo, "小组设置\r\n", Theme.Font(16F, FontStyle.Bold), Theme.Text);
            Append(_settingsInfo, JsonUtil.Str(team, "name") + "\r\n", Theme.Font(11F, FontStyle.Bold), Theme.PrimaryDark);
            Append(_settingsInfo, FirstNonEmpty(JsonUtil.Str(team, "desc"), "暂无小组简介") + "\r\n\r\n", Theme.Font(9F), Theme.Muted);
            Append(_settingsInfo, "邀请码  " + _inviteCode + "\r\n", Theme.Font(9F), Theme.Text);
            Append(_settingsInfo, "组长  " + OwnerName() + "\r\n", Theme.Font(9F), Theme.Text);
            Append(_settingsInfo, "我的权限  " + (JsonUtil.Bool(mine, "is_owner") ? "组长全权限" : PermissionText(perms)) + "\r\n\r\n", Theme.Font(9F), Theme.Text);
            Append(_settingsInfo, "危险操作\r\n", Theme.Font(10F, FontStyle.Bold), Theme.Danger);
            Append(_settingsInfo, "转让组长后，你会变为普通成员，但保留现有角色。\r\n解散小组会删除任务、群聊、资料、考勤和计划，且不可恢复。\r\n",
                Theme.Font(8.8F), Theme.Muted);
        }

        private async Task LoadFilesAsync()
        {
            _fileGrid.Rows.Clear();
            List<Dictionary<string, object>> files = await _state.Api.GetRowsAsync("/team/" + _teamId + "/files");
            foreach (Dictionary<string, object> file in files)
            {
                int idx = _fileGrid.Rows.Add(
                    JsonUtil.Str(file, "file_name"),
                    string.IsNullOrWhiteSpace(JsonUtil.Str(file, "external_url")) ? FormatSize(JsonUtil.Long(file, "file_size")) : "飞书链接",
                    !string.IsNullOrWhiteSpace(JsonUtil.Str(file, "external_url")) ? "飞书"
                        : (JsonUtil.Int(file, "resource_ref") > 0 ? "站内引用" : "站内上传"),
                    JsonUtil.Str(file, "uploader"),
                    JsonUtil.Str(file, "create_time")
                );
                _fileGrid.Rows[idx].Tag = file;
            }
        }

        private async Task LoadChatGroupsAsync()
        {
            _chatGroupGrid.Rows.Clear();
            List<Dictionary<string, object>> groups = await _state.Api.GetRowsAsync("/team/" + _teamId + "/chat-groups");
            int previous = _chatGroupId;
            _chatGroupId = 0;
            foreach (Dictionary<string, object> group in groups)
            {
                bool joined = JsonUtil.Bool(group, "joined");
                bool isPrivate = JsonUtil.Str(group, "visibility") == "private";
                int idx = _chatGroupGrid.Rows.Add(
                    JsonUtil.Str(group, "name"),
                    isPrivate ? "私有" : "公开",
                    JsonUtil.Int(group, "member_count") > 0 ? JsonUtil.Int(group, "member_count") + " 人" : "-",
                    joined ? "已加入" : (isPrivate ? "需邀请" : "可加入")
                );
                _chatGroupGrid.Rows[idx].Tag = group;
                if (previous > 0 && JsonUtil.Int(group, "id") == previous && joined)
                    _chatGroupGrid.Rows[idx].Selected = true;
            }
            if (_chatGroupGrid.SelectedRows.Count == 0 && _chatGroupGrid.Rows.Count > 0)
            {
                _chatGroupGrid.Rows[0].Selected = true;
                _chatGroupGrid.CurrentCell = _chatGroupGrid.Rows[0].Cells[0];
            }
            Dictionary<string, object> selected = SelectedChatGroup();
            if (selected != null && JsonUtil.Bool(selected, "joined"))
                await LoadChatMessagesAsync(selected);
            else
            {
                _chat.Clear();
                _chatTitle.Text = "选择群聊开始讨论";
                _chatSend.Enabled = false;
                _chatInvite.Enabled = false;
                if (groups.Count == 0)
                    Append(_chat, "还没有群聊，点击左侧“建群”创建第一个讨论群。\r\n", Theme.Font(9F), Theme.Muted);
            }
        }

        private Dictionary<string, object> SelectedChatGroup()
        {
            if (_chatGroupGrid.SelectedRows.Count == 0) return null;
            return _chatGroupGrid.SelectedRows[0].Tag as Dictionary<string, object>;
        }

        private async Task OpenChatGroupAsync()
        {
            Dictionary<string, object> group = SelectedChatGroup();
            if (group == null)
            {
                MessageBox.Show("请先选择一个群聊。", "未选择群聊", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            int gid = JsonUtil.Int(group, "id");
            if (!JsonUtil.Bool(group, "joined"))
            {
                try
                {
                    await _state.Api.PostObjectAsync("/team/chat-group/" + gid + "/join", new Dictionary<string, object>());
                    await LoadChatGroupsAsync();
                    SelectChatGroupRow(gid);
                }
                catch (Exception ex)
                {
                    MessageBox.Show(ex.Message, "无法加入群聊", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
            }
            Dictionary<string, object> latest = SelectedChatGroup();
            if (latest == null) return;
            await LoadChatMessagesAsync(latest);
        }

        private async Task LoadChatMessagesAsync(Dictionary<string, object> group)
        {
            int gid = JsonUtil.Int(group, "id");
            if (gid <= 0) return;
            _chatGroupId = gid;
            _chatTitle.Text = JsonUtil.Str(group, "name") + "  ·  " +
                (JsonUtil.Str(group, "visibility") == "private" ? "私有群" : "公开群");
            _chatSend.Enabled = true;
            _chatInvite.Enabled = true;
            _chatManage.Enabled = true;
            _chat.Clear();
            try
            {
                Dictionary<string, object> detail = await _state.Api.GetObjectAsync("/team/chat-group/" + gid);
                if (JsonUtil.Bool(detail, "locked"))
                {
                    Append(_chat, "私有群聊，仅群成员可查看。\r\n", Theme.Font(9.2F), Theme.Muted);
                    _chatSend.Enabled = false;
                    _chatInvite.Enabled = false;
                    _chatManage.Enabled = false;
                    return;
                }
                int memberCount = JsonUtil.Int(detail, "member_count");
                _chatTitle.Text = JsonUtil.Str(detail, "name") + "  ·  " + memberCount + " 人  ·  " +
                    (JsonUtil.Str(detail, "visibility") == "private" ? "私有群" : "公开群");
                List<Dictionary<string, object>> messages = await _state.Api.GetRowsAsync(
                    "/team/chat-group/" + gid + "/messages?limit=50");
                foreach (Dictionary<string, object> message in messages)
                {
                    Append(_chat, FirstNonEmpty(JsonUtil.Str(message, "nickname"), "成员") + "  ·  " + JsonUtil.Str(message, "create_time") + "\r\n",
                        Theme.Font(8.3F, FontStyle.Bold), Theme.PrimaryDark);
                    Append(_chat, JsonUtil.Str(message, "content") + "\r\n\r\n", Theme.Font(9.1F), Theme.Text);
                }
                if (messages.Count == 0) Append(_chat, "暂无群聊消息，发送第一条消息开始协作。\r\n", Theme.Font(9F), Theme.Muted);
                _chat.SelectionStart = _chat.TextLength;
                _chat.ScrollToCaret();
            }
            catch (Exception ex)
            {
                Append(_chat, "群聊加载失败：" + ex.Message, Theme.Font(9F), Theme.Danger);
            }
        }

        private void SelectChatGroupRow(int groupId)
        {
            foreach (DataGridViewRow row in _chatGroupGrid.Rows)
            {
                Dictionary<string, object> group = row.Tag as Dictionary<string, object>;
                if (group != null && JsonUtil.Int(group, "id") == groupId)
                {
                    row.Selected = true;
                    _chatGroupGrid.CurrentCell = row.Cells[0];
                    return;
                }
            }
        }

        private async Task CreateChatGroupAsync()
        {
            using (ChatGroupCreateDialog dialog = new ChatGroupCreateDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync("/team/" + _teamId + "/chat-groups",
                        new Dictionary<string, object>
                        {
                            { "name", dialog.GroupName },
                            { "visibility", dialog.Visibility }
                        });
                    await LoadChatGroupsAsync();
                    SelectChatGroupRow(JsonUtil.Int(result, "id"));
                    await OpenChatGroupAsync();
                    _status.Text = "群聊已创建。";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "创建群聊失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task LeaveChatGroupAsync()
        {
            Dictionary<string, object> group = SelectedChatGroup();
            if (group == null) return;
            if (!JsonUtil.Bool(group, "joined"))
            {
                MessageBox.Show("你还没有加入该群聊。", "无法退群", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (MessageBox.Show("确定退出群聊「" + JsonUtil.Str(group, "name") + "」？",
                "退出群聊", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                    "/team/chat-group/" + JsonUtil.Int(group, "id") + "/leave", new Dictionary<string, object>());
                MessageBox.Show(JsonUtil.Str(result, "message"), "已退出", MessageBoxButtons.OK, MessageBoxIcon.Information);
                _chatGroupId = 0;
                await LoadChatGroupsAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "退群失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task ProcessChatInvitesAsync()
        {
            try
            {
                List<Dictionary<string, object>> invites = await _state.Api.GetRowsAsync("/team/chat-invites");
                List<Dictionary<string, object>> filtered = invites.Where(x => JsonUtil.Int(x, "team_id") == _teamId).ToList();
                if (filtered.Count == 0)
                {
                    MessageBox.Show("当前没有待处理的群聊邀请。", "群聊邀请", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                using (ChatInvitesDialog dialog = new ChatInvitesDialog(filtered))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK || dialog.SelectedInvite == null) return;
                    Dictionary<string, object> invite = dialog.SelectedInvite;
                    int gid = JsonUtil.Int(invite, "group_id");
                    int iid = JsonUtil.Int(invite, "id");
                    string action = dialog.Accepted ? "accept" : "reject";
                    await _state.Api.PostObjectAsync("/team/chat-group/" + gid + "/invites/" + iid + "/" + action,
                        new Dictionary<string, object>());
                    await LoadChatGroupsAsync();
                    if (dialog.Accepted)
                    {
                        SelectChatGroupRow(gid);
                        await OpenChatGroupAsync();
                    }
                    _status.Text = dialog.Accepted ? "已加入群聊。" : "已拒绝群聊邀请。";
                }
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "处理邀请失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task InviteChatMembersAsync()
        {
            Dictionary<string, object> group = SelectedChatGroup();
            if (group == null || _chatGroupId <= 0) return;
            try
            {
                Dictionary<string, object> detail = await _state.Api.GetObjectAsync("/team/chat-group/" + _chatGroupId);
                List<Dictionary<string, object>> groupMembers = JsonUtil.Rows(detail, "members");
                List<int> existing = groupMembers.Select(m => JsonUtil.Int(m, "id")).ToList();
                List<Dictionary<string, object>> candidates = _members
                    .Where(m => !existing.Contains(JsonUtil.Int(m, "id")) && !JsonUtil.Bool(m, "is_me"))
                    .ToList();
                if (candidates.Count == 0)
                {
                    MessageBox.Show("没有可邀请的其他小组成员。", "群聊邀请", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                using (ChatMemberInviteDialog dialog = new ChatMemberInviteDialog(candidates))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                    foreach (int uid in dialog.SelectedIds)
                    {
                        await _state.Api.PostObjectAsync("/team/chat-group/" + _chatGroupId + "/invites",
                            new Dictionary<string, object> { { "user_id", uid } });
                    }
                    MessageBox.Show("群聊邀请已发出。", "邀请已发送", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "邀请失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private void OpenChatMessageManager()
        {
            Dictionary<string, object> group = SelectedChatGroup();
            if (group == null || _chatGroupId <= 0) return;
            using (ChatMessageManageDialog dialog = new ChatMessageManageDialog(
                _state, _teamId, _chatGroupId, JsonUtil.Str(group, "name")))
                dialog.ShowDialog(FindForm());
            Dictionary<string, object> current = SelectedChatGroup();
            if (current != null) LoadChatMessagesQuietly(current);
        }

        private async void LoadChatMessagesQuietly(Dictionary<string, object> group)
        {
            try { await LoadChatMessagesAsync(group); }
            catch { }
        }

        private async Task LoadAttendanceAsync()
        {
            _attendance.Clear();
            if (_teamId <= 0) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/my");
                Dictionary<string, object> policy = JsonUtil.Dict(result, "policy");
                _attendancePolicy = policy;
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
                List<Dictionary<string, object>> leaves = JsonUtil.Rows(result, "leaves");
                List<Dictionary<string, object>> makeups = JsonUtil.Rows(result, "makeups");
                Append(_attendance, "\r\n请假记录  " + leaves.Count + " 条    补签记录  " + makeups.Count + " 条\r\n",
                    Theme.Font(9F), Theme.Muted);
                foreach (Dictionary<string, object> leave in leaves.Take(3))
                {
                    Append(_attendance, "· " + JsonUtil.Str(leave, "start_date") + " 至 " + JsonUtil.Str(leave, "end_date")
                        + "  " + JsonUtil.Str(leave, "leave_type") + "  " + AttendanceLeaveText(JsonUtil.Str(leave, "status")) + "\r\n",
                        Theme.Font(8.6F), Theme.Text);
                }
                Append(_attendance, "\r\n可使用“我的请假/补签”查看审批和补签，使用“考勤中心”查看完整看板与统计。",
                    Theme.Font(8.6F), Theme.Subtle);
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

        private async Task EditRoleAsync()
        {
            Dictionary<string, object> role = SelectedRole();
            if (role == null)
            {
                MessageBox.Show("请先在角色列表中选择一个角色。", "未选择角色", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (RoleEditorDialog dialog = new RoleEditorDialog(role))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/team/" + _teamId + "/role", new Dictionary<string, object>
                    {
                        { "id", dialog.RoleId },
                        { "name", dialog.RoleName },
                        { "level", dialog.RoleLevel },
                        { "permissions", dialog.SelectedPermissions }
                    });
                    await LoadTeamDetailAsync();
                    _status.Text = "角色已更新。";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "保存角色失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DeleteRoleAsync()
        {
            Dictionary<string, object> role = SelectedRole();
            if (role == null)
            {
                MessageBox.Show("请先在角色列表中选择一个角色。", "未选择角色", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (MessageBox.Show("确定删除角色「" + JsonUtil.Str(role, "name") + "」？引用该角色的成员将失去此角色。",
                "删除角色", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/role/" + JsonUtil.Int(role, "id"));
                await LoadTeamDetailAsync();
                _status.Text = "角色已删除。";
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除角色失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task EditMemberRolesAsync()
        {
            Dictionary<string, object> member = SelectedMember();
            if (member == null)
            {
                MessageBox.Show("请先在成员列表中选择一名成员。", "未选择成员", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (JsonUtil.Bool(member, "is_me") && !_canManageMembers)
            {
                await EditMyRolesAsync();
                return;
            }
            if (!_canManageMembers) return;
            if (_roles.Count == 0)
            {
                MessageBox.Show("当前小组还没有自定义角色，请先创建角色。", "暂无角色", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (MemberRoleDialog dialog = new MemberRoleDialog(member, _roles))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/team/" + _teamId + "/member", new Dictionary<string, object>
                    {
                        { "user_id", JsonUtil.Int(member, "id") },
                        { "role_ids", dialog.SelectedRoleIds }
                    });
                    await LoadTeamDetailAsync();
                    _status.Text = "成员角色已更新。";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "分配角色失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task EditMyRolesAsync()
        {
            Dictionary<string, object> me = _members.FirstOrDefault(m => JsonUtil.Bool(m, "is_me"));
            if (me == null)
            {
                MessageBox.Show("未找到当前成员信息。", "无法操作", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (_roles.Count == 0)
            {
                MessageBox.Show("当前小组还没有自定义角色。", "暂无角色", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (MemberRoleDialog dialog = new MemberRoleDialog(me, _roles))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/team/" + _teamId + "/member/self-role", new Dictionary<string, object>
                    {
                        { "role_ids", dialog.SelectedRoleIds }
                    });
                    await LoadTeamDetailAsync();
                    _status.Text = "我的角色已更新。";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "更新角色失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task RemoveMemberAsync()
        {
            Dictionary<string, object> member = SelectedMember();
            if (member == null)
            {
                MessageBox.Show("请先在成员列表中选择一名成员。", "未选择成员", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (JsonUtil.Bool(member, "is_owner"))
            {
                MessageBox.Show("不能直接移除组长，请先转让组长。", "无法移除", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            string name = FirstNonEmpty(JsonUtil.Str(member, "nickname"), JsonUtil.Str(member, "username"));
            if (MessageBox.Show("确定将 " + name + " 移出小组？", "移出成员",
                MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/member/" + JsonUtil.Int(member, "id"));
                await LoadTeamDetailAsync();
                _status.Text = "成员已移出小组。";
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "移除成员失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task TransferOwnerAsync()
        {
            Dictionary<string, object> member = SelectedMember();
            if (member == null)
            {
                MessageBox.Show("请先在成员列表中选择新的组长。", "未选择成员", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (JsonUtil.Bool(member, "is_owner"))
            {
                MessageBox.Show("该成员已经是组长。", "无需转让", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            await ConfirmTransferAsync(JsonUtil.Int(member, "id"), FirstNonEmpty(JsonUtil.Str(member, "nickname"), JsonUtil.Str(member, "username")));
        }

        private async Task TransferOwnerDialogAsync()
        {
            List<Dictionary<string, object>> candidates = _members.Where(m => !JsonUtil.Bool(m, "is_owner")).ToList();
            if (candidates.Count == 0)
            {
                MessageBox.Show("没有可转让的其他成员。", "无法转让", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (TransferOwnerDialog dialog = new TransferOwnerDialog(candidates))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                await ConfirmTransferAsync(dialog.UserId, dialog.UserName);
            }
        }

        private async Task ConfirmTransferAsync(int userId, string userName)
        {
            if (userId <= 0) return;
            if (MessageBox.Show("确定将组长转让给 " + userName + "？转让后你会变为普通成员。", "转让组长",
                MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.PostObjectAsync("/team/" + _teamId + "/transfer",
                    new Dictionary<string, object> { { "user_id", userId } });
                await LoadAsync();
                _status.Text = "组长已转让。";
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "转让失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task EditTeamAsync()
        {
            Dictionary<string, object> team = JsonUtil.Dict(_detail, "team");
            using (EditTeamDialog dialog = new EditTeamDialog(team))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PutObjectAsync("/team/" + _teamId, new Dictionary<string, object>
                    {
                        { "name", dialog.TeamName },
                        { "desc", dialog.TeamDescription }
                    });
                    await LoadAsync();
                    _status.Text = "小组资料已更新。";
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "保存失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DissolveTeamAsync()
        {
            Dictionary<string, object> team = JsonUtil.Dict(_detail, "team");
            string name = JsonUtil.Str(team, "name");
            if (MessageBox.Show("确定解散小组「" + name + "」？\r\n\r\n任务、群聊、资料、考勤和计划都会删除，且不可恢复。",
                "解散小组", MessageBoxButtons.YesNo, MessageBoxIcon.Error) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId);
                _teamId = 0;
                _detail = null;
                await LoadAsync();
                _status.Text = "小组已解散。";
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "解散失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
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

        private async Task AiGroupingAsync()
        {
            if (!_canManageMembers) return;
            try
            {
                _memberAiGrouping.Enabled = false;
                _memberAiGrouping.Text = "分析中…";
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                    "/team/" + _teamId + "/ai-grouping", new Dictionary<string, object>(), 110);
                List<Dictionary<string, object>> assignments = JsonUtil.Rows(result, "assignments");
                if (assignments.Count == 0)
                {
                    MessageBox.Show(FirstNonEmpty(JsonUtil.Str(result, "message"), "AI 未返回分组建议。"),
                        "AI 智能分组", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                using (AiGroupingDialog dialog = new AiGroupingDialog(assignments))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK || !dialog.ApplyRequested) return;
                    int applied = 0;
                    foreach (Dictionary<string, object> assignment in assignments)
                    {
                        try
                        {
                            await _state.Api.PostObjectAsync("/team/" + _teamId + "/member", new Dictionary<string, object>
                            {
                                { "user_id", JsonUtil.Int(assignment, "user_id") },
                                { "role_ids", new List<int> { JsonUtil.Int(assignment, "suggest_role_id") } }
                            });
                            applied++;
                        }
                        catch { }
                    }
                    await LoadTeamDetailAsync();
                    MessageBox.Show("已应用 " + applied + " / " + assignments.Count + " 名成员的分组建议。",
                        "AI 分组完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "AI 智能分组失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            finally
            {
                _memberAiGrouping.Enabled = _canManageMembers;
                _memberAiGrouping.Text = "AI 智能分组";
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

        private void OpenFileReference()
        {
            if (_teamId <= 0 || !_canUploadFiles) return;
            using (TeamFileReferenceDialog dialog = new TeamFileReferenceDialog(_state, _teamId))
            {
                if (dialog.ShowDialog(FindForm()) == DialogResult.OK)
                    ReloadFilesQuietly();
            }
        }

        private async void ReloadFilesQuietly()
        {
            try { await LoadFilesAsync(); }
            catch { }
        }

        private async Task DownloadFileAsync()
        {
            if (_fileGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> file = _fileGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (file == null) return;
            string fileName = JsonUtil.Str(file, "file_name");
            string externalUrl = JsonUtil.Str(file, "external_url");
            if (!string.IsNullOrWhiteSpace(externalUrl))
            {
                try
                {
                    Process.Start(new ProcessStartInfo { FileName = externalUrl, UseShellExecute = true });
                    _status.Text = "已在浏览器打开飞书资源：" + fileName;
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "打开失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
                return;
            }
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
            if (_chatGroupId <= 0)
            {
                MessageBox.Show("请先选择一个已加入的群聊。", "未选择群聊", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            _chatSend.Enabled = false;
            try
            {
                await _state.Api.PostObjectAsync("/team/chat-group/" + _chatGroupId + "/message", new Dictionary<string, object>
                {
                    { "content", text },
                    { "attachments", new List<object>() }
                });
                _chatInput.Text = "";
                Dictionary<string, object> group = SelectedChatGroup();
                if (group != null) await LoadChatMessagesAsync(group);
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

        private async Task RequestLeaveAsync()
        {
            try
            {
                if (_attendancePolicy.Count == 0)
                {
                    Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/settings");
                    _attendancePolicy = JsonUtil.Dict(result, "settings");
                }
                List<Dictionary<string, object>> slots = JsonUtil.Rows(_attendancePolicy, "slots");
                bool allowMakeup = JsonUtil.Bool(_attendancePolicy, "allow_makeup");
                using (LeaveRequestDialog dialog = new LeaveRequestDialog(slots, allowMakeup))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/team/" + _teamId + "/attendance/leaves",
                        new Dictionary<string, object>
                        {
                            { "start_date", dialog.StartDate },
                            { "end_date", dialog.EndDate },
                            { "slot_id", string.IsNullOrWhiteSpace(dialog.SlotId) ? null : dialog.SlotId },
                            { "leave_type", dialog.LeaveType },
                            { "reason", dialog.Reason },
                            { "makeup_at", dialog.MakeupAt }
                        });
                    MessageBox.Show(JsonUtil.Str(result, "message"), "请假已提交", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadAttendanceAsync();
                }
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "提交请假失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private void OpenMyAttendance()
        {
            if (_teamId <= 0) return;
            using (MyAttendanceDialog dialog = new MyAttendanceDialog(_state, _teamId))
                dialog.ShowDialog(FindForm());
            ReloadAttendanceQuietly();
        }

        private void OpenAttendanceCenter()
        {
            if (_teamId <= 0 || !_canManageAttendance) return;
            using (AttendanceManagerDialog dialog = new AttendanceManagerDialog(_state, _teamId, _members, _roles))
                dialog.ShowDialog(FindForm());
            ReloadAttendanceQuietly();
        }

        private async void OpenAttendanceSettings()
        {
            if (_teamId <= 0 || !_canManageAttendance) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/team/" + _teamId + "/attendance/settings");
                _attendancePolicy = JsonUtil.Dict(result, "settings");
                using (AttendanceSettingsDialog dialog = new AttendanceSettingsDialog(
                    _state, _teamId, _attendancePolicy, _members, _roles))
                {
                    if (dialog.ShowDialog(FindForm()) == DialogResult.OK)
                        ReloadAttendanceQuietly();
                }
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "考勤设置加载失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async void ReloadAttendanceQuietly()
        {
            try { await LoadAttendanceAsync(); }
            catch { }
        }

        private Dictionary<string, object> SelectedMember()
        {
            if (_memberGrid.SelectedRows.Count == 0) return null;
            return _memberGrid.SelectedRows[0].Tag as Dictionary<string, object>;
        }

        private Dictionary<string, object> SelectedRole()
        {
            if (_roleGrid.SelectedRows.Count == 0) return null;
            return _roleGrid.SelectedRows[0].Tag as Dictionary<string, object>;
        }

        private string OwnerName()
        {
            Dictionary<string, object> owner = _members.FirstOrDefault(m => JsonUtil.Bool(m, "is_owner"));
            if (owner == null) return "未知";
            return FirstNonEmpty(JsonUtil.Str(owner, "nickname"), JsonUtil.Str(owner, "real_name"), JsonUtil.Str(owner, "username"));
        }

        private static string PermissionLabel(string key)
        {
            if (key == "task") return "任务管理";
            if (key == "progress") return "进度汇报";
            if (key == "message") return "发送消息";
            if (key == "file_upload") return "上传资料";
            if (key == "file_delete") return "删除资料";
            if (key == "device") return "设备管理";
            if (key == "device_approve") return "预约审批";
            if (key == "attendance") return "考勤管理";
            if (key == "member") return "成员管理";
            if (key == "role") return "角色管理";
            if (key == "team") return "小组设置";
            return key;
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

        private string AttendanceLeaveText(string status)
        {
            if (status == "approved") return "已批准";
            if (status == "rejected") return "已驳回";
            return "待审批";
        }

        private string DeviceBookingStatusText(string status)
        {
            if (status == "approved") return "已批准";
            if (status == "rejected") return "已驳回/取消";
            return "待审批";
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
