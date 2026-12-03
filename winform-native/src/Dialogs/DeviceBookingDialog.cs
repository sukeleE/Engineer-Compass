using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class DeviceBookingDialog : Form
    {
        private readonly ComboBox _device;
        private readonly DateTimePicker _start;
        private readonly DateTimePicker _end;
        private readonly TextBox _purpose;

        public int DeviceId
        {
            get
            {
                DeviceItem item = _device.SelectedItem as DeviceItem;
                return item == null ? 0 : item.Id;
            }
        }
        public string StartTime { get { return _start.Value.ToString("yyyy-MM-dd HH:mm"); } }
        public string EndTime { get { return _end.Value.ToString("yyyy-MM-dd HH:mm"); } }
        public string Purpose { get { return _purpose.Text.Trim(); } }

        public DeviceBookingDialog(List<Dictionary<string, object>> devices)
        {
            Text = "预约设备";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(560, 410);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "预约小组设备",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "提交后等待设备审批；时间冲突会在服务端拒绝。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label d = LabelAt("设备", 26, 86);
            _device = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(26, 109),
                Size = new Size(490, 34),
                Font = Theme.Font(9F)
            };
            foreach (Dictionary<string, object> device in devices)
            {
                string spec = JsonUtil.Str(device, "spec");
                _device.Items.Add(new DeviceItem(JsonUtil.Int(device, "id"),
                    JsonUtil.Str(device, "name") + (string.IsNullOrWhiteSpace(spec) ? "" : "（" + spec + "）")));
            }
            if (_device.Items.Count > 0) _device.SelectedIndex = 0;
            Label s = LabelAt("开始时间", 26, 157);
            _start = new DateTimePicker
            {
                Location = new Point(26, 180),
                Size = new Size(240, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd HH:mm",
                Value = DateTime.Now.AddMinutes(10)
            };
            Label e = LabelAt("结束时间", 276, 157);
            _end = new DateTimePicker
            {
                Location = new Point(276, 180),
                Size = new Size(240, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd HH:mm",
                Value = DateTime.Now.AddHours(1)
            };
            Label p = LabelAt("用途", 26, 228);
            _purpose = new PlaceholderBox
            {
                PlaceholderText = "例如：电机驱动联调",
                Location = new Point(26, 251),
                Size = new Size(490, 34),
                Font = Theme.Font(9.2F)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(332, 314),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (sender, ev) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton book = new ModernButton
            {
                Text = "提交预约",
                Size = new Size(96, 36),
                Location = new Point(420, 314)
            };
            book.Tag = book.BackColor;
            book.Click += (sender, ev) =>
            {
                if (DeviceId <= 0)
                {
                    MessageBox.Show("请选择设备。", "未选择设备", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (_end.Value <= _start.Value)
                {
                    MessageBox.Show("结束时间必须晚于开始时间。", "时间错误", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, d, _device, s, _start, e, _end, p, _purpose, cancel, book });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = book;
            CancelButton = cancel;
        }

        private static Label LabelAt(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private sealed class DeviceItem
        {
            public int Id { get; private set; }
            private readonly string _name;
            public DeviceItem(int id, string name) { Id = id; _name = name; }
            public override string ToString() { return _name; }
        }
    }
}
