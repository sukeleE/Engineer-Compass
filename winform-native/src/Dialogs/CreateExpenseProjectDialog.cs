using System;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreateExpenseProjectDialog : Form
    {
        private readonly TextBox _name;
        private readonly TextBox _event;
        public string ProjectName { get { return _name.Text.Trim(); } }
        public string EventName { get { return _event.Text.Trim(); } }

        public CreateExpenseProjectDialog()
        {
            Text = "新建报销项目";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 330);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "新建费用报销项目", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "创建后可添加队伍、成员和费用记录。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 51) };
            Label n = new Label { Text = "项目名称", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 84) };
            _name = new PlaceholderBox { PlaceholderText = "例如：2026 电赛差旅报销", Location = new Point(26, 107), Size = new Size(430, 34), Font = Theme.Font(9.2F) };
            Label e = new Label { Text = "关联比赛 / 活动", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 155) };
            _event = new PlaceholderBox { PlaceholderText = "例如：全国大学生电子设计竞赛", Location = new Point(26, 178), Size = new Size(430, 34), Font = Theme.Font(9.2F) };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(264, 264),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, ev) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "创建项目", Size = new Size(104, 36), Location = new Point(358, 264) };
            save.Tag = save.BackColor;
            save.Click += (s, ev) => {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写项目名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, e, _event, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }
    }
}
