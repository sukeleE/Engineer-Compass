using System;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreateTeamDialog : Form
    {
        private readonly TextBox _name;
        private readonly TextBox _desc;

        public string TeamName { get { return _name.Text.Trim(); } }
        public string TeamDescription { get { return _desc.Text.Trim(); } }

        public CreateTeamDialog()
        {
            Text = "创建项目小组";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(470, 330);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(16) };
            card.Padding = new Padding(24);
            Label title = new Label { Text = "建立新的项目小组", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 22) };
            Label sub = new Label { Text = "创建后你将自动成为组长，拥有全部小组管理权限。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 55) };
            Label n = new Label { Text = "小组名称", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 88) };
            _name = new PlaceholderBox { PlaceholderText = "例如：2027 电赛控制组", Font = Theme.Font(9.5F), Location = new Point(26, 112), Size = new Size(400, 34) };
            Label d = new Label { Text = "小组简介", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 157) };
            _desc = new TextBox { Multiline = true, Font = Theme.Font(9.2F), Location = new Point(26, 181), Size = new Size(400, 66), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(246, 270),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton create = new ModernButton { Text = "创建小组", Size = new Size(92, 36), Location = new Point(340, 270) };
            create.Tag = create.BackColor;
            create.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写小组名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    _name.Focus();
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, d, _desc, cancel, create });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = create;
            CancelButton = cancel;
        }
    }
}
