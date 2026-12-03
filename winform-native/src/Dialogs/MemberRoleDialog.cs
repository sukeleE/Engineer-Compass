using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class MemberRoleDialog : Form
    {
        private readonly CheckedListBox _list;
        private readonly Label _count;

        public List<int> SelectedRoleIds { get; private set; }

        public MemberRoleDialog(Dictionary<string, object> member, List<Dictionary<string, object>> roles)
        {
            SelectedRoleIds = new List<int>();
            Text = "分配成员角色";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(540, 500);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            string memberName = FirstNonEmpty(JsonUtil.Str(member, "nickname"),
                JsonUtil.Str(member, "real_name"), JsonUtil.Str(member, "username"));
            List<int> current = JsonUtil.Ints(member, "role_ids");

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "分配角色 · " + memberName,
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "每位成员最多 3 个角色，勾选后保存。",
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            _list = new CheckedListBox
            {
                Location = new Point(26, 88),
                Size = new Size(454, 286),
                CheckOnClick = true,
                Font = Theme.Font(9.4F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            foreach (Dictionary<string, object> role in roles)
            {
                int id = JsonUtil.Int(role, "id");
                string text = "Lv." + JsonUtil.Int(role, "level") + "  " + JsonUtil.Str(role, "name")
                    + "  ·  " + JsonUtil.Strings(role, "permissions").Count + " 项权限";
                _list.Items.Add(new RoleItem(id, text), current.Contains(id));
            }
            _list.ItemCheck += (s, e) =>
            {
                if (e.NewValue == CheckState.Checked && _list.CheckedIndices.Count >= 3)
                {
                    e.NewValue = CheckState.Unchecked;
                    MessageBox.Show("每位成员最多选择 3 个角色。", "角色数量限制",
                        MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
                BeginInvoke(new Action(UpdateCount));
            };
            _count = new Label
            {
                Text = "已选择 0 / 3 个角色",
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 387)
            };
            UpdateCount();
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(300, 418),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton
            {
                Text = "保存角色",
                Size = new Size(108, 38),
                Location = new Point(388, 418)
            };
            save.Tag = save.BackColor;
            save.Click += (s, e) =>
            {
                SelectedRoleIds = _list.CheckedItems.Cast<RoleItem>().Select(x => x.Id).ToList();
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, _list, _count, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private void UpdateCount()
        {
            if (_count == null || _count.IsDisposed) return;
            _count.Text = "已选择 " + _list.CheckedIndices.Count + " / 3 个角色";
        }

        private static string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "成员";
        }

        private sealed class RoleItem
        {
            public int Id { get; private set; }
            private readonly string _text;
            public RoleItem(int id, string text) { Id = id; _text = text; }
            public override string ToString() { return _text; }
        }
    }
}
