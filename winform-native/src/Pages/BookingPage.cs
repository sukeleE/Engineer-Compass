using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class BookingPage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly DataGridView _projectGrid;
        private readonly DataGridView _resourceGrid;
        private readonly DataGridView _bookingGrid;
        private readonly Label _resourceTitle;
        private readonly Label _bookingTitle;
        private readonly ModernButton _newButton;
        private readonly ModernButton _newProject;
        private readonly ModernButton _newResource;
        private readonly ModernButton _approveButton;
        private readonly ModernButton _rejectButton;
        private readonly ModernButton _editProject;
        private readonly ModernButton _deleteProject;
        private readonly ModernButton _editResource;
        private readonly ModernButton _deleteResource;
        private readonly ModernButton _archiveResource;
        private readonly ModernButton _consumeResource;
        private readonly ModernButton _temporaryBorrow;
        private readonly ModernButton _importResources;
        private readonly ModernButton _completeBooking;
        private readonly ModernButton _cancelBooking;
        private readonly ModernButton _timelineButton;
        private readonly ModernButton _borrowRecordsButton;
        private readonly Label _status;
        private Dictionary<string, object> _currentProject;
        private List<Dictionary<string, object>> _resources = new List<Dictionary<string, object>>();

        public BookingPage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3, BackColor = Theme.Background };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 92));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10) };
            Label hint = new Label { Text = "资源预约：选择项目 → 查看资源与预约台账 → 新建预约或处理审批。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(16, 9) };
            _newButton = ActionButton("＋ 新建预约", 0, 100);
            _newButton.Click += async (s, e) => await CreateBookingAsync();
            _newProject = ActionButton("＋ 预约项目", 0, 100);
            _newProject.Click += async (s, e) => await CreateProjectAsync();
            _newResource = ActionButton("＋ 资源", 0, 82);
            _newResource.Click += async (s, e) => await CreateResourceAsync();
            _approveButton = ActionButton("通过", 0, 70);
            _approveButton.Click += async (s, e) => await ReviewAsync(true);
            _rejectButton = ActionButton("驳回", 0, 70);
            _rejectButton.Click += async (s, e) => await ReviewAsync(false);
            _timelineButton = ActionButton("周时间轴", 0, 82);
            _timelineButton.Click += async (s, e) => await ShowTimelineAsync();
            _borrowRecordsButton = ActionButton("借用记录", 0, 82);
            _borrowRecordsButton.Click += (s, e) => ShowBorrowRecords();
            _newButton.Enabled = _newProject.Enabled = _newResource.Enabled = _approveButton.Enabled = _rejectButton.Enabled = false;
            _timelineButton.Enabled = false;
            _borrowRecordsButton.Enabled = false;
            toolbar.Controls.AddRange(new Control[] { hint, _newButton, _newProject, _newResource, _timelineButton, _borrowRecordsButton, _approveButton, _rejectButton });
            toolbar.Resize += (s, e) => {
                int right = toolbar.ClientSize.Width - 16;
                _newButton.Top = _newProject.Top = _newResource.Top = _timelineButton.Top = _borrowRecordsButton.Top = _approveButton.Top = _rejectButton.Top = 43;
                _rejectButton.Left = right - _rejectButton.Width;
                _approveButton.Left = _rejectButton.Left - 8 - _approveButton.Width;
                _borrowRecordsButton.Left = _approveButton.Left - 8 - _borrowRecordsButton.Width;
                _timelineButton.Left = _borrowRecordsButton.Left - 8 - _timelineButton.Width;
                _newButton.Left = _timelineButton.Left - 8 - _newButton.Width;
                _newResource.Left = _newButton.Left - 8 - _newResource.Width;
                _newProject.Left = _newResource.Left - 8 - _newProject.Width;
            };

            SplitContainer split = new SplitContainer { Dock = DockStyle.Fill, Orientation = Orientation.Vertical, SplitterWidth = 8, FixedPanel = FixedPanel.Panel1, BackColor = Theme.Background };
            RoundedPanel projectCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12) };
            _projectGrid = Grid();
            _projectGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "预约项目", FillWeight = 56 });
            _projectGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "pending", HeaderText = "待审", FillWeight = 16 });
            _projectGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "resources", HeaderText = "资源", FillWeight = 16 });
            _projectGrid.SelectionChanged += async (s, e) => await LoadProjectAsync();
            Panel projectBar = BottomBar();
            _editProject = BarButton("编辑项目", 82);
            _editProject.Click += async (s, e) => await EditProjectAsync();
            _deleteProject = BarButton("删除项目", 82);
            _deleteProject.ForeColor = Theme.Danger;
            _deleteProject.Click += async (s, e) => await DeleteProjectAsync();
            projectBar.Controls.Add(_editProject);
            projectBar.Controls.Add(_deleteProject);
            projectCard.Controls.Add(projectBar);
            projectCard.Controls.Add(_projectGrid);
            split.Panel1.Controls.Add(projectCard);

            TableLayoutPanel detail = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2, BackColor = Theme.Background };
            detail.RowStyles.Add(new RowStyle(SizeType.Percent, 42));
            detail.RowStyles.Add(new RowStyle(SizeType.Percent, 58));
            RoundedPanel resCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12), Margin = new Padding(0, 0, 0, 8) };
            _resourceTitle = new Label { Text = "资源台账", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _resourceGrid = Grid();
            _resourceGrid.Location = new Point(12, 42);
            _resourceGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _resourceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "资源", FillWeight = 50 });
            _resourceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "kind", HeaderText = "类型", FillWeight = 20 });
            _resourceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "stock", HeaderText = "容量 / 库存", FillWeight = 20 });
            _resourceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "mode", HeaderText = "审批方式", FillWeight = 20 });
            _resourceGrid.SelectionChanged += (s, e) => UpdateResourceButtons();
            resCard.Resize += (s, e) => _resourceGrid.Size = new Size(resCard.ClientSize.Width - 24, Math.Max(80, resCard.ClientSize.Height - 104));
            Panel resourceBar = BottomBar();
            _editResource = BarButton("编辑", 58);
            _editResource.Click += async (s, e) => await EditResourceAsync();
            _deleteResource = BarButton("删除", 58);
            _deleteResource.ForeColor = Theme.Danger;
            _deleteResource.Click += async (s, e) => await DeleteResourceAsync();
            _archiveResource = BarButton("归档/恢复", 80);
            _archiveResource.Click += async (s, e) => await ArchiveResourceAsync();
            _consumeResource = BarButton("耗材核销", 82);
            _consumeResource.Click += async (s, e) => await ConsumeResourceAsync();
            _temporaryBorrow = BarButton("临时借用", 82);
            _temporaryBorrow.Click += async (s, e) => await TemporaryBorrowAsync();
            _importResources = BarButton("批量导入", 78);
            _importResources.Click += async (s, e) => await ImportResourcesAsync();
            resourceBar.Controls.Add(_editResource);
            resourceBar.Controls.Add(_deleteResource);
            resourceBar.Controls.Add(_archiveResource);
            resourceBar.Controls.Add(_consumeResource);
            resourceBar.Controls.Add(_temporaryBorrow);
            resourceBar.Controls.Add(_importResources);
            _importResources.Enabled = false;
            resCard.Controls.Add(resourceBar);
            resCard.Controls.Add(_resourceGrid);
            resCard.Controls.Add(_resourceTitle);

            RoundedPanel bookingCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12), Margin = new Padding(0) };
            _bookingTitle = new Label { Text = "预约台账", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _bookingGrid = Grid();
            _bookingGrid.Location = new Point(12, 42);
            _bookingGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _bookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "resource", HeaderText = "资源", FillWeight = 24 });
            _bookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "时段", FillWeight = 34 });
            _bookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "booker", HeaderText = "申请人", FillWeight = 18 });
            _bookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            _bookingGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "purpose", HeaderText = "用途", FillWeight = 30 });
            _bookingGrid.SelectionChanged += (s, e) => UpdateApprovalButtons();
            bookingCard.Resize += (s, e) => _bookingGrid.Size = new Size(bookingCard.ClientSize.Width - 24, Math.Max(80, bookingCard.ClientSize.Height - 104));
            Panel bookingBar = BottomBar();
            _completeBooking = BarButton("完成归还", 82);
            _completeBooking.Click += async (s, e) => await CompleteBookingAsync();
            _cancelBooking = BarButton("取消预约", 82);
            _cancelBooking.ForeColor = Theme.Danger;
            _cancelBooking.Click += async (s, e) => await CancelBookingAsync();
            bookingBar.Controls.Add(_completeBooking);
            bookingBar.Controls.Add(_cancelBooking);
            bookingCard.Controls.Add(bookingBar);
            bookingCard.Controls.Add(_bookingGrid);
            bookingCard.Controls.Add(_bookingTitle);
            detail.Controls.Add(resCard, 0, 0);
            detail.Controls.Add(bookingCard, 0, 1);
            split.Panel2.Controls.Add(detail);
            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);
            _status = new Label { Text = "正在加载资源预约…", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);

            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 750)
                {
                    split.SplitterDistance = Math.Max(300, (int)(split.Width * 0.27));
                    splitReady = true;
                }
            };
        }

        private ModernButton ActionButton(string text, int x, int width)
        {
            ModernButton b = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                Location = new Point(x, 11),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Font = Theme.Font(8.3F, FontStyle.Bold)
            };
            b.Tag = b.BackColor;
            return b;
        }

        private Panel BottomBar()
        {
            return new FlowLayoutPanel
            {
                Dock = DockStyle.Bottom,
                Height = 48,
                Padding = new Padding(10, 9, 10, 7),
                FlowDirection = FlowDirection.LeftToRight,
                WrapContents = false,
                BackColor = Theme.Surface
            };
        }

        private ModernButton BarButton(string text, int width)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                Margin = new Padding(0, 0, 7, 0),
                Font = Theme.Font(8.3F, FontStyle.Bold),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            button.Tag = button.BackColor;
            return button;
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
                Font = Theme.Font(8.7F),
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
                _status.Text = "资源预约需要登录和实名认证。";
                _newButton.Enabled = _newProject.Enabled = _newResource.Enabled = false;
                return;
            }
            _newProject.Enabled = true;
            _borrowRecordsButton.Enabled = true;
            _status.Text = "正在加载预约项目…";
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/booking/projects?scope=all");
                List<Dictionary<string, object>> projects = JsonUtil.Rows(result, "projects");
                _projectGrid.Rows.Clear();
                foreach (Dictionary<string, object> project in projects)
                {
                    int index = _projectGrid.Rows.Add(
                        JsonUtil.Str(project, "name"),
                        JsonUtil.Int(project, "pending_count"),
                        JsonUtil.Int(project, "resource_count")
                    );
                    _projectGrid.Rows[index].Tag = project;
                }
                _status.Text = "共 " + projects.Count + " 个预约项目";
                if (_projectGrid.Rows.Count > 0)
                {
                    _projectGrid.Rows[0].Selected = true;
                    _projectGrid.CurrentCell = _projectGrid.Rows[0].Cells[0];
                    await LoadProjectAsync();
                }
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private async Task LoadProjectAsync()
        {
            if (_projectGrid.SelectedRows.Count == 0) return;
            _currentProject = _projectGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (_currentProject == null) return;
            _timelineButton.Enabled = true;
            int id = JsonUtil.Int(_currentProject, "id");
            _resourceTitle.Text = JsonUtil.Str(_currentProject, "name") + " · 资源台账";
            _bookingTitle.Text = JsonUtil.Str(_currentProject, "name") + " · 预约台账";
            _status.Text = "正在加载资源和预约…";
            try
            {
                Dictionary<string, object> resourceResult = await _state.Api.GetObjectAsync("/booking/projects/" + id + "/resources");
                _resources = JsonUtil.Rows(resourceResult, "resources");
                _resourceGrid.Rows.Clear();
                foreach (Dictionary<string, object> resource in _resources)
                {
                    string stock = JsonUtil.Bool(resource, "is_space")
                        ? "容量 " + JsonUtil.Int(resource, "capacity") + " 人"
                        : "库存 " + JsonUtil.Int(resource, "quantity") + " " + JsonUtil.Str(resource, "unit");
                    int resourceIndex = _resourceGrid.Rows.Add(
                        JsonUtil.Str(resource, "name"),
                        JsonUtil.Str(resource, "kind_label"),
                        stock,
                        JsonUtil.Str(resource, "approve_mode") == "first_come" ? "先到先得" : "需审批"
                    );
                    _resourceGrid.Rows[resourceIndex].Tag = resource;
                    int available = JsonUtil.Int(resource, "available_qty", JsonUtil.Int(resource, "quantity"));
                    if (JsonUtil.Str(resource, "status") == "archived")
                        _resourceGrid.Rows[resourceIndex].DefaultCellStyle.ForeColor = Theme.Muted;
                    else if (!JsonUtil.Bool(resource, "is_space") && available <= 0)
                        _resourceGrid.Rows[resourceIndex].DefaultCellStyle.ForeColor = Theme.Danger;
                }
                Dictionary<string, object> bookingResult = await _state.Api.GetObjectAsync("/booking/projects/" + id + "/bookings");
                List<Dictionary<string, object>> bookings = JsonUtil.Rows(bookingResult, "bookings");
                _bookingGrid.Rows.Clear();
                foreach (Dictionary<string, object> booking in bookings)
                {
                    string status = JsonUtil.Str(booking, "status");
                    if (status == "pending") status = "待审批";
                    else if (status == "confirmed") status = "已确认";
                    else if (status == "rejected") status = "已驳回";
                    else if (status == "canceled") status = "已取消";
                    int index = _bookingGrid.Rows.Add(
                        JsonUtil.Str(booking, "resource_name"),
                        JsonUtil.Str(booking, "start_time") + " ~ " + JsonUtil.Str(booking, "end_time"),
                        JsonUtil.Str(booking, "booker_name"),
                        status,
                        JsonUtil.Str(booking, "purpose")
                    );
                    _bookingGrid.Rows[index].Tag = booking;
                }
                _newButton.Enabled = _resources.Count > 0;
                _newResource.Enabled = JsonUtil.Bool(_currentProject, "canManage");
                bool canManageProject = JsonUtil.Bool(_currentProject, "canManage");
                _importResources.Enabled = canManageProject;
                _editProject.Enabled = canManageProject;
                _deleteProject.Enabled = canManageProject;
                _status.Text = "资源 " + _resources.Count + " 项 · 预约 " + bookings.Count + " 条";
                UpdateResourceButtons();
                UpdateApprovalButtons();
            }
            catch (Exception ex)
            {
                _status.Text = "项目加载失败：" + ex.Message;
            }
        }

        private async Task CreateProjectAsync()
        {
            using (CreateBookingProjectDialog dialog = new CreateBookingProjectDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/booking/projects", new Dictionary<string, object>
                    {
                        { "name", dialog.ProjectName },
                        { "description", dialog.Description },
                        { "default_approve_mode", dialog.ApprovalMode }
                    });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "创建项目失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task EditProjectAsync()
        {
            if (_currentProject == null) return;
            using (EditBookingProjectDialog dialog = new EditBookingProjectDialog(_currentProject))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PutObjectAsync("/booking/projects/" + JsonUtil.Int(_currentProject, "id"), new Dictionary<string, object>
                    {
                        { "name", dialog.ProjectName },
                        { "description", dialog.Description },
                        { "default_approve_mode", dialog.ApprovalMode },
                        { "status", dialog.Status }
                    });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "保存项目失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DeleteProjectAsync()
        {
            if (_currentProject == null) return;
            string name = JsonUtil.Str(_currentProject, "name");
            if (MessageBox.Show("确定删除预约项目「" + name + "」？\r\n\r\n项目下所有资源、组队、预约和日志都会删除，且不可恢复。",
                "删除预约项目", MessageBoxButtons.YesNo, MessageBoxIcon.Error) != DialogResult.Yes) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.DeleteObjectAsync("/booking/projects/" + JsonUtil.Int(_currentProject, "id"));
                MessageBox.Show(JsonUtil.Str(result, "message"), "项目已删除", MessageBoxButtons.OK, MessageBoxIcon.Information);
                _currentProject = null;
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除项目失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task CreateResourceAsync()
        {
            if (_currentProject == null) return;
            using (CreateResourceDialog dialog = new CreateResourceDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> body = new Dictionary<string, object>
                    {
                        { "kind", dialog.Kind },
                        { "name", dialog.NameText },
                        { "spec", dialog.Spec },
                        { "location", dialog.LocationText },
                        { "approve_mode", dialog.ApprovalMode }
                    };
                    if (dialog.Kind == "space")
                    {
                        body["capacity"] = dialog.Capacity;
                    }
                    else
                    {
                        body["quantity"] = dialog.Quantity;
                        body["unit"] = dialog.Unit;
                        body["usage_kind"] = dialog.UsageKind;
                    }
                    await _state.Api.PostObjectAsync("/booking/projects/" + JsonUtil.Int(_currentProject, "id") + "/resources", body);
                    await LoadProjectAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "新增资源失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task EditResourceAsync()
        {
            Dictionary<string, object> resource = SelectedResource();
            if (resource == null || _currentProject == null) return;
            using (EditBookingResourceDialog dialog = new EditBookingResourceDialog(resource))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> body = new Dictionary<string, object>
                    {
                        { "name", dialog.NameText },
                        { "spec", dialog.Spec },
                        { "location", dialog.LocationText },
                        { "approve_mode", dialog.ApprovalMode }
                    };
                    if (JsonUtil.Bool(resource, "is_space"))
                    {
                        body["capacity"] = dialog.Stock;
                    }
                    else
                    {
                        body["quantity"] = dialog.Stock;
                        body["unit"] = dialog.Unit;
                        body["damaged_qty"] = dialog.Damaged;
                        body["usage_kind"] = dialog.UsageKind;
                        body["allow_temporary"] = dialog.AllowTemporary;
                    }
                    await _state.Api.PutObjectAsync("/booking/resources/" + JsonUtil.Int(resource, "id"), body);
                    await LoadProjectAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "保存资源失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DeleteResourceAsync()
        {
            Dictionary<string, object> resource = SelectedResource();
            if (resource == null) return;
            if (MessageBox.Show("确定删除资源「" + JsonUtil.Str(resource, "name") + "」？已有预约或使用记录的资源只能归档。",
                "删除资源", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/booking/resources/" + JsonUtil.Int(resource, "id"));
                await LoadProjectAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task ArchiveResourceAsync()
        {
            Dictionary<string, object> resource = SelectedResource();
            if (resource == null) return;
            bool archived = JsonUtil.Str(resource, "status") == "archived";
            try
            {
                string path = "/booking/resources/" + JsonUtil.Int(resource, "id") + (archived ? "/restore" : "/archive");
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(path, new Dictionary<string, object>());
                MessageBox.Show(JsonUtil.Str(result, "message"), "资源状态已更新", MessageBoxButtons.OK, MessageBoxIcon.Information);
                await LoadProjectAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "操作失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task ConsumeResourceAsync()
        {
            Dictionary<string, object> resource = SelectedResource();
            if (resource == null) return;
            using (TextPromptDialog dialog = new TextPromptDialog("耗材核销", "使用数量", "输入本次使用数量"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                int qty;
                if (!int.TryParse(dialog.Value, out qty) || qty <= 0)
                {
                    MessageBox.Show("请输入正确的使用数量。", "数量错误", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/booking/resources/" + JsonUtil.Int(resource, "id") + "/consume",
                        new Dictionary<string, object> { { "qty", qty } });
                    MessageBox.Show(JsonUtil.Str(result, "message"), "核销成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadProjectAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "核销失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task TemporaryBorrowAsync()
        {
            Dictionary<string, object> resource = SelectedResource();
            if (resource == null || _currentProject == null) return;
            using (TemporaryBorrowDialog dialog = new TemporaryBorrowDialog(resource))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/booking/projects/" + JsonUtil.Int(_currentProject, "id") + "/temporary-borrow",
                        new Dictionary<string, object>
                        {
                            { "resource_id", JsonUtil.Int(resource, "id") },
                            { "qty", dialog.Quantity },
                            { "purpose", dialog.Purpose }
                        });
                    MessageBox.Show(JsonUtil.Str(result, "message"), "临时借用成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadProjectAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "临时借用失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task ImportResourcesAsync()
        {
            if (_currentProject == null) return;
            using (BookingImportDialog dialog = new BookingImportDialog(_state, JsonUtil.Int(_currentProject, "id")))
            {
                if (dialog.ShowDialog(FindForm()) == DialogResult.OK)
                    await LoadProjectAsync();
            }
        }

        private void UpdateApprovalButtons()
        {
            Dictionary<string, object> booking = null;
            if (_bookingGrid.SelectedRows.Count > 0) booking = _bookingGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            bool pending = booking != null && JsonUtil.Str(booking, "status") == "pending";
            bool manager = _currentProject != null && JsonUtil.Bool(_currentProject, "canManage");
            _approveButton.Enabled = pending && manager;
            _rejectButton.Enabled = pending && manager;
            bool confirmed = booking != null && JsonUtil.Str(booking, "status") == "confirmed";
            bool mine = booking != null && (JsonUtil.Bool(booking, "mine")
                || JsonUtil.Int(booking, "booker_id") == JsonUtil.Int(_state.User, "id"));
            _completeBooking.Enabled = confirmed && (mine || manager);
            _cancelBooking.Enabled = booking != null
                && (JsonUtil.Str(booking, "status") == "pending" || confirmed)
                && (mine || manager);
        }

        private void UpdateResourceButtons()
        {
            Dictionary<string, object> resource = SelectedResource();
            bool manager = _currentProject != null && JsonUtil.Bool(_currentProject, "canManage");
            bool active = resource != null && JsonUtil.Str(resource, "status") != "archived";
            bool consumable = resource != null && JsonUtil.Str(resource, "usage_kind") == "consumable"
                && !JsonUtil.Bool(resource, "is_space");
            bool temporary = resource != null && JsonUtil.Bool(resource, "allow_temporary")
                && !JsonUtil.Bool(resource, "is_space") && !consumable;
            _editResource.Enabled = resource != null && manager;
            _deleteResource.Enabled = resource != null && manager;
            _archiveResource.Enabled = resource != null && manager;
            _archiveResource.Text = resource != null && JsonUtil.Str(resource, "status") == "archived" ? "恢复资源" : "归档资源";
            _consumeResource.Enabled = consumable && active;
            _temporaryBorrow.Enabled = (temporary || (resource != null && JsonUtil.Bool(resource, "is_space"))) && active;
        }

        private Dictionary<string, object> SelectedResource()
        {
            if (_resourceGrid.SelectedRows.Count == 0) return null;
            return _resourceGrid.SelectedRows[0].Tag as Dictionary<string, object>;
        }

        private async Task CreateBookingAsync()
        {
            if (_currentProject == null) return;
            using (CreateBookingDialog dialog = new CreateBookingDialog(_resources))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> body = new Dictionary<string, object>
                    {
                        { "resource_id", dialog.ResourceId },
                        { "start_time", dialog.StartTime },
                        { "end_time", dialog.EndTime },
                        { "qty", dialog.Quantity },
                        { "purpose", dialog.Purpose },
                        { "source", "solo" }
                    };
                    string projectPath = "/booking/projects/" + JsonUtil.Int(_currentProject, "id");
                    Dictionary<string, object> conflicts = await _state.Api.PostObjectAsync(projectPath + "/conflicts", body);
                    List<Dictionary<string, object>> rows = JsonUtil.Rows(conflicts, "conflicts");
                    if (rows.Count > 0)
                    {
                        List<string> messages = new List<string>();
                        foreach (Dictionary<string, object> row in rows)
                            messages.Add("· " + JsonUtil.Str(row, "start_time") + " ~ " + JsonUtil.Str(row, "end_time")
                                + "  " + JsonUtil.Str(row, "booker_name") + "  " + JsonUtil.Str(row, "status"));
                        MessageBox.Show("检测到预约冲突：\r\n\r\n" + string.Join("\r\n", messages.ToArray())
                            + "\r\n\r\n请调整时段、数量或资源。", "预约冲突", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                        return;
                    }
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(projectPath + "/bookings", body);
                    MessageBox.Show(JsonUtil.Str(result, "message"), "预约已提交", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadProjectAsync();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(ex.Message, "预约失败", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
            }
        }

        private async Task ReviewAsync(bool approve)
        {
            if (_bookingGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> booking = _bookingGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (booking == null) return;
            string reason = "";
            if (!approve)
            {
                using (TextPromptDialog dialog = new TextPromptDialog("驳回预约", "请填写驳回理由", "例如：该时段已有课程冲突"))
                {
                    if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                    reason = dialog.Value;
                }
            }
            try
            {
                string path = "/booking/bookings/" + JsonUtil.Int(booking, "id") + (approve ? "/approve" : "/reject");
                Dictionary<string, object> body = approve
                    ? new Dictionary<string, object> { { "comment", "" } }
                    : new Dictionary<string, object> { { "reason", reason } };
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(path, body);
                MessageBox.Show(JsonUtil.Str(result, "message"), "审批完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
                await LoadProjectAsync();
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.Message, "审批失败", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }

        private async Task CompleteBookingAsync()
        {
            if (_bookingGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> booking = _bookingGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (booking == null) return;
            using (CompleteBookingDialog dialog = new CompleteBookingDialog(booking))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                        "/booking/bookings/" + JsonUtil.Int(booking, "id") + "/complete",
                        new Dictionary<string, object>
                        {
                            { "return_image", dialog.ReturnImage },
                            { "comment", dialog.Purpose }
                        });
                    MessageBox.Show(JsonUtil.Str(result, "message"), "归还登记成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    await LoadProjectAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "归还登记失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task CancelBookingAsync()
        {
            if (_bookingGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> booking = _bookingGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (booking == null) return;
            if (MessageBox.Show("确定取消这条预约？", "取消预约", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                    "/booking/bookings/" + JsonUtil.Int(booking, "id") + "/cancel",
                    new Dictionary<string, object> { { "comment", "桌面端取消" } });
                MessageBox.Show(JsonUtil.Str(result, "message"), "预约已取消", MessageBoxButtons.OK, MessageBoxIcon.Information);
                await LoadProjectAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "取消失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task ShowTimelineAsync()
        {
            if (_currentProject == null) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(
                    "/booking/projects/" + JsonUtil.Int(_currentProject, "id") + "/timeline?days=7");
                using (BookingTimelineDialog dialog = new BookingTimelineDialog(result))
                    dialog.ShowDialog(FindForm());
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "时间轴加载失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private void ShowBorrowRecords()
        {
            using (BookingBorrowRecordsDialog dialog = new BookingBorrowRecordsDialog(_state))
                dialog.ShowDialog(FindForm());
        }
    }
}
