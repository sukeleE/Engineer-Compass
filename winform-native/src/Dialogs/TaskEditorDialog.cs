using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class TaskEditorDialog : Form
    {
        private readonly TextBox _title;
        private readonly TextBox _desc;
        private readonly DateTimePicker _deadline;
        private readonly ComboBox _assignee;

        public string TaskTitle { get { return _title.Text.Trim(); } }
        public string TaskDescription { get { return _desc.Text.Trim(); } }
        public string Deadline { get { return _deadline.Checked ? _deadline.Value.ToString("yyyy-MM-dd HH:mm") : ""; } }
        public int AssigneeId
        {
            get
            {
                MemberItem item = _assignee.SelectedItem as MemberItem;
                return item == null ? 0 : item.Id;
            }
        }

        private sealed class MemberItem
        {
            public int Id { get; set; }
            public string Name { get; set; }
            public override string ToString() { return Name; }
        }

        public TaskEditorDialog(List<Dictionary<string, object>> members)
        {
            Text = "新建小组任务";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(560, 470);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "分配新任务", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "任务会同步进入小组成员的任务清单。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 51) };
            Label t = new Label { Text = "任务标题", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 84) };
            _title = new PlaceholderBox { PlaceholderText = "例如：完成主控板第一次联调", Location = new Point(26, 107), Size = new Size(484, 34), Font = Theme.Font(9.2F) };
            Label d = new Label { Text = "任务说明", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 155) };
            _desc = new TextBox { Multiline = true, Location = new Point(26, 178), Size = new Size(484, 80), Font = Theme.Font(9.2F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface };
            Label dl = new Label { Text = "截止时间", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 274) };
            _deadline = new DateTimePicker { Location = new Point(26, 297), Size = new Size(230, 34), Format = DateTimePickerFormat.Custom, CustomFormat = "yyyy-MM-dd HH:mm", ShowCheckBox = true, Checked = false };
            Label a = new Label { Text = "负责人", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(276, 274) };
            _assignee = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(276, 297), Size = new Size(234, 34), Font = Theme.Font(9F) };
            _assignee.Items.Add(new MemberItem { Id = 0, Name = "暂不指定" });
            foreach (Dictionary<string, object> m in members)
            {
                string name = JsonUtil.Str(m, "nickname");
                if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(m, "username");
                _assignee.Items.Add(new MemberItem { Id = JsonUtil.Int(m, "id"), Name = name });
            }
            _assignee.SelectedIndex = 0;
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(90, 38),
                Location = new Point(326, 388),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "创建任务", Size = new Size(110, 38), Location = new Point(426, 388) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_title.Text))
                {
                    MessageBox.Show("请填写任务标题。", "需要标题", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, t, _title, d, _desc, dl, _deadline, a, _assignee, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }
    }
}
