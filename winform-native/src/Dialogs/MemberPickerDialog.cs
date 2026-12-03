using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class MemberPickerDialog : Form
    {
        private readonly CheckedListBox _list;

        public List<object> SelectedIds { get; private set; }

        public MemberPickerDialog(List<Dictionary<string, object>> users)
        {
            SelectedIds = new List<object>();
            Text = "选择小组成员";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(520, 480);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "选择要加入小组的成员", Font = Theme.Font(16F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "可多选；新成员默认加入“组员”角色。", Font = Theme.Font(8.6F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 52) };
            _list = new CheckedListBox
            {
                Location = new Point(26, 84),
                Size = new Size(454, 276),
                CheckOnClick = true,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            foreach (Dictionary<string, object> user in users)
            {
                string name = JsonUtil.Str(user, "nickname");
                if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(user, "username");
                string email = JsonUtil.Str(user, "email");
                int id = JsonUtil.Int(user, "id");
                _list.Items.Add(new UserItem(id, name + (string.IsNullOrWhiteSpace(email) ? "" : "  ·  " + email)));
            }
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(286, 390),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "加入小组", Size = new Size(108, 38), Location = new Point(374, 390) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                SelectedIds.Clear();
                foreach (object item in _list.CheckedItems)
                {
                    UserItem user = item as UserItem;
                    if (user != null) SelectedIds.Add(user.Id);
                }
                if (SelectedIds.Count == 0)
                {
                    MessageBox.Show("请至少选择一名成员。", "未选择成员", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, _list, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private sealed class UserItem
        {
            public int Id { get; private set; }
            public string Text { get; private set; }
            public UserItem(int id, string text) { Id = id; Text = text; }
            public override string ToString() { return Text; }
        }
    }
}
