using System;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ChatGroupCreateDialog : Form
    {
        private readonly TextBox _name;
        private readonly ComboBox _visibility;

        public string GroupName { get { return _name.Text.Trim(); } }
        public string Visibility { get { return _visibility.SelectedIndex == 1 ? "private" : "public"; } }

        public ChatGroupCreateDialog()
        {
            Text = "创建群聊";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 300);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "创建群聊",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 22)
            };
            Label sub = new Label
            {
                Text = "每个小组最多 10 个群聊；创建者会自动入群。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 55)
            };
            Label n = new Label { Text = "群聊名称", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 88) };
            _name = new PlaceholderBox
            {
                PlaceholderText = "例如：机械组讨论群",
                Font = Theme.Font(9.4F),
                Location = new Point(26, 112),
                Size = new Size(430, 34),
                MaxLength = 20
            };
            Label v = new Label { Text = "群聊类型", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 159) };
            _visibility = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(26, 183),
                Size = new Size(430, 34),
                Font = Theme.Font(9.2F)
            };
            _visibility.Items.Add("公开群 · 小组成员可自由加入");
            _visibility.Items.Add("私有群 · 仅受邀成员可进入");
            _visibility.SelectedIndex = 0;
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(272, 238),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton create = new ModernButton
            {
                Text = "创建群聊",
                Size = new Size(96, 36),
                Location = new Point(360, 238)
            };
            create.Tag = create.BackColor;
            create.Click += (s, e) =>
            {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写群聊名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    _name.Focus();
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, v, _visibility, cancel, create });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = create;
            CancelButton = cancel;
        }
    }
}
