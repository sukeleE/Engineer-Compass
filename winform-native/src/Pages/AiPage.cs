using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AiPage : UserControl, IAppPage
    {
        private sealed class CompetitionItem
        {
            public int Id { get; set; }
            public string Name { get; set; }
            public override string ToString() { return Name; }
        }

        private readonly AppState _state;
        private readonly ComboBox _context;
        private readonly RichTextBox _chat;
        private readonly TextBox _input;
        private readonly ModernButton _send;
        private readonly Label _status;

        public AiPage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 4, BackColor = Theme.Background };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 112));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10) };
            Label contextLabel = new Label { Text = "竞赛上下文", Font = Theme.Font(8.6F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(16, 16) };
            _context = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Font = Theme.Font(9F), Location = new Point(100, 11), Size = new Size(310, 32) };
            Label hint = new Label { Text = "AI 建议用于理解和规划，官方规则请以竞赛通知为准。", Font = Theme.Font(8.3F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(430, 17) };
            toolbar.Controls.AddRange(new Control[] { contextLabel, _context, hint });

            RoundedPanel chatCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(18), Margin = new Padding(0, 0, 0, 10) };
            _chat = new RichTextBox
            {
                Dock = DockStyle.Fill,
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.4F)
            };
            chatCard.Controls.Add(_chat);

            RoundedPanel inputCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            _input = new TextBox
            {
                Multiline = true,
                Font = Theme.Font(9.5F),
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Location = new Point(16, 14),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right,
                Height = 54
            };
            _send = new ModernButton { Text = "发送问题", Size = new Size(104, 36), Anchor = AnchorStyles.Top | AnchorStyles.Right, Location = new Point(680, 24) };
            _send.Tag = _send.BackColor;
            _send.Click += async (s, e) => await SendAsync();
            FlowLayoutPanel quick = new FlowLayoutPanel { Location = new Point(16, 75), Height = 28, Width = 600, WrapContents = false, Anchor = AnchorStyles.Left | AnchorStyles.Bottom };
            quick.Controls.Add(Quick("给我一份 8 周备赛计划"));
            quick.Controls.Add(Quick("三个人如何分工？"));
            quick.Controls.Add(Quick("需要哪些基础技术？"));
            inputCard.Resize += (s, e) => {
                _send.Left = inputCard.ClientSize.Width - _send.Width - 16;
                _input.Width = _send.Left - 28;
            };
            inputCard.Controls.AddRange(new Control[] { _input, _send, quick });

            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(chatCard, 0, 1);
            root.Controls.Add(inputCard, 0, 2);
            _status = new Label { Text = "AI 助手已就绪", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 3);
            Controls.Add(root);
            _input.KeyDown += async (s, e) => {
                if (e.Control && e.KeyCode == Keys.Enter)
                {
                    e.SuppressKeyPress = true;
                    await SendAsync();
                }
            };
            AppendSystem("我可以结合竞赛信息回答赛制、技术路线、分工和备赛安排问题。");
        }

        private ModernButton Quick(string text)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                AutoSize = false,
                Size = new Size(TextRenderer.MeasureText(text, Theme.Font(8.2F)).Width + 24, 26),
                BackColor = Theme.Surface,
                ForeColor = Theme.Primary,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Font = Theme.Font(8.2F),
                Radius = 6,
                Margin = new Padding(0, 0, 6, 0)
            };
            button.Tag = button.BackColor;
            button.Click += (s, e) => { _input.Text = text; _input.Focus(); };
            return button;
        }

        public async Task LoadAsync()
        {
            if (_context.Items.Count > 0) return;
            _status.Text = "正在载入竞赛上下文…";
            try
            {
                List<Dictionary<string, object>> rows = await _state.Api.GetRowsAsync("/competition");
                _context.Items.Add(new CompetitionItem { Id = 0, Name = "不指定竞赛" });
                foreach (Dictionary<string, object> row in rows)
                {
                    _context.Items.Add(new CompetitionItem { Id = JsonUtil.Int(row, "id"), Name = JsonUtil.Str(row, "name") });
                }
                _context.SelectedIndex = 0;
                _status.Text = "AI 助手已就绪 · Ctrl+Enter 发送";
            }
            catch (Exception ex)
            {
                _status.Text = "竞赛上下文加载失败：" + ex.Message;
            }
        }

        private async Task SendAsync()
        {
            string question = _input.Text.Trim();
            if (string.IsNullOrWhiteSpace(question))
            {
                _input.Focus();
                return;
            }
            _input.Clear();
            _send.Enabled = false;
            _send.Text = "思考中…";
            CompetitionItem item = _context.SelectedItem as CompetitionItem;
            AppendUser(question);
            _status.Text = "AI 正在生成回答，请稍候…";
            try
            {
                Dictionary<string, object> body = new Dictionary<string, object> { { "question", question } };
                if (item != null && item.Id > 0)
                {
                    body["comp_id"] = item.Id;
                    body["comp_name"] = item.Name;
                }
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/ai/chat", body, 110);
                AppendAi(JsonUtil.Str(result, "answer"));
                _status.Text = "回答完成 · 请注意核实官方规则和截止时间";
            }
            catch (Exception ex)
            {
                AppendError(ex.Message);
                _status.Text = "AI 请求失败";
            }
            finally
            {
                _send.Enabled = true;
                _send.Text = "发送问题";
                _input.Focus();
            }
        }

        private void AppendUser(string text)
        {
            Append("\n你  " + DateTime.Now.ToString("HH:mm") + "\n", Theme.Font(8F, FontStyle.Bold), Theme.PrimaryDark);
            Append(text + "\n", Theme.Font(9.4F), Theme.Text);
        }

        private void AppendAi(string text)
        {
            Append("\nAI 助手\n", Theme.Font(8F, FontStyle.Bold), Theme.Accent);
            Append(string.IsNullOrWhiteSpace(text) ? "（无返回内容）" : text.Trim() + "\n", Theme.Font(9.4F), Theme.Text);
        }

        private void AppendSystem(string text)
        {
            Append("\nEngineer-Compass\n", Theme.Font(8F, FontStyle.Bold), Theme.PrimaryDark);
            Append(text + "\n", Theme.Font(9F), Theme.Muted);
        }

        private void AppendError(string text)
        {
            Append("\n请求失败\n", Theme.Font(8F, FontStyle.Bold), Theme.Danger);
            Append(text + "\n", Theme.Font(9F), Theme.Danger);
        }

        private void Append(string text, Font font, Color color)
        {
            int start = _chat.TextLength;
            _chat.AppendText(text);
            _chat.Select(start, text.Length);
            _chat.SelectionFont = font;
            _chat.SelectionColor = color;
            _chat.SelectionStart = _chat.TextLength;
            _chat.SelectionLength = 0;
            _chat.ScrollToCaret();
        }
    }
}
