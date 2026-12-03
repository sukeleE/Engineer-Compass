using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ChatMessageManageDialog : Form
    {
        private readonly AppState _state;
        private readonly int _teamId;
        private readonly int _groupId;
        private readonly DataGridView _grid;
        private readonly ListBox _comments;
        private readonly TextBox _commentInput;
        private readonly Label _status;
        private List<Dictionary<string, object>> _messages = new List<Dictionary<string, object>>();
        private List<Dictionary<string, object>> _commentsRows = new List<Dictionary<string, object>>();

        public ChatMessageManageDialog(AppState state, int teamId, int groupId, string groupName)
        {
            _state = state;
            _teamId = teamId;
            _groupId = groupId;
            Text = "群聊消息管理 · " + (groupName ?? "");
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(900, 690);
            MinimumSize = new Size(760, 580);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 76, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "群聊消息管理",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            Label sub = new Label
            {
                Text = "选择消息查看评论；删除消息会同时删除其评论。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 46)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            _grid = Grid();
            _grid.Dock = DockStyle.Top;
            _grid.Height = 330;
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "时间", FillWeight = 20 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "member", HeaderText = "成员", FillWeight = 14 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "content", HeaderText = "消息", FillWeight = 52 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "comments", HeaderText = "评论", FillWeight = 10 });
            _grid.SelectionChanged += (s, e) => RenderComments();
            _grid.CellDoubleClick += (s, e) => { if (e.RowIndex >= 0) RenderComments(); };

            Panel tools = new Panel { Dock = DockStyle.Top, Height = 54, Padding = new Padding(16, 10, 16, 8) };
            ModernButton refresh = Btn("刷新", 68, false);
            refresh.Click += async (s, e) => await LoadAsync();
            ModernButton delete = Btn("删除消息", 88, false);
            delete.ForeColor = Theme.Danger;
            delete.Click += async (s, e) => await DeleteMessageAsync();
            tools.Controls.Add(refresh);
            tools.Controls.Add(delete);

            Panel commentHost = new Panel { Dock = DockStyle.Fill, Padding = new Padding(22, 6, 22, 12) };
            Label commentTitle = new Label
            {
                Text = "消息评论",
                Font = Theme.Font(10F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(0, 0)
            };
            _comments = new ListBox
            {
                Location = new Point(0, 28),
                Size = new Size(830, 120),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right,
                Font = Theme.Font(8.8F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            ModernButton delComment = Btn("删除选中评论", 104, false);
            delComment.ForeColor = Theme.Danger;
            delComment.Location = new Point(0, 156);
            delComment.Click += async (s, e) => await DeleteCommentAsync();
            _commentInput = new PlaceholderBox
            {
                PlaceholderText = "给选中消息写评论…",
                Location = new Point(0, 198),
                Size = new Size(700, 34),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right,
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            ModernButton send = Btn("发表评论", 96, true);
            send.Location = new Point(0, 198);
            send.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            send.Click += async (s, e) => await AddCommentAsync();
            commentHost.Controls.Add(commentTitle);
            commentHost.Controls.Add(_comments);
            commentHost.Controls.Add(delComment);
            commentHost.Controls.Add(_commentInput);
            commentHost.Controls.Add(send);
            commentHost.Resize += (s, e) =>
            {
                _comments.Width = commentHost.ClientSize.Width;
                send.Left = commentHost.ClientSize.Width - send.Width;
                _commentInput.Width = Math.Max(180, send.Left - 8);
            };

            _status = new Label
            {
                Dock = DockStyle.Bottom,
                Height = 28,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Padding = new Padding(24, 0, 0, 0),
                Text = "正在加载消息…"
            };
            Controls.Add(commentHost);
            Controls.Add(_status);
            Controls.Add(tools);
            Controls.Add(_grid);
            Controls.Add(header);
            Shown += async (s, e) => await LoadAsync();
        }

        private async Task LoadAsync()
        {
            try
            {
                _messages = await _state.Api.GetRowsAsync("/team/chat-group/" + _groupId + "/messages?limit=50");
                _grid.Rows.Clear();
                foreach (Dictionary<string, object> message in _messages)
                {
                    int comments = JsonUtil.Rows(message, "comments").Count;
                    int idx = _grid.Rows.Add(
                        JsonUtil.Str(message, "create_time"),
                        FirstNonEmpty(JsonUtil.Str(message, "nickname"), "成员"),
                        JsonUtil.Str(message, "content"),
                        comments);
                    _grid.Rows[idx].Tag = message;
                }
                if (_grid.Rows.Count > 0)
                {
                    _grid.Rows[0].Selected = true;
                    _grid.CurrentCell = _grid.Rows[0].Cells[0];
                }
                RenderComments();
                _status.Text = "消息 " + _messages.Count + " 条";
            }
            catch (Exception ex) { _status.Text = "加载失败：" + ex.Message; }
        }

        private Dictionary<string, object> SelectedMessage()
        {
            if (_grid.SelectedRows.Count == 0) return null;
            return _grid.SelectedRows[0].Tag as Dictionary<string, object>;
        }

        private void RenderComments()
        {
            _comments.Items.Clear();
            _commentsRows = new List<Dictionary<string, object>>();
            Dictionary<string, object> message = SelectedMessage();
            if (message == null) return;
            _commentsRows = JsonUtil.Rows(message, "comments");
            foreach (Dictionary<string, object> comment in _commentsRows)
            {
                _comments.Items.Add(
                    FirstNonEmpty(JsonUtil.Str(comment, "nickname"), "成员")
                    + " · " + JsonUtil.Str(comment, "create_time")
                    + " · " + JsonUtil.Str(comment, "content"));
            }
        }

        private async Task DeleteMessageAsync()
        {
            Dictionary<string, object> message = SelectedMessage();
            if (message == null) return;
            if (MessageBox.Show("确定删除这条群聊消息及其评论？", "删除消息", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/chat-group/" + _groupId + "/message/" + JsonUtil.Int(message, "id"));
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task AddCommentAsync()
        {
            Dictionary<string, object> message = SelectedMessage();
            if (message == null) return;
            string text = (_commentInput.Text ?? "").Trim();
            if (string.IsNullOrWhiteSpace(text)) return;
            try
            {
                await _state.Api.PostObjectAsync(
                    "/team/" + _teamId + "/comment/message/" + JsonUtil.Int(message, "id"),
                    new Dictionary<string, object> { { "content", text } });
                _commentInput.Text = "";
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "评论失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task DeleteCommentAsync()
        {
            if (_comments.SelectedIndex < 0 || _comments.SelectedIndex >= _commentsRows.Count) return;
            Dictionary<string, object> comment = _commentsRows[_comments.SelectedIndex];
            if (MessageBox.Show("确定删除这条评论？", "删除评论", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/comment/" + JsonUtil.Int(comment, "id"));
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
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
    }
}
