using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class PurchasePage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly DataGridView _eventGrid;
        private readonly DataGridView _requestGrid;
        private readonly RichTextBox _detail;
        private readonly Label _detailTitle;
        private readonly Label _detailMeta;
        private readonly ModernButton _newEvent;
        private readonly ModernButton _newRequest;
        private readonly ModernButton _approve;
        private readonly ModernButton _reject;
        private readonly Label _status;
        private List<Dictionary<string, object>> _events = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _requests = new List<Dictionary<string, object>>();
        private Dictionary<string, object> _selectedDetail;

        public PurchasePage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3, BackColor = Theme.Background };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10) };
            Label hint = new Label { Text = "采购闭环：建立档案 → 提交物料明细 → 负责人/老师审批 → 采购收货与发票。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(16, 17) };
            _newEvent = ActionButton("＋ 档案", 76);
            _newEvent.Click += async (s, e) => await CreateEventAsync();
            _newRequest = ActionButton("＋ 采购申请", 100);
            _newRequest.Click += async (s, e) => await CreateRequestAsync();
            _approve = ActionButton("通过", 66);
            _approve.Click += async (s, e) => await ReviewAsync(true);
            _reject = ActionButton("驳回", 66);
            _reject.Click += async (s, e) => await ReviewAsync(false);
            _approve.Enabled = _reject.Enabled = false;
            toolbar.Controls.AddRange(new Control[] { hint, _newEvent, _newRequest, _approve, _reject });
            toolbar.Resize += (s, e) => {
                int right = toolbar.ClientSize.Width - 16;
                _reject.Left = right - _reject.Width;
                _approve.Left = _reject.Left - 8 - _approve.Width;
                _newRequest.Left = _approve.Left - 8 - _newRequest.Width;
                _newEvent.Left = _newRequest.Left - 8 - _newEvent.Width;
            };

            SplitContainer split = new SplitContainer { Dock = DockStyle.Fill, Orientation = Orientation.Vertical, SplitterWidth = 8, FixedPanel = FixedPanel.Panel1, BackColor = Theme.Background };
            RoundedPanel eventCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12) };
            Label eventLabel = new Label { Text = "采购档案", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _eventGrid = Grid();
            _eventGrid.Location = new Point(12, 42);
            _eventGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _eventGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "档案", FillWeight = 55 });
            _eventGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "kind", HeaderText = "类型", FillWeight = 20 });
            _eventGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "role", HeaderText = "我的身份", FillWeight = 25 });
            _eventGrid.SelectionChanged += (s, e) => FilterRequests();
            eventCard.Resize += (s, e) => _eventGrid.Size = new Size(eventCard.ClientSize.Width - 24, eventCard.ClientSize.Height - 52);
            eventCard.Controls.Add(_eventGrid);
            eventCard.Controls.Add(eventLabel);
            split.Panel1.Controls.Add(eventCard);

            TableLayoutPanel detail = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2, BackColor = Theme.Background };
            detail.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            detail.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            RoundedPanel requestCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12), Margin = new Padding(0, 0, 0, 8) };
            Label requestLabel = new Label { Text = "采购申请", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _requestGrid = Grid();
            _requestGrid.Location = new Point(12, 42);
            _requestGrid.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            _requestGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "event", HeaderText = "档案", FillWeight = 26 });
            _requestGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "applicant", HeaderText = "申请人", FillWeight = 18 });
            _requestGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "amount", HeaderText = "金额", FillWeight = 14 });
            _requestGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 14 });
            _requestGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "提交时间", FillWeight = 28 });
            _requestGrid.SelectionChanged += async (s, e) => await LoadDetailAsync();
            requestCard.Resize += (s, e) => _requestGrid.Size = new Size(requestCard.ClientSize.Width - 24, requestCard.ClientSize.Height - 52);
            requestCard.Controls.Add(_requestGrid);
            requestCard.Controls.Add(requestLabel);

            RoundedPanel detailCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(14), Margin = new Padding(0) };
            _detailTitle = new Label { Text = "选择采购申请", Font = Theme.Font(10F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 12) };
            _detailMeta = new Label { Text = "明细、审批轨迹和发票信息会显示在这里。", Font = Theme.Font(8.3F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(14, 34) };
            _detail = new RichTextBox { BorderStyle = BorderStyle.None, ReadOnly = true, BackColor = Theme.Surface, ForeColor = Theme.Text, Font = Theme.Font(8.8F), Location = new Point(14, 62), Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right };
            detailCard.Resize += (s, e) => _detail.Size = new Size(detailCard.ClientSize.Width - 28, detailCard.ClientSize.Height - 76);
            detailCard.Controls.Add(_detail);
            detailCard.Controls.Add(_detailMeta);
            detailCard.Controls.Add(_detailTitle);
            detail.Controls.Add(requestCard, 0, 0);
            detail.Controls.Add(detailCard, 0, 1);
            split.Panel2.Controls.Add(detail);
            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);
            _status = new Label { Text = "正在加载采购模块…", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);

            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 760)
                {
                    split.SplitterDistance = Math.Max(230, (int)(split.Width * 0.21));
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
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(600, 11),
                Font = Theme.Font(8.2F, FontStyle.Bold)
            };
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
                _status.Text = "采购申报需要登录和实名认证。";
                _newEvent.Enabled = _newRequest.Enabled = false;
                return;
            }
            _status.Text = "正在加载采购数据…";
            try
            {
                Dictionary<string, object> e = await _state.Api.GetObjectAsync("/purchase/events");
                Dictionary<string, object> r = await _state.Api.GetObjectAsync("/purchase/requests");
                _events = JsonUtil.Rows(e, "events");
                _requests = JsonUtil.Rows(r, "requests");
                _eventGrid.Rows.Clear();
                foreach (Dictionary<string, object> ev in _events)
                {
                    string role = JsonUtil.Str(ev, "myRole") == "teacher" ? "老师" : JsonUtil.Str(ev, "myRole") == "leader" ? "负责人" : (JsonUtil.Bool(ev, "canManage") ? "管理者" : "申请人");
                    int idx = _eventGrid.Rows.Add(JsonUtil.Str(ev, "name"), JsonUtil.Str(ev, "kind"), role);
                    _eventGrid.Rows[idx].Tag = ev;
                }
                FilterRequests();
                _status.Text = "档案 " + _events.Count + " 个 · 申请 " + _requests.Count + " 条";
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private void FilterRequests()
        {
            int eventId = 0;
            if (_eventGrid.SelectedRows.Count > 0)
            {
                Dictionary<string, object> ev = _eventGrid.SelectedRows[0].Tag as Dictionary<string, object>;
                if (ev != null) eventId = JsonUtil.Int(ev, "id");
            }
            _requestGrid.Rows.Clear();
            foreach (Dictionary<string, object> request in _requests)
            {
                if (eventId > 0 && JsonUtil.Int(request, "event_id") != eventId) continue;
                int idx = _requestGrid.Rows.Add(
                    JsonUtil.Str(request, "event_name"),
                    JsonUtil.Str(request, "applicant_name"),
                    "¥" + JsonUtil.Str(request, "amount"),
                    StatusText(JsonUtil.Str(request, "status")),
                    JsonUtil.Str(request, "submit_time")
                );
                _requestGrid.Rows[idx].Tag = request;
            }
            if (_requestGrid.Rows.Count > 0)
            {
                _requestGrid.Rows[0].Selected = true;
                _requestGrid.CurrentCell = _requestGrid.Rows[0].Cells[0];
            }
            else
            {
                _selectedDetail = null;
                _detailTitle.Text = "没有采购申请";
                _detailMeta.Text = "可新建申请，或切换左侧档案。";
                _detail.Clear();
                _approve.Enabled = _reject.Enabled = false;
            }
        }

        private string StatusText(string status)
        {
            switch (status)
            {
                case "pending": return "待审批";
                case "approved": return "待传发票";
                case "invoiced": return "已归档";
                case "rejected": return "已驳回";
                default: return status;
            }
        }

        private async Task LoadDetailAsync()
        {
            if (_requestGrid.SelectedRows.Count == 0) return;
            Dictionary<string, object> request = _requestGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (request == null) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/purchase/requests/" + JsonUtil.Int(request, "id"));
                Dictionary<string, object> detail = JsonUtil.Dict(result, "detail");
                _selectedDetail = detail;
                Dictionary<string, object> perm = JsonUtil.Dict(detail, "perm");
                bool canApprove = JsonUtil.Bool(perm, "canApprove");
                _approve.Enabled = _reject.Enabled = canApprove;
                RenderDetail(detail);
            }
            catch (Exception ex)
            {
                _status.Text = "查看详情失败：" + ex.Message;
            }
        }

        private void RenderDetail(Dictionary<string, object> detail)
        {
            _detailTitle.Text = JsonUtil.Str(detail, "event_name") + " · 采购申请 #" + JsonUtil.Int(detail, "id");
            _detailMeta.Text = "申请人 " + JsonUtil.Str(detail, "applicant_name") + "  ·  ¥" + JsonUtil.Str(detail, "amount") + "  ·  " + StatusText(JsonUtil.Str(detail, "status"));
            _detail.Clear();
            Append("物料明细\n", Theme.Font(9.2F, FontStyle.Bold), Theme.Text);
            foreach (Dictionary<string, object> item in JsonUtil.Rows(detail, "items"))
            {
                Append("· " + JsonUtil.Str(item, "name") + " / " + JsonUtil.Str(item, "spec") + " / ×" + JsonUtil.Str(item, "qty") + " / ¥" + JsonUtil.Str(item, "unit_price") + "\n", Theme.Font(8.7F), Theme.Text);
            }
            Append("\n备注\n" + (string.IsNullOrWhiteSpace(JsonUtil.Str(detail, "remark")) ? "无" : JsonUtil.Str(detail, "remark")) + "\n", Theme.Font(8.7F), Theme.Muted);
            if (!string.IsNullOrWhiteSpace(JsonUtil.Str(detail, "reject_reason")))
                Append("\n驳回原因\n" + JsonUtil.Str(detail, "reject_reason") + "\n", Theme.Font(8.7F), Theme.Danger);
            List<Dictionary<string, object>> logs = JsonUtil.Rows(detail, "logs");
            if (logs.Count > 0)
            {
                Append("\n审批轨迹\n", Theme.Font(9.2F, FontStyle.Bold), Theme.Text);
                foreach (Dictionary<string, object> log in logs)
                    Append("· " + JsonUtil.Str(log, "create_time") + "  " + JsonUtil.Str(log, "approver_name") + "  " + JsonUtil.Str(log, "result") + "  " + JsonUtil.Str(log, "comment") + "\n", Theme.Font(8.5F), Theme.Muted);
            }
            Append("\n发票数量  " + JsonUtil.Int(detail, "invoice_count") + "\n", Theme.Font(8.5F), Theme.PrimaryDark);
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

        private async Task CreateEventAsync()
        {
            using (CreatePurchaseEventDialog dialog = new CreatePurchaseEventDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/purchase/events", new Dictionary<string, object>
                    {
                        { "name", dialog.EventName },
                        { "kind", dialog.EventKind },
                        { "description", dialog.EventDescription }
                    });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "建档失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task CreateRequestAsync()
        {
            using (CreatePurchaseRequestDialog dialog = new CreatePurchaseRequestDialog(_events))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/purchase/requests", new Dictionary<string, object>
                    {
                        { "event_id", dialog.EventId },
                        { "remark", dialog.Remark },
                        { "items", dialog.Items }
                    });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "提交失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task ReviewAsync(bool approve)
        {
            if (_selectedDetail == null) return;
            string text = "";
            using (TextPromptDialog dialog = new TextPromptDialog(approve ? "通过采购申请" : "驳回采购申请", approve ? "审批意见（选填）" : "驳回原因（必填）", approve ? "同意采购" : "请说明驳回原因"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                text = dialog.Value;
            }
            try
            {
                int id = JsonUtil.Int(_selectedDetail, "id");
                string path = "/purchase/requests/" + id + (approve ? "/approve" : "/reject");
                Dictionary<string, object> body = approve
                    ? new Dictionary<string, object> { { "comment", text } }
                    : new Dictionary<string, object> { { "reason", text } };
                await _state.Api.PostObjectAsync(path, body);
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "审批失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }
    }
}
