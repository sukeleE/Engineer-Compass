using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ReportCommentsDialog : Form
    {
        private readonly AppState _state;
        private readonly int _teamId;
        private readonly Dictionary<string, object> _report;
        private readonly ListBox _comments;
        private readonly TextBox _input;
        private readonly Label _status;
        private List<Dictionary<string, object>> _rows;

        public ReportCommentsDialog(AppState state, int teamId, Dictionary<string, object> report)
        {
            _state = state;
            _teamId = teamId;
            _report = report;
            _rows = JsonUtil.Rows(report, "comments");
            Text = "汇报详情与评论";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(820, 680);
            MinimumSize = new Size(700, 580);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 76, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "汇报详情",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            string author = FirstNonEmpty(JsonUtil.Str(report, "nickname"), "成员");
            string schedule = JsonUtil.Str(report, "schedule_title");
            string meta = author + " · " + JsonUtil.Str(report, "create_time")
                + (string.IsNullOrWhiteSpace(schedule) ? "" : " · " + schedule)
                + (JsonUtil.Bool(report, "is_late") ? " · 迟交" : "");
            Label sub = new Label
            {
                Text = meta,
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 46)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            RichTextBox content = new RichTextBox
            {
                Dock = DockStyle.Top,
                Height = 230,
                ReadOnly = true,
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.6F),
                Text = HtmlText.ToPlainText(JsonUtil.Str(report, "content"))
            };
            Panel contentHost = new Panel { Dock = DockStyle.Top, Height = 252, Padding = new Padding(22, 0, 22, 0) };
            contentHost.Controls.Add(content);

            Label commentsTitle = new Label
            {
                Text = "评论",
                Font = Theme.Font(10F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 8)
            };
            _comments = new ListBox
            {
                Location = new Point(24, 34),
                Size = new Size(748, 200),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right | AnchorStyles.Bottom,
                Font = Theme.Font(8.9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            ModernButton delete = new ModernButton
            {
                Text = "删除选中评论",
                Size = new Size(112, 34),
                Anchor = AnchorStyles.Bottom | AnchorStyles.Left,
                BackColor = Theme.Surface,
                ForeColor = Theme.Danger,
                HoverColor = Theme.DangerSoft,
                BorderColor = Theme.Border
            };
            delete.Tag = delete.BackColor;
            delete.Click += async (s, e) => await DeleteCommentAsync();
            _input = new PlaceholderBox
            {
                PlaceholderText = "写下评论…",
                Location = new Point(24, 0),
                Size = new Size(620, 34),
                Anchor = AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right,
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            ModernButton send = new ModernButton
            {
                Text = "发表评论",
                Size = new Size(96, 34),
                Anchor = AnchorStyles.Bottom | AnchorStyles.Right
            };
            send.Tag = send.BackColor;
            send.Click += async (s, e) => await AddCommentAsync();
            Panel commentsHost = new Panel { Dock = DockStyle.Fill, Padding = new Padding(24, 8, 24, 16) };
            commentsHost.Controls.Add(_comments);
            commentsHost.Controls.Add(delete);
            commentsHost.Controls.Add(_input);
            commentsHost.Controls.Add(send);
            commentsHost.Controls.Add(commentsTitle);
            commentsHost.Resize += (s, e) =>
            {
                send.Left = commentsHost.ClientSize.Width - send.Width - 24;
                _input.Width = Math.Max(200, send.Left - _input.Left - 8);
                _input.Top = commentsHost.ClientSize.Height - 50;
                send.Top = commentsHost.ClientSize.Height - 50;
                delete.Top = _comments.Top + _comments.Height + 8;
                _comments.Height = Math.Max(80, _input.Top - _comments.Top - 50);
            };

            _status = new Label
            {
                Dock = DockStyle.Bottom,
                Height = 28,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Padding = new Padding(24, 0, 0, 0),
                Text = "评论会同步到网站和小程序。"
            };
            Controls.Add(commentsHost);
            Controls.Add(_status);
            Controls.Add(contentHost);
            Controls.Add(header);
            RenderComments();
        }

        private async Task AddCommentAsync()
        {
            string text = (_input.Text ?? "").Trim();
            if (string.IsNullOrWhiteSpace(text)) return;
            _input.Enabled = false;
            try
            {
                await _state.Api.PostObjectAsync("/team/" + _teamId + "/comment/log/" + JsonUtil.Int(_report, "id"),
                    new Dictionary<string, object> { { "content", text } });
                _input.Text = "";
                await ReloadCommentsAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "评论失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            finally { _input.Enabled = true; }
        }

        private async Task DeleteCommentAsync()
        {
            if (_comments.SelectedIndex < 0 || _comments.SelectedIndex >= _rows.Count) return;
            Dictionary<string, object> comment = _rows[_comments.SelectedIndex];
            if (MessageBox.Show("确定删除这条评论？", "删除评论", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
            try
            {
                await _state.Api.DeleteObjectAsync("/team/" + _teamId + "/comment/" + JsonUtil.Int(comment, "id"));
                await ReloadCommentsAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "删除失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task ReloadCommentsAsync()
        {
            List<Dictionary<string, object>> rows = await _state.Api.GetRowsAsync(
                "/team/" + _teamId + "/checkin/logs/by-ids?ids=" + JsonUtil.Int(_report, "id"));
            if (rows.Count > 0) _rows = JsonUtil.Rows(rows[0], "comments");
            RenderComments();
        }

        private void RenderComments()
        {
            _comments.Items.Clear();
            foreach (Dictionary<string, object> comment in _rows)
            {
                _comments.Items.Add(
                    FirstNonEmpty(JsonUtil.Str(comment, "nickname"), "成员")
                    + "  ·  " + JsonUtil.Str(comment, "create_time")
                    + "  ·  " + JsonUtil.Str(comment, "content"));
            }
            _status.Text = "评论 " + _rows.Count + " 条";
        }

        private static string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }
    }
}
