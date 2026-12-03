using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AttendanceCodeDialog : Form
    {
        private readonly ComboBox _slot;
        private readonly NumericUpDown _maxUses;

        public string SlotId
        {
            get
            {
                SlotItem item = _slot.SelectedItem as SlotItem;
                return item == null ? "" : item.Id;
            }
        }
        public int MaxUses { get { return (int)_maxUses.Value; } }

        public AttendanceCodeDialog(List<Dictionary<string, object>> slots)
        {
            Text = "发布签到码";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 320);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "发布今日签到码",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "签到码仅对今天当前时段有效，发布后成员可输入打卡。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label s = new Label { Text = "考勤时段", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 88) };
            _slot = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(26, 111),
                Size = new Size(430, 34),
                Font = Theme.Font(9F)
            };
            foreach (Dictionary<string, object> slot in slots)
            {
                _slot.Items.Add(new SlotItem(JsonUtil.Str(slot, "id"),
                    JsonUtil.Str(slot, "name") + "（" + JsonUtil.Str(slot, "start") + "-" + JsonUtil.Str(slot, "end") + "）"));
            }
            if (_slot.Items.Count > 0) _slot.SelectedIndex = 0;
            Label m = new Label { Text = "使用次数上限（0 = 不限）", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 159) };
            _maxUses = new NumericUpDown
            {
                Location = new Point(26, 182),
                Size = new Size(160, 34),
                Minimum = 0,
                Maximum = 999,
                Value = 0,
                Font = Theme.Font(9F)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(268, 244),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (sender, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton create = new ModernButton
            {
                Text = "生成签到码",
                Size = new Size(104, 38),
                Location = new Point(356, 244)
            };
            create.Tag = create.BackColor;
            create.Click += (sender, e) =>
            {
                if (_slot.SelectedIndex < 0)
                {
                    MessageBox.Show("请选择考勤时段。", "未选择时段", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, s, _slot, m, _maxUses, cancel, create });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = create;
            CancelButton = cancel;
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
