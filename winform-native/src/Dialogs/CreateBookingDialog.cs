using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreateBookingDialog : Form
    {
        private sealed class ResourceItem
        {
            public int Id { get; set; }
            public bool IsSpace { get; set; }
            public int Capacity { get; set; }
            public int Quantity { get; set; }
            public string Name { get; set; }
            public override string ToString()
            {
                return Name + (IsSpace ? "  ·  空间" : "  ·  库存 " + Quantity);
            }
        }

        private readonly ComboBox _resource;
        private readonly DateTimePicker _date;
        private readonly DateTimePicker _start;
        private readonly DateTimePicker _end;
        private readonly NumericUpDown _quantity;
        private readonly TextBox _purpose;

        public int ResourceId { get { ResourceItem item = _resource.SelectedItem as ResourceItem; return item == null ? 0 : item.Id; } }
        public string StartTime { get { return _date.Value.ToString("yyyy-MM-dd") + " " + _start.Value.ToString("HH:mm"); } }
        public string EndTime { get { return _date.Value.ToString("yyyy-MM-dd") + " " + _end.Value.ToString("HH:mm"); } }
        public int Quantity { get { return (int)_quantity.Value; } }
        public string Purpose { get { return _purpose.Text.Trim(); } }

        public CreateBookingDialog(List<Dictionary<string, object>> resources)
        {
            Text = "新建资源预约";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(580, 510);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "新建预约", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "按 30 分钟粒度选择时段；冲突会由服务器再次校验。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 51) };
            Label r = new Label { Text = "预约资源", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 84) };
            _resource = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(26, 107), Size = new Size(504, 34), Font = Theme.Font(9F) };
            foreach (Dictionary<string, object> row in resources)
            {
                if (JsonUtil.Bool(row, "is_carrier")) continue;
                _resource.Items.Add(new ResourceItem
                {
                    Id = JsonUtil.Int(row, "id"),
                    IsSpace = JsonUtil.Bool(row, "is_space"),
                    Capacity = JsonUtil.Int(row, "capacity"),
                    Quantity = JsonUtil.Int(row, "quantity"),
                    Name = JsonUtil.Str(row, "name")
                });
            }
            if (_resource.Items.Count > 0) _resource.SelectedIndex = 0;

            Label d = new Label { Text = "日期", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 157) };
            _date = new DateTimePicker { Location = new Point(26, 180), Size = new Size(180, 34), Format = DateTimePickerFormat.Custom, CustomFormat = "yyyy-MM-dd", Value = NextHalfHour().Date };
            Label s = new Label { Text = "开始时间", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(222, 157) };
            _start = TimePicker(222, 180, NextHalfHour());
            Label e = new Label { Text = "结束时间", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(350, 157) };
            _end = TimePicker(350, 180, NextHalfHour().AddHours(1));
            Label q = new Label { Text = "数量", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(478, 157) };
            _quantity = new NumericUpDown { Location = new Point(478, 180), Size = new Size(52, 34), Minimum = 1, Maximum = 9999, Value = 1, Font = Theme.Font(9F) };

            Label p = new Label { Text = "用途 / 参与事项", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 232) };
            _purpose = new TextBox { Multiline = true, Location = new Point(26, 255), Size = new Size(504, 120), Font = Theme.Font(9.2F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface, MaxLength = 200 };
            Label tip = new Label { Text = "空间资源数量固定为 1；物品资源数量不能超过库存。", Font = Theme.Font(8F), ForeColor = Theme.Subtle, AutoSize = true, Location = new Point(26, 384) };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(90, 38),
                Location = new Point(346, 432),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (sender, ev) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "提交预约", Size = new Size(110, 38), Location = new Point(446, 432) };
            save.Tag = save.BackColor;
            save.Click += (sender, ev) => {
                if (_resource.SelectedItem == null)
                {
                    MessageBox.Show("请选择资源。", "需要资源", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (_end.Value <= _start.Value)
                {
                    MessageBox.Show("结束时间必须晚于开始时间。", "时间不正确", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (string.IsNullOrWhiteSpace(_purpose.Text))
                {
                    MessageBox.Show("请填写用途。", "需要用途", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, r, _resource, d, _date, s, _start, e, _end, q, _quantity, p, _purpose, tip, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private DateTimePicker TimePicker(int x, int y, DateTime value)
        {
            return new DateTimePicker
            {
                Location = new Point(x, y),
                Size = new Size(112, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "HH:mm",
                ShowUpDown = true,
                Value = value
            };
        }

        private DateTime NextHalfHour()
        {
            DateTime now = DateTime.Now.AddMinutes(15);
            int minute = now.Minute < 30 ? 30 : 0;
            if (minute == 0) now = now.AddHours(1);
            return new DateTime(now.Year, now.Month, now.Day, now.Hour, minute, 0);
        }
    }
}
