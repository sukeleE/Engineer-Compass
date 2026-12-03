using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class LeaveRequestDialog : Form
    {
        private readonly DateTimePicker _start;
        private readonly DateTimePicker _end;
        private readonly ComboBox _slot;
        private readonly ComboBox _type;
        private readonly TextBox _reason;
        private readonly DateTimePicker _makeup;

        public string StartDate { get { return _start.Value.ToString("yyyy-MM-dd"); } }
        public string EndDate { get { return _end.Value.ToString("yyyy-MM-dd"); } }
        public string SlotId
        {
            get
            {
                SlotItem item = _slot.SelectedItem as SlotItem;
                return item == null ? "" : item.Id;
            }
        }
        public string LeaveType { get { return Convert.ToString(_type.SelectedItem); } }
        public string Reason { get { return _reason.Text.Trim(); } }
        public string MakeupAt { get { return _makeup.Checked ? _makeup.Value.ToString("yyyy-MM-dd HH:mm") : ""; } }

        public LeaveRequestDialog(List<Dictionary<string, object>> slots, bool allowMakeup)
        {
            Text = "申请请假";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(560, 560);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "申请请假",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "请假会在考勤中心显示，是否审批由小组考勤规则决定。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label startLabel = FieldLabel("开始日期", 26, 86);
            _start = new DateTimePicker
            {
                Location = new Point(26, 109),
                Size = new Size(200, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd",
                Value = DateTime.Today
            };
            Label endLabel = FieldLabel("结束日期", 246, 86);
            _end = new DateTimePicker
            {
                Location = new Point(246, 109),
                Size = new Size(200, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd",
                Value = DateTime.Today
            };
            Label slotLabel = FieldLabel("请假时段", 26, 154);
            _slot = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(26, 177),
                Size = new Size(200, 34),
                Font = Theme.Font(9F)
            };
            _slot.Items.Add(new SlotItem("", "全天"));
            foreach (Dictionary<string, object> slot in slots)
            {
                _slot.Items.Add(new SlotItem(JsonUtil.Str(slot, "id"),
                    JsonUtil.Str(slot, "name") + "（" + JsonUtil.Str(slot, "start") + "-" + JsonUtil.Str(slot, "end") + "）"));
            }
            _slot.SelectedIndex = 0;
            Label typeLabel = FieldLabel("请假类型", 246, 154);
            _type = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(246, 177),
                Size = new Size(200, 34),
                Font = Theme.Font(9F)
            };
            _type.Items.AddRange(new object[] { "事假", "病假", "其他" });
            _type.SelectedIndex = 0;
            Label reasonLabel = FieldLabel("请假原因", 26, 222);
            _reason = new TextBox
            {
                Multiline = true,
                Location = new Point(26, 245),
                Size = new Size(420, 82),
                MaxLength = 200,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            Label makeupLabel = FieldLabel("补签时间（可选）", 26, 340);
            _makeup = new DateTimePicker
            {
                Location = new Point(26, 363),
                Size = new Size(240, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd HH:mm",
                ShowCheckBox = true,
                Checked = false,
                Enabled = allowMakeup
            };
            Label makeupHint = new Label
            {
                Text = allowMakeup ? "开启补签时，可选择一个晚于当前时间的时间。" : "当前考勤规则未开启补签。",
                Font = Theme.Font(8.3F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(280, 371)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(304, 438),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton submit = new ModernButton
            {
                Text = "提交请假",
                Size = new Size(110, 38),
                Location = new Point(392, 438)
            };
            submit.Tag = submit.BackColor;
            submit.Click += (s, e) =>
            {
                if (_end.Value.Date < _start.Value.Date)
                {
                    MessageBox.Show("结束日期不能早于开始日期。", "日期错误", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (string.IsNullOrWhiteSpace(_reason.Text))
                {
                    MessageBox.Show("请填写请假原因。", "需要原因", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    _reason.Focus();
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] {
                title, sub, startLabel, _start, endLabel, _end, slotLabel, _slot,
                typeLabel, _type, reasonLabel, _reason, makeupLabel, _makeup, makeupHint, cancel, submit
            });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = submit;
            CancelButton = cancel;
        }

        private static Label FieldLabel(string text, int x, int y)
        {
            return new Label
            {
                Text = text,
                Font = Theme.Font(8.8F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(x, y)
            };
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
