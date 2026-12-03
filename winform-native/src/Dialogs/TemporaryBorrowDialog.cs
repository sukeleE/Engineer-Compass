using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class TemporaryBorrowDialog : Form
    {
        private readonly NumericUpDown _qty;
        private readonly TextBox _purpose;

        public int Quantity { get { return (int)_qty.Value; } }
        public string Purpose { get { return _purpose.Text.Trim(); } }

        public TemporaryBorrowDialog(Dictionary<string, object> resource)
        {
            bool isSpace = JsonUtil.Bool(resource, "is_space");
            Text = "临时借用";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 330);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "临时借用 · " + JsonUtil.Str(resource, "name"),
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "临时借用立即进入使用中，完成后需登记归还。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label q = new Label { Text = "借用数量", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 90) };
            _qty = new NumericUpDown
            {
                Location = new Point(26, 113),
                Size = new Size(140, 34),
                Minimum = 1,
                Maximum = Math.Max(1, JsonUtil.Int(resource, isSpace ? "capacity" : "quantity", 1)),
                Value = 1,
                Font = Theme.Font(9F)
            };
            Label p = new Label { Text = "用途", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 160) };
            _purpose = new PlaceholderBox
            {
                PlaceholderText = "例如：现场调试",
                Location = new Point(26, 183),
                Size = new Size(430, 34),
                Font = Theme.Font(9.2F)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消", Size = new Size(88, 38), Location = new Point(264, 258),
                BackColor = Theme.Surface, ForeColor = Theme.Muted, HoverColor = Theme.PrimarySoft, BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton ok = new ModernButton { Text = "立即借用", Size = new Size(96, 38), Location = new Point(360, 258) };
            ok.Tag = ok.BackColor;
            ok.Click += (s, e) => { DialogResult = DialogResult.OK; Close(); };
            card.Controls.AddRange(new Control[] { title, sub, q, _qty, p, _purpose, cancel, ok });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = ok;
            CancelButton = cancel;
        }
    }
}
