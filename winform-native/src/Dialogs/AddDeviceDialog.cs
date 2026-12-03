using System;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AddDeviceDialog : Form
    {
        private readonly TextBox _name;
        private readonly TextBox _spec;

        public string DeviceName { get { return _name.Text.Trim(); } }
        public string DeviceSpec { get { return _spec.Text.Trim(); } }

        public AddDeviceDialog()
        {
            Text = "添加设备";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 300);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "添加小组设备",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "设备台账用于组内预约和冲突审批。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label n = LabelAt("设备名称", 26, 88);
            _name = new PlaceholderBox
            {
                PlaceholderText = "例如：STM32F407 开发板",
                Location = new Point(26, 111),
                Size = new Size(430, 34),
                Font = Theme.Font(9.2F)
            };
            Label s = LabelAt("规格 / 数量", 26, 157);
            _spec = new PlaceholderBox
            {
                PlaceholderText = "例如：x2 / 5V 3A",
                Location = new Point(26, 180),
                Size = new Size(430, 34),
                Font = Theme.Font(9.2F)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(272, 236),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (sender, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton add = new ModernButton
            {
                Text = "添加设备",
                Size = new Size(96, 36),
                Location = new Point(360, 236)
            };
            add.Tag = add.BackColor;
            add.Click += (sender, e) =>
            {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写设备名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    _name.Focus();
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, s, _spec, cancel, add });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = add;
            CancelButton = cancel;
        }

        private static Label LabelAt(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }
    }
}
