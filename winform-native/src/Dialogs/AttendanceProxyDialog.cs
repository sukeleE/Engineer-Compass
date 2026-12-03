using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AttendanceProxyDialog : Form
    {
        private readonly ComboBox _slot;
        private readonly DateTimePicker _date;
        private readonly DateTimePicker _time;
        private readonly TextBox _note;

        public string SlotId
        {
            get
            {
                SlotItem item = _slot.SelectedItem as SlotItem;
                return item == null ? "" : item.Id;
            }
        }
        public string Date { get { return _date.Value.ToString("yyyy-MM-dd"); } }
        public string Time { get { return _time.Checked ? _time.Value.ToString("HH:mm") : ""; } }
        public string Note { get { return _note.Text.Trim(); } }

        public AttendanceProxyDialog(string memberName, List<Dictionary<string, object>> slots)
        {
            Text = "代签考勤";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(520, 422);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "替 " + memberName + " 打卡",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "代签会记录为考勤负责人操作，请确认信息准确。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label d = LabelAt("日期", 26, 86);
            _date = new DateTimePicker
            {
                Location = new Point(26, 109),
                Size = new Size(190, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd",
                Value = DateTime.Today,
                MaxDate = DateTime.Today
            };
            Label s = LabelAt("考勤时段", 236, 86);
            _slot = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(236, 109),
                Size = new Size(230, 34),
                Font = Theme.Font(9F)
            };
            foreach (Dictionary<string, object> slot in slots)
            {
                _slot.Items.Add(new SlotItem(JsonUtil.Str(slot, "id"),
                    JsonUtil.Str(slot, "name") + "（" + JsonUtil.Str(slot, "start") + "-" + JsonUtil.Str(slot, "end") + "）"));
            }
            if (_slot.Items.Count > 0) _slot.SelectedIndex = 0;
            Label t = LabelAt("打卡时间（可选）", 26, 157);
            _time = new DateTimePicker
            {
                Location = new Point(26, 180),
                Size = new Size(190, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "HH:mm",
                ShowCheckBox = true,
                Checked = false
            };
            Label n = LabelAt("备注", 236, 157);
            _note = new TextBox
            {
                Location = new Point(236, 180),
                Size = new Size(230, 34),
                MaxLength = 100,
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            Label hint = new Label
            {
                Text = "不填打卡时间时：今天使用当前时间，历史日期记为正常。",
                Font = Theme.Font(8.4F),
                ForeColor = Theme.Muted,
                AutoSize = false,
                Size = new Size(440, 38),
                Location = new Point(26, 238)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(278, 306),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (ev, ex) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton ok = new ModernButton
            {
                Text = "确认代签",
                Size = new Size(96, 38),
                Location = new Point(366, 306)
            };
            ok.Tag = ok.BackColor;
            ok.Click += (ev, ex) =>
            {
                if (_slot.SelectedIndex < 0)
                {
                    MessageBox.Show("请选择考勤时段。", "未选择时段", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, d, _date, s, _slot, t, _time, n, _note, hint, cancel, ok });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = ok;
            CancelButton = cancel;
        }

        private static Label LabelAt(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private sealed class SlotItem
        {
            public string Id { get; private set; }
            private readonly string _name;
            public SlotItem(string id, string name) { Id = id; _name = name; }
            public override string ToString() { return _name; }
        }
    }
}
