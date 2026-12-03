using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CompetitionAiDialog : Form
    {
        private readonly AppState _state;
        private readonly int _compId;
        private readonly TextBox _question;
        private readonly RichTextBox _answer;
        private readonly ModernButton _send;

        public CompetitionAiDialog(AppState state, int compId, string competitionName)
        {
            _state = state;
            _compId = compId;
            Text = "AI 备赛问答";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(820, 650);
            MinimumSize = new Size(720, 560);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = competitionName + " · AI 问答", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "回答基于当前竞赛资料生成；官方规则请以竞赛通知为准。", Font = Theme.Font(8.6F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 52) };
            _answer = new RichTextBox
            {
                Location = new Point(24, 88),
                Size = new Size(748, 430),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right | AnchorStyles.Bottom,
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F)
            };
            Panel inputBar = new Panel { Dock = DockStyle.Bottom, Height = 62, BackColor = Theme.Surface, Padding = new Padding(0, 10, 0, 0) };
            _question = new PlaceholderBox
            {
                PlaceholderText = "输入问题，例如：第一次参赛应该先学什么？",
                Dock = DockStyle.Fill,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            _send = new ModernButton { Text = "发送", Dock = DockStyle.Right, Width = 92, Margin = new Padding(8) };
            _send.Tag = _send.BackColor;
            _send.Click += async (s, e) => await AskAsync();
            inputBar.Controls.Add(_question);
            inputBar.Controls.Add(_send);
            ModernButton close = new ModernButton
            {
                Text = "关闭",
                Size = new Size(88, 36),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(684, 18),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            close.Tag = close.BackColor;
            close.Click += (s, e) => Close();
            card.Controls.Add(close);
            card.Controls.Add(inputBar);
            card.Controls.Add(_answer);
            card.Controls.Add(sub);
            card.Controls.Add(title);
            card.Resize += (s, e) => {
                _answer.Width = card.ClientSize.Width - 48;
                _answer.Height = Math.Max(180, card.ClientSize.Height - 210);
                inputBar.Width = card.ClientSize.Width - 48;
                inputBar.Top = _answer.Bottom + 10;
            };
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _send;
            Shown += (s, e) => {
                Theme.FadeIn(this);
                _question.Focus();
            };
        }

        private async Task AskAsync()
        {
            string question = _question.Text.Trim();
            if (string.IsNullOrWhiteSpace(question)) return;
            _send.Enabled = false;
            _send.Text = "思考中…";
            _answer.SelectionFont = Theme.Font(9F, FontStyle.Bold);
            _answer.SelectionColor = Theme.PrimaryDark;
            _answer.AppendText("你：" + question + "\r\n\r\n");
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/ai/chat", new Dictionary<string, object>
                {
                    { "question", question },
                    { "comp_id", _compId }
                }, 100);
                string answer = JsonUtil.Str(result, "answer");
                if (string.IsNullOrWhiteSpace(answer)) answer = JsonUtil.Str(result, "message");
                _answer.SelectionFont = Theme.Font(9F, FontStyle.Bold);
                _answer.SelectionColor = Theme.Text;
                _answer.AppendText("AI 助手：\r\n");
                _answer.SelectionFont = Theme.Font(9.1F);
                _answer.SelectionColor = Theme.Muted;
                _answer.AppendText(answer + "\r\n\r\n");
                _question.Clear();
            }
            catch (Exception ex)
            {
                _answer.SelectionFont = Theme.Font(8.8F);
                _answer.SelectionColor = Theme.Danger;
                _answer.AppendText("请求失败：" + ex.Message + "\r\n\r\n");
            }
            finally
            {
                _send.Enabled = true;
                _send.Text = "发送";
                _answer.SelectionStart = _answer.TextLength;
                _answer.ScrollToCaret();
            }
        }
    }
}
