using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class TransferOwnerDialog : Form
    {
        private readonly ComboBox _members;

        public int UserId
        {
            get
            {
                MemberItem item = _members.SelectedItem as MemberItem;
                return item == null ? 0 : item.Id;
            }
        }

        public string UserName
        {
            get
            {
                MemberItem item = _members.SelectedItem as MemberItem;
                return item == null ? "" : item.Name;
            }
        }

        public TransferOwnerDialog(List<Dictionary<string, object>> members)
        {
            Text = "转让组长";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 278);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "选择新的组长",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 22)
            };
            Label sub = new Label
            {
                Text = "转让后你仍保留现有角色，但不再拥有组长全部权限。",
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 54)
            };
            Label label = new Label
            {
                Text = "新组长",
                Font = Theme.Font(8.8F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(26, 88)
            };
            _members = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(26, 112),
                Size = new Size(430, 34),
                Font = Theme.Font(9.2F)
            };
            foreach (Dictionary<string, object> member in members)
            {
                string name = JsonUtil.Str(member, "nickname");
                if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(member, "real_name");
                if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(member, "username");
                _members.Items.Add(new MemberItem(JsonUtil.Int(member, "id"), name));
            }
            if (_members.Items.Count > 0) _members.SelectedIndex = 0;
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(272, 214),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton ok = new ModernButton
            {
                Text = "确认转让",
                Size = new Size(96, 36),
                Location = new Point(360, 214),
                BackColor = Theme.Danger,
                HoverColor = Color.FromArgb(159, 18, 57)
            };
            ok.Tag = ok.BackColor;
            ok.Click += (s, e) =>
            {
                if (UserId <= 0)
                {
                    MessageBox.Show("请选择新的组长。", "未选择成员", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, label, _members, cancel, ok });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = ok;
            CancelButton = cancel;
        }

        private sealed class MemberItem
        {
            public int Id { get; private set; }
            public string Name { get; private set; }
            public MemberItem(int id, string name) { Id = id; Name = name; }
            public override string ToString() { return Name; }
        }
    }
}
