using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ChatMemberInviteDialog : Form
    {
        private readonly CheckedListBox _list;

        public List<int> SelectedIds { get; private set; }

        public ChatMemberInviteDialog(List<Dictionary<string, object>> members)
        {
            SelectedIds = new List<int>();
            Text = "邀请成员入群";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(520, 440);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "邀请成员入群",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "被邀请成员会在桌面端“群聊邀请”中确认。",
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            _list = new CheckedListBox
            {
                Location = new Point(26, 84),
                Size = new Size(454, 242),
                CheckOnClick = true,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            foreach (Dictionary<string, object> member in members)
            {
                string name = JsonUtil.Str(member, "nickname");
                if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(member, "real_name");
                if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(member, "username");
                _list.Items.Add(new MemberItem(JsonUtil.Int(member, "id"), name));
            }
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(286, 350),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton send = new ModernButton
            {
                Text = "发出邀请",
                Size = new Size(96, 36),
                Location = new Point(374, 350)
            };
            send.Tag = send.BackColor;
            send.Click += (s, e) =>
            {
                SelectedIds.Clear();
                foreach (object item in _list.CheckedItems)
                {
                    MemberItem member = item as MemberItem;
                    if (member != null) SelectedIds.Add(member.Id);
                }
                if (SelectedIds.Count == 0)
                {
                    MessageBox.Show("请至少选择一名成员。", "未选择成员", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, _list, cancel, send });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = send;
            CancelButton = cancel;
        }

        private sealed class MemberItem
        {
            public int Id { get; private set; }
            private readonly string _name;
            public MemberItem(int id, string name) { Id = id; _name = name; }
            public override string ToString() { return _name; }
        }
    }
}
