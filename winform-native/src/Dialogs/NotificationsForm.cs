using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class NotificationsForm : Form
    {
        private readonly AppState _state;
        private readonly RichTextBox _body;
        private readonly Label _status;

        public NotificationsForm(AppState state)
        {
            _state = state;
            Text = "消息中心";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(720, 620);
            MinimumSize = new Size(640, 520);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "消息中心", Font = Theme.Font(18F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "评论、点赞、收藏、好友消息和系统通知。", Font = Theme.Font(8.8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 54) };
            ModernButton readAll = new ModernButton
            {
                Text = "全部标为已读",
                Size = new Size(116, 34),
                Location = new Point(550, 20),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            readAll.Tag = readAll.BackColor;
            readAll.Click += async (s, e) => await ReadAllAsync();
            ModernButton refresh = new ModernButton
            {
                Text = "刷新",
                Size = new Size(72, 34),
                Location = new Point(468, 20),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            refresh.Tag = refresh.BackColor;
            refresh.Click += async (s, e) => await LoadAsync();
            _body = new RichTextBox
            {
                Location = new Point(24, 88),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right | AnchorStyles.Bottom,
                Size = new Size(672, 458),
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F)
            };
            _status = new Label { Text = "正在加载消息…", AutoSize = true, ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Location = new Point(24, 560), Anchor = AnchorStyles.Left | AnchorStyles.Bottom };
            card.Resize += (s, e) => {
                _body.Size = new Size(card.ClientSize.Width - 48, card.ClientSize.Height - 124);
                _status.Top = card.ClientSize.Height - 42;
            };
            card.Controls.AddRange(new Control[] { title, sub, readAll, refresh, _body, _status });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            Shown += async (s, e) => {
                Theme.FadeIn(this);
                await LoadAsync();
            };
        }

        private async Task LoadAsync()
        {
            _status.Text = "正在加载消息…";
            _body.Clear();
            try
            {
                Dictionary<string, object> notifications = await _state.Api.GetObjectAsync("/notifications");
                Dictionary<string, object> notices = await _state.Api.GetObjectAsync("/notifications/personal");
                RenderGroup("系统通知", JsonUtil.Rows(notices, "rows"), "title", "content", "create_time");
                RenderGroup("评论", JsonUtil.Rows(notifications, "comments"), "actor_name", "content", "create_time");
                RenderGroup("点赞", JsonUtil.Rows(notifications, "likes"), "actor_name", "post_title", "create_time");
                RenderGroup("收藏", JsonUtil.Rows(notifications, "favs"), "actor_name", "post_title", "create_time");
                if (_body.TextLength == 0) Append("暂无消息。\r\n", Theme.Font(9.2F), Theme.Muted);
                _status.Text = "消息已更新 · " + DateTime.Now.ToString("HH:mm:ss");
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private void RenderGroup(string title, List<Dictionary<string, object>> rows, string titleKey, string bodyKey, string timeKey)
        {
            if (rows.Count == 0) return;
            Append(title + "\r\n", Theme.Font(11F, FontStyle.Bold), Theme.Text);
            foreach (Dictionary<string, object> row in rows)
            {
                string heading = JsonUtil.Str(row, titleKey);
                if (string.IsNullOrWhiteSpace(heading)) heading = JsonUtil.Str(row, "title");
                string content = JsonUtil.Str(row, bodyKey);
                Append("· " + heading + "\r\n", Theme.Font(9F, FontStyle.Bold), JsonUtil.Bool(row, "is_read") ? Theme.Text : Theme.PrimaryDark);
                if (!string.IsNullOrWhiteSpace(content)) Append("  " + content + "\r\n", Theme.Font(8.7F), Theme.Muted);
                Append("  " + JsonUtil.Str(row, timeKey) + "\r\n\r\n", Theme.Font(7.8F), Theme.Subtle);
            }
        }

        private async Task ReadAllAsync()
        {
            try
            {
                await _state.Api.PostObjectAsync("/notifications/read", new Dictionary<string, object>
                {
                    { "types", new List<string> { "comment", "like", "fav", "notice" } }
                });
                await _state.Api.PostObjectAsync("/notifications/personal/read-all", new Dictionary<string, object>());
                await LoadAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "操作失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private void Append(string text, Font font, Color color)
        {
            int start = _body.TextLength;
            _body.AppendText(text);
            _body.Select(start, text.Length);
            _body.SelectionFont = font;
            _body.SelectionColor = color;
            _body.SelectionStart = _body.TextLength;
            _body.SelectionLength = 0;
        }
    }
}
