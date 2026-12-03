using System;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class TextPromptDialog : Form
    {
        private readonly TextBox _text;
        public string Value { get { return _text.Text.Trim(); } }

        public TextPromptDialog(string title, string label, string placeholder)
        {
            Text = title;
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(480, 260);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label l = new Label { Text = label, Font = Theme.Font(13F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            _text = new TextBox { Multiline = true, Location = new Point(24, 68), Size = new Size(410, 88), Font = Theme.Font(9.2F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface };
            PlaceholderBox box = null;
            _text.Tag = placeholder;
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(244, 184),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton ok = new ModernButton { Text = "确认", Size = new Size(96, 36), Location = new Point(338, 184) };
            ok.Tag = ok.BackColor;
            ok.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_text.Text))
                {
                    MessageBox.Show("内容不能为空。", "需要内容", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { l, _text, cancel, ok });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = ok;
            CancelButton = cancel;
            if (box != null) box.Focus();
        }
    }
}
