using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class EditBookingProjectDialog : Form
    {
        private readonly TextBox _name;
        private readonly TextBox _desc;
        private readonly ComboBox _approval;
        private readonly ComboBox _status;

        public string ProjectName { get { return _name.Text.Trim(); } }
        public string Description { get { return _desc.Text.Trim(); } }
        public string ApprovalMode { get { return _approval.SelectedIndex == 1 ? "first_come" : "approval"; } }
        public string Status { get { return _status.SelectedIndex == 1 ? "closed" : "open"; } }

        public EditBookingProjectDialog(Dictionary<string, object> project)
        {
            Text = "编辑预约项目";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(540, 430);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "编辑预约项目", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "审批方式调整只影响新预约，不追溯历史单。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 52) };
            Label n = LabelAt("项目名称", 26, 86);
            _name = new PlaceholderBox { Location = new Point(26, 109), Size = new Size(470, 34), Font = Theme.Font(9.2F), Text = JsonUtil.Str(project, "name") };
            Label d = LabelAt("项目说明", 26, 157);
            _desc = new TextBox { Multiline = true, Location = new Point(26, 180), Size = new Size(470, 72), Font = Theme.Font(9.1F), BorderStyle = BorderStyle.FixedSingle, BackColor = Color.White, Text = JsonUtil.Str(project, "description") };
            Label a = LabelAt("默认审批方式", 26, 266);
            _approval = Combo(26, 289, 220);
            _approval.Items.Add("需负责人审批");
            _approval.Items.Add("先到先得");
            _approval.SelectedIndex = JsonUtil.Str(project, "default_approve_mode") == "first_come" ? 1 : 0;
            Label s = LabelAt("项目状态", 274, 266);
            _status = Combo(274, 289, 220);
            _status.Items.Add("开放");
            _status.Items.Add("关闭");
            _status.SelectedIndex = JsonUtil.Str(project, "status") == "closed" ? 1 : 0;
            ModernButton cancel = new ModernButton
            {
                Text = "取消", Size = new Size(88, 36), Location = new Point(304, 356),
                BackColor = Theme.Surface, ForeColor = Theme.Muted, HoverColor = Theme.PrimarySoft, BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (sender, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "保存设置", Size = new Size(104, 36), Location = new Point(392, 356) };
            save.Tag = save.BackColor;
            save.Click += (sender, e) =>
            {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("项目名称不能为空。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, d, _desc, a, _approval, s, _status, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private static Label LabelAt(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private static ComboBox Combo(int x, int y, int width)
        {
            return new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(x, y), Size = new Size(width, 34), Font = Theme.Font(9F) };
        }
    }
}
