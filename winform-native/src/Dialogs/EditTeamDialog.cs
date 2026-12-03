using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class EditTeamDialog : Form
    {
        private readonly TextBox _name;
        private readonly TextBox _desc;

        public string TeamName { get { return _name.Text.Trim(); } }
        public string TeamDescription { get { return _desc.Text.Trim(); } }

        public EditTeamDialog(Dictionary<string, object> team)
        {
            Text = "小组设置";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 344);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "编辑小组资料",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 22)
            };
            Label sub = new Label
            {
                Text = "名称和简介会同步到网站、小程序和桌面端。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 55)
            };
            Label n = new Label { Text = "小组名称", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 88) };
            _name = new PlaceholderBox
            {
                PlaceholderText = "小组名称",
                Font = Theme.Font(9.5F),
                Location = new Point(26, 112),
                Size = new Size(430, 34),
                Text = JsonUtil.Str(team, "name")
            };
            Label d = new Label { Text = "小组简介", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 157) };
            _desc = new TextBox
            {
                Multiline = true,
                Font = Theme.Font(9.2F),
                Location = new Point(26, 181),
                Size = new Size(430, 74),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface,
                Text = JsonUtil.Str(team, "desc")
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(272, 282),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton
            {
                Text = "保存设置",
                Size = new Size(96, 36),
                Location = new Point(360, 282)
            };
            save.Tag = save.BackColor;
            save.Click += (s, e) =>
            {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("小组名称不能为空。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    _name.Focus();
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, d, _desc, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }
    }
}
