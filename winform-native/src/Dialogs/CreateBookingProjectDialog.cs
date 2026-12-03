using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreateBookingProjectDialog : Form
    {
        private readonly TextBox _name;
        private readonly TextBox _description;
        private readonly ComboBox _approval;

        public string ProjectName { get { return _name.Text.Trim(); } }
        public string Description { get { return _description.Text.Trim(); } }
        public string ApprovalMode { get { return _approval.SelectedIndex == 1 ? "first_come" : "approval"; } }

        public CreateBookingProjectDialog()
        {
            Text = "新建预约项目";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(560, 430);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "新建资源预约项目", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "项目负责人可以维护资源、组队和审批规则。", Font = Theme.Font(8.7F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 53) };
            _name = Field(card, "项目名称", 88, 470);
            Label descLabel = new Label { Text = "项目说明", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 162) };
            _description = new TextBox { Multiline = true, Location = new Point(26, 185), Size = new Size(470, 92), Font = Theme.Font(9.2F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface };
            Label modeLabel = new Label { Text = "默认审批方式", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 294) };
            _approval = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(26, 317), Size = new Size(220, 34), Font = Theme.Font(9F) };
            _approval.Items.AddRange(new object[] { "负责人审批", "先到先得" });
            _approval.SelectedIndex = 0;
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(306, 369),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "创建项目", Size = new Size(102, 38), Location = new Point(394, 369) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写项目名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, descLabel, _description, modeLabel, _approval, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private TextBox Field(Control card, string label, int top, int width)
        {
            Label l = new Label { Text = label, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, top) };
            TextBox box = new PlaceholderBox { PlaceholderText = label, Location = new Point(26, top + 23), Size = new Size(width, 34), Font = Theme.Font(9.2F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface };
            card.Controls.Add(l);
            card.Controls.Add(box);
            return box;
        }
    }
}
